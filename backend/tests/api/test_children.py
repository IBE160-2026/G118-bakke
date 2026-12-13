"""Children: create, list, read, validation and isolation between accounts (Story 1.4)."""

import uuid
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest

from app.modules.children import service as children_service
from app.modules.children.schemas import ChildCreate, latest_today
from app.modules.identity import service as identity_service
from app.seed.demo import reset_demo_in

PASSWORD = "riktig-passord"


@pytest.fixture
async def real_user(session):
    user = await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)
    await session.commit()
    return user


@pytest.fixture
async def signed_in(client, real_user):
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    return client


async def test_create_trims_and_stores_blank_optionals_as_null(signed_in):
    res = await signed_in.post(
        "/api/children", json={"name": "  Emma ", "birth_date": "2026-03-12", "nickname": "  ", "comment": " Liker bad "}
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["name"] == "Emma" and body["birth_date"] == "2026-03-12"
    assert body["nickname"] is None and body["comment"] == "Liker bad"
    assert set(body) == {"id", "name", "birth_date", "nickname", "comment", "created_at"}
    got = await signed_in.get(f"/api/children/{body['id']}")
    assert got.status_code == 200 and got.json() == body


async def test_list_is_mine_only_and_oldest_first(signed_in, session, real_user):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    await session.commit()
    names = ["Første", "Andre", "Tredje"]
    for name in names:
        assert (await signed_in.post("/api/children", json={"name": name, "birth_date": "2026-01-01"})).status_code == 201
    res = await signed_in.get("/api/children")
    assert res.status_code == 200
    assert [c["name"] for c in res.json()] == names


async def test_empty_list_without_children(signed_in):
    res = await signed_in.get("/api/children")
    assert res.status_code == 200 and res.json() == []


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"name": "", "birth_date": "2026-03-12"}, "name"),
        ({"name": "   ", "birth_date": "2026-03-12"}, "name"),
        ({"name": "x" * 101, "birth_date": "2026-03-12"}, "name"),
        ({"name": "Em\u0000ma", "birth_date": "2026-03-12"}, "name"),
        ({"birth_date": "2026-03-12"}, "name"),
        ({"name": "Emma"}, "birth_date"),
        ({"name": "Emma", "birth_date": "12.03.2026"}, "birth_date"),
        ({"name": "Emma", "birth_date": "2026-02-31"}, "birth_date"),
        ({"name": "Emma", "birth_date": 1700000000}, "birth_date"),
        ({"name": "Emma", "birth_date": "2026-03-12T00:00:00"}, "birth_date"),
        ({"name": "Emma", "birth_date": "1899-12-31"}, "birth_date"),
        ({"name": "Emma", "birth_date": "0001-01-01"}, "birth_date"),
        ({"name": "Emma", "birth_date": "2026-03-12", "nickname": "a\u0000b"}, "nickname"),
        ({"name": "Emma", "birth_date": "2026-03-12", "nickname": "x" * 101}, "nickname"),
        ({"name": "Emma", "birth_date": "2026-03-12", "comment": "x" * 1001}, "comment"),
    ],
)
async def test_invalid_input_is_422_with_field(signed_in, payload, field):
    res = await signed_in.post("/api/children", json=payload)
    assert res.status_code == 422
    error = res.json()["error"]
    assert error["code"] == "validation_error" and field in error["fields"]
    assert (await signed_in.get("/api/children")).json() == []


async def test_future_birth_date_allows_the_earliest_time_zone(signed_in, monkeypatch):
    from app.modules.children import schemas

    # A fixed clock, so the test and the request agree on "today" even across UTC 10:00.
    fixed = datetime(2026, 12, 13, 9, 0, tzinfo=UTC)
    real_latest_today = schemas.latest_today
    monkeypatch.setattr(schemas, "latest_today", lambda now=None: real_latest_today(now or fixed))
    latest = date(2026, 12, 13)
    too_late = await signed_in.post(
        "/api/children", json={"name": "Emma", "birth_date": (latest + timedelta(days=1)).isoformat()}
    )
    assert too_late.status_code == 422 and "birth_date" in too_late.json()["error"]["fields"]
    # Today somewhere on earth is still a valid birth date.
    ok = await signed_in.post("/api/children", json={"name": "Emma", "birth_date": latest.isoformat()})
    assert ok.status_code == 201


