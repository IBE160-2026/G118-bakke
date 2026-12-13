"""Sign-up in the app: POST /api/auth/register (Story 1.6 I/O matrix)."""

import pytest
from sqlalchemy import select

from app.core import ratelimit
from app.core.auth import SESSION_COOKIE, verify_password
from app.modules.identity import repository, service
from app.modules.identity.models import User
from app.seed.demo import reset_demo_in

URL = "/api/auth/register"


def _ip(addr: str) -> dict[str, str]:
    return {"X-Forwarded-For": addr}


async def test_register_creates_a_signed_in_real_account(client, session):
    res = await client.post(URL, json={"email": " Ny@Eksempel.NO ", "password": "hemmelig1"})
    assert res.status_code == 201
    body = res.json()
    assert body["email"] == "ny@eksempel.no" and body["is_demo"] is False
    cookie = res.headers["set-cookie"].lower()
    assert SESSION_COOKIE in cookie and "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie

    # The body is exactly what /me answers for the new session.
    me = await client.get("/api/auth/me")
    assert me.status_code == 200 and me.json() == body

    # Stored like `create-user`: normalised email, bcrypt hash, not the demo user.
    user = (await session.execute(select(User).where(User.email == "ny@eksempel.no"))).scalar_one()
    assert str(user.id) == body["id"] and not user.is_demo
    assert user.password_hash and user.password_hash != "hemmelig1"
    assert await verify_password("hemmelig1", user.password_hash)

    # And the password signs in afterwards.
    client.cookies.clear()
    login = await client.post("/api/auth/login", json={"email": "NY@eksempel.no", "password": "hemmelig1"})
    assert login.status_code == 200 and login.json() == body


@pytest.mark.parametrize("email", ["OLA@eksempel.no", "  ola@EKSEMPEL.no"])
async def test_taken_email_is_a_conflict_on_the_email_field(client, session, email):
    await service.create_user(session, "ola@eksempel.no", "riktig-passord")
    await session.commit()
    res = await client.post(URL, json={"email": email, "password": "hemmelig1"})
    assert res.status_code == 409
    err = res.json()["error"]
    assert err["code"] == "conflict" and "email" in err["fields"]
    assert "set-cookie" not in res.headers


async def test_demo_email_is_taken(client, session):
    await reset_demo_in(session)
    await session.commit()
    res = await client.post(URL, json={"email": service.DEMO_EMAIL.upper(), "password": "hemmelig1"})
    assert res.status_code == 409 and "email" in res.json()["error"]["fields"]


async def test_parallel_duplicate_is_a_conflict_not_a_500(client, session, monkeypatch):
    await service.create_user(session, "ola@eksempel.no", "riktig-passord")
    await session.commit()

    # The other sign-up checked before this one was stored: the lookup misses, the index fires.
    async def missing(_session, _email):
        return None

    monkeypatch.setattr(repository, "get_by_email", missing)
    res = await client.post(URL, json={"email": "ola@eksempel.no", "password": "hemmelig1"})
    assert res.status_code == 409
    err = res.json()["error"]
    assert err["code"] == "conflict" and "email" in err["fields"]
    assert "set-cookie" not in res.headers


# "ß" casefolds to "ss": 165 characters in the request, 325 once normalised (the service's 320 rule).
@pytest.mark.parametrize("email", ["ola", "a b@c.no", "@eksempel.no", "ola@", "a\u0000b@c.no", "ß" * 160 + "@b.no"])
async def test_invalid_email_is_a_field_error(client, email):
    res = await client.post(URL, json={"email": email, "password": "hemmelig1"})
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "validation_error" and list(err["fields"]) == ["email"]


@pytest.mark.parametrize("password", ["kort123", "x" * 73, "æ" * 37])
async def test_invalid_password_is_a_field_error(client, password):
    res = await client.post(URL, json={"email": "ny@eksempel.no", "password": password})
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "validation_error" and list(err["fields"]) == ["password"]


async def test_missing_fields_give_field_paths(client):
    res = await client.post(URL, json={})
    assert res.status_code == 422
    err = res.json()["error"]
    assert err["code"] == "validation_error" and set(err["fields"]) == {"email", "password"}
    blank = await client.post(URL, json={"email": "", "password": ""})
    assert blank.status_code == 422 and set(blank.json()["error"]["fields"]) == {"email", "password"}


async def test_not_json_is_a_validation_error(client):
    res = await client.post(URL, content=b"nope", headers={"content-type": "application/json"})
    assert res.status_code == 422 and res.json()["error"]["code"] == "validation_error"


async def test_cross_site_sign_up_is_refused(client):
    res = await client.post(
        URL, json={"email": "ny@eksempel.no", "password": "hemmelig1"}, headers={"Sec-Fetch-Site": "cross-site"}
    )
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"
    assert "set-cookie" not in res.headers


async def test_attempts_are_limited_per_ip(client):
    for i in range(ratelimit.register_attempts_per_ip.limit):
        res = await client.post(URL, json={"email": f"ny{i}@eksempel.no", "password": "kort"}, headers=_ip("203.0.113.7"))
        assert res.status_code == 422  # failed attempts count too
    res = await client.post(URL, json={"email": "ny@eksempel.no", "password": "hemmelig1"}, headers=_ip("203.0.113.7"))
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "rate_limited" and int(res.headers["retry-after"]) > 0
    # A spoofed left-hand entry does not escape the bucket; another client IP is not affected.
    spoofed = await client.post(
        URL, json={"email": "ny@eksempel.no", "password": "hemmelig1"}, headers=_ip("9.9.9.9, 203.0.113.7")
    )
    assert spoofed.status_code == 429
    other = await client.post(URL, json={"email": "ny@eksempel.no", "password": "hemmelig1"}, headers=_ip("198.51.100.2"))
    assert other.status_code == 201


async def test_global_cap_holds_across_ips(client):
    for i in range(ratelimit.register_attempts_global.limit):
        res = await client.post(URL, json={"email": "x", "password": "kort"}, headers=_ip(f"10.1.{i}.1"))
        assert res.status_code == 422
    res = await client.post(URL, json={"email": "ny@eksempel.no", "password": "hemmelig1"}, headers=_ip("10.2.0.1"))
    assert res.status_code == 429 and res.json()["error"]["code"] == "rate_limited"


async def test_blocked_ip_does_not_use_up_the_global_cap(client):
    for _ in range(ratelimit.register_attempts_per_ip.limit):
        await client.post(URL, json={"email": "x", "password": "kort"}, headers=_ip("203.0.113.7"))
    for _ in range(ratelimit.register_attempts_global.limit):
        res = await client.post(URL, json={"email": "x", "password": "kort"}, headers=_ip("203.0.113.7"))
        assert res.status_code == 429
    other = await client.post(URL, json={"email": "ny@eksempel.no", "password": "hemmelig1"}, headers=_ip("198.51.100.2"))
    assert other.status_code == 201
