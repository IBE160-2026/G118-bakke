"""Sign-in, demo, me and logout (Story 1.3 I/O matrix)."""

import pytest

from app.core import ratelimit
from app.core.auth import SESSION_COOKIE
from app.modules.identity import service
from app.seed.demo import reset_demo_in


@pytest.fixture
async def real_user(session):
    user = await service.create_user(session, "Ola@Eksempel.no", "riktig-passord")
    await session.commit()
    return user


@pytest.fixture
async def demo(session):
    await reset_demo_in(session)
    await session.commit()


async def test_login_ok_sets_session_cookie(client, real_user):
    res = await client.post("/api/auth/login", json={"email": "  OLA@eksempel.NO ", "password": "riktig-passord"})
    assert res.status_code == 200
    assert res.json() == {"id": str(real_user.id), "email": "ola@eksempel.no", "is_demo": False}
    cookie = res.headers["set-cookie"].lower()
    assert SESSION_COOKIE in cookie and "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie
    assert "secure" not in cookie  # APP_ENV=local
    me = await client.get("/api/auth/me")
    assert me.json()["email"] == "ola@eksempel.no"


@pytest.mark.parametrize(
    ("email", "password"),
    [("ola@eksempel.no", "feil-passord"), ("ukjent@eksempel.no", "riktig-passord"), ("ola@eksempel.no", "x" * 100)],
)
async def test_bad_credentials_are_one_error(client, real_user, email, password):
    res = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "invalid_credentials"
    assert "set-cookie" not in res.headers


async def test_demo_user_cannot_use_password_login(client, demo):
    res = await client.post("/api/auth/login", json={"email": service.DEMO_EMAIL, "password": "anything"})
    assert res.status_code == 401 and res.json()["error"]["code"] == "invalid_credentials"


async def test_failed_logins_are_limited_per_email(client, real_user):
    for _ in range(ratelimit.login_failures_per_email.limit):
        await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "feil"})
    res = await client.post("/api/auth/login", json={"email": "OLA@eksempel.no", "password": "riktig-passord"})
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "rate_limited" and int(res.headers["retry-after"]) > 0
    # Another email is not affected.
    other = await client.post("/api/auth/login", json={"email": "annen@eksempel.no", "password": "x"})
    assert other.status_code == 401


async def test_successful_login_resets_failures(client, real_user):
    for _ in range(ratelimit.login_failures_per_email.limit - 1):
        await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "feil"})
    ok = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "riktig-passord"})
    assert ok.status_code == 200
    # Without the reset, these would push the count past the limit and end in 429.
    for _ in range(ratelimit.login_failures_per_email.limit - 1):
        res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "feil"})
        assert res.status_code == 401
    ok = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "riktig-passord"})
    assert ok.status_code == 200


async def test_locked_email_does_not_use_up_the_global_cap(client, real_user):
    for _ in range(ratelimit.login_failures_per_email.limit):
        await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "feil"})
    for _ in range(ratelimit.login_attempts_global.limit):
        res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "feil"})
        assert res.status_code == 429
    other = await client.post("/api/auth/login", json={"email": "annen@eksempel.no", "password": "x"})
    assert other.status_code == 401


async def test_nul_in_email_is_plain_invalid_credentials(client):
    res = await client.post("/api/auth/login", json={"email": "ola\u0000@eksempel.no", "password": "riktig-passord"})
    assert res.status_code == 401 and res.json()["error"]["code"] == "invalid_credentials"


async def test_over_long_email_is_a_validation_error(client):
    res = await client.post("/api/auth/login", json={"email": "a" * 400 + "@eksempel.no", "password": "x"})
    assert res.status_code == 422 and res.json()["error"]["code"] == "validation_error"


@pytest.mark.parametrize("path", ["/api/auth/login", "/api/auth/demo", "/api/auth/logout"])
async def test_cross_site_auth_posts_are_refused(client, demo, real_user, path):
    body = {"email": "ola@eksempel.no", "password": "riktig-passord"}
    res = await client.post(path, json=body, headers={"sec-fetch-site": "cross-site"})
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"
    assert "set-cookie" not in res.headers
    same = await client.post(path, json=body, headers={"sec-fetch-site": "same-origin"})
    assert same.status_code in (200, 204)


async def test_demo_issues_session_for_demo_user_only(client, demo, real_user):
    res = await client.post("/api/auth/demo", json={"email": "ola@eksempel.no"})
    assert res.status_code == 200
    assert res.json()["is_demo"] is True and res.json()["email"] == service.DEMO_EMAIL
    me = await client.get("/api/auth/me")
    assert me.json()["is_demo"] is True


async def test_demo_creates_missing_demo_user(client, session):
    from sqlalchemy import func, select

    from app.modules.identity.models import User

    res = await client.post("/api/auth/demo")
    assert res.status_code == 200 and res.json()["is_demo"] is True
    again = await client.post("/api/auth/demo")
    assert again.json()["id"] == res.json()["id"]
    count = (await session.execute(select(func.count()).select_from(User).where(User.is_demo))).scalar_one()
    assert count == 1
    # The fallback runs the full reset, so the demo never lands on /barn/ny.
    children = await client.get("/api/children")
    assert [c["name"] for c in children.json()] == ["Emma"]


async def test_demo_global_cap(client, demo):
    for _ in range(ratelimit.demo_logins_global.limit):
        ratelimit.demo_logins_global.hit(ratelimit.GLOBAL_KEY)
    res = await client.post("/api/auth/demo")
    assert res.status_code == 429 and res.json()["error"]["code"] == "rate_limited"


async def test_login_global_cap(client, real_user):
    for _ in range(ratelimit.login_attempts_global.limit):
        ratelimit.login_attempts_global.hit(ratelimit.GLOBAL_KEY)
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "riktig-passord"})
    assert res.status_code == 429


@pytest.mark.parametrize("cookie", [None, "garbage", "eyJhbGciOiJIUzI1NiJ9.e30.x"])
async def test_me_without_valid_session_is_unauthorized(client, cookie):
    if cookie:
        client.cookies.set(SESSION_COOKIE, cookie)
    res = await client.get("/api/auth/me")
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


async def test_me_for_deleted_user_is_unauthorized(client, session, real_user):
    await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "riktig-passord"})
    await session.delete(real_user)
    await session.commit()
    assert (await client.get("/api/auth/me")).status_code == 401


async def test_logout_clears_cookie(client, real_user):
    await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "riktig-passord"})
    res = await client.post("/api/auth/logout")
    assert res.status_code == 204
    assert SESSION_COOKIE in res.headers["set-cookie"] and "max-age=0" in res.headers["set-cookie"].lower()
    assert (await client.get("/api/auth/me")).status_code == 401


async def test_secure_cookie_outside_local(app, client, real_user):
    from app.core.config import Settings, get_settings

    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, app_env="production", jwt_secret="a-production-secret-of-at-least-32-bytes")
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": "riktig-passord"})
    assert "secure" in res.headers["set-cookie"].lower()


async def test_sign_up_has_one_endpoint(client):
    # Sign-up is /api/auth/register only (Story 1.6, tests/api/test_register.py).
    for path in ("/api/auth/signup", "/api/users"):
        assert (await client.post(path, json={})).status_code in (404, 405)