def test_latest_today_is_utc_plus_14():
    assert latest_today(datetime(2026, 12, 13, 9, 59, tzinfo=UTC)) == date(2026, 12, 13)
    assert latest_today(datetime(2026, 12, 13, 10, 0, tzinfo=UTC)) == date(2026, 12, 14)


@pytest.mark.parametrize(
    ("raw", "field"),
    [
        ('{"name": "Em\\ud800ma", "birth_date": "2026-03-12"}', "name"),
        ('{"name": "Emma", "birth_date": "2026-03-12", "comment": "a\\ud800b"}', "comment"),
    ],
)
async def test_lone_surrogates_are_422_not_500(signed_in, raw, field):
    # Sent as escaped JSON text: a lone surrogate cannot be encoded by the client itself.
    res = await signed_in.post("/api/children", content=raw, headers={"content-type": "application/json"})
    assert res.status_code == 422 and field in res.json()["error"]["fields"]


async def test_oldest_accepted_birth_date_is_1900(signed_in):
    res = await signed_in.post("/api/children", json={"name": "Emma", "birth_date": "1900-01-01"})
    assert res.status_code == 201


async def test_cross_site_create_is_refused(signed_in):
    res = await signed_in.post(
        "/api/children", json={"name": "Emma", "birth_date": "2026-03-12"}, headers={"sec-fetch-site": "cross-site"}
    )
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"
    same = await signed_in.post(
        "/api/children", json={"name": "Emma", "birth_date": "2026-03-12"}, headers={"sec-fetch-site": "same-origin"}
    )
    assert same.status_code == 201


async def test_unknown_child_is_404(signed_in):
    res = await signed_in.get(f"/api/children/{uuid.uuid4()}")
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"


@pytest.mark.parametrize(("method", "path"), [("GET", "/api/children"), ("POST", "/api/children"), ("GET", f"/api/children/{uuid.uuid4()}")])
async def test_children_routes_need_a_session(client, method, path):
    res = await client.request(method, path, json={"name": "Emma", "birth_date": "2026-03-12"} if method == "POST" else None)
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


def _child_scoped_routes(app) -> list[tuple[str, str]]:
    """Every documented operation under /api/children/{child_id}, read from the OpenAPI schema."""
    routes = [
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if "{child_id}" in path
        for method in operations
        if method in {"get", "post", "put", "patch", "delete"}
    ]
    assert routes, "no child-scoped routes found"
    return routes


async def test_every_child_scoped_route_hides_other_accounts(app, client, session, real_user):
    """FR-1 isolation: with the demo session, every {child_id} route answers 404 for the real child, and back."""
    await reset_demo_in(session)
    real_child = await children_service.create_child(session, real_user.id, ChildCreate(name="Ekte", birth_date=date(2026, 1, 1)))
    await session.commit()

    assert (await client.post("/api/auth/demo")).status_code == 200
    demo_children = (await client.get("/api/children")).json()
    assert [c["name"] for c in demo_children] == ["Emma"]
    demo_child_id = demo_children[0]["id"]

    async def probe(c: httpx.AsyncClient, child_id: str) -> None:
        for method, path in _child_scoped_routes(app):
            res = await c.request(method, path.replace("{child_id}", child_id), json={})
            assert res.status_code == 404, (method, path, res.status_code)
            assert res.json()["error"]["code"] == "not_found"

    await probe(client, str(real_child.id))

    client.cookies.clear()
    assert (await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})).status_code == 200
    assert [c["name"] for c in (await client.get("/api/children")).json()] == ["Ekte"]
    await probe(client, demo_child_id)


async def test_deleting_a_user_deletes_their_children(session, real_user):
    from sqlalchemy import delete, func, select

    from app.modules.children.models import Child
    from app.modules.identity.models import User

    await children_service.create_child(session, real_user.id, ChildCreate(name="Emma", birth_date=date(2026, 1, 1)))
    await session.flush()
    await session.execute(delete(User).where(User.id == real_user.id))
    count = (await session.execute(select(func.count()).select_from(Child).where(Child.user_id == real_user.id))).scalar_one()
    assert count == 0
