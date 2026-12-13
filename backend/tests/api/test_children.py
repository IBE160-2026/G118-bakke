"""Children: create, list, read, validation and isolation between accounts (Story 1.4).

Retry-safe create with a client id (AD-26, retro action 7) at the end.
"""

import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.errors import ApiError
from app.modules.children import repository as children_repository
from app.modules.children import service as children_service
from app.modules.children.models import COMMENT_MAX, NAME_MAX, NICKNAME_MAX, Child
from app.modules.children.schemas import ChildCreate, latest_today
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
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


# --- Story 1.5: PATCH /api/children/{child_id} ---------------------------------------------


@pytest.fixture
async def child(signed_in):
    res = await signed_in.post(
        "/api/children", json={"name": "Emma", "birth_date": "2026-03-12", "nickname": "Mini", "comment": "Liker bad"}
    )
    assert res.status_code == 201
    return res.json()


async def test_patch_changes_only_the_sent_fields(signed_in, child):
    res = await signed_in.patch(f"/api/children/{child['id']}", json={"nickname": " Mus "})
    assert res.status_code == 200, res.text
    assert res.json() == {**child, "nickname": "Mus"}
    assert (await signed_in.get(f"/api/children/{child['id']}")).json() == {**child, "nickname": "Mus"}


async def test_patch_all_fields_trims_like_create(signed_in, child):
    body = {"name": "  Nora ", "birth_date": "2025-11-02", "nickname": "Nono", "comment": " Sover godt "}
    res = await signed_in.patch(f"/api/children/{child['id']}", json=body)
    assert res.status_code == 200
    got = res.json()
    assert (got["name"], got["birth_date"], got["nickname"], got["comment"]) == ("Nora", "2025-11-02", "Nono", "Sover godt")
    assert got["id"] == child["id"] and got["created_at"] == child["created_at"]


@pytest.mark.parametrize("value", ["", "   ", None])
async def test_patch_blank_or_null_optional_clears_it(signed_in, child, value):
    res = await signed_in.patch(f"/api/children/{child['id']}", json={"comment": value, "nickname": value})
    assert res.status_code == 200
    assert res.json() == {**child, "comment": None, "nickname": None}


async def test_patch_empty_body_changes_nothing(signed_in, child):
    res = await signed_in.patch(f"/api/children/{child['id']}", json={})
    assert res.status_code == 200 and res.json() == child


async def test_patch_ignores_unknown_keys(signed_in, child, session):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    await session.commit()
    res = await signed_in.patch(
        f"/api/children/{child['id']}",
        json={"id": str(uuid.uuid4()), "user_id": str(other.id), "created_at": "2020-01-01T00:00:00Z", "name": "Nora"},
    )
    assert res.status_code == 200
    assert res.json() == {**child, "name": "Nora"}
    assert [c["id"] for c in (await signed_in.get("/api/children")).json()] == [child["id"]]


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"name": ""}, "name"),
        ({"name": "   "}, "name"),
        ({"name": None}, "name"),
        ({"name": "x" * (NAME_MAX + 1)}, "name"),
        ({"name": 123}, "name"),
        ({"name": "Em\u0000ma"}, "name"),
        ({"birth_date": None}, "birth_date"),
        ({"birth_date": "12.03.2026"}, "birth_date"),
        ({"birth_date": "2026-02-31"}, "birth_date"),
        ({"birth_date": 1700000000}, "birth_date"),
        ({"birth_date": "1899-12-31"}, "birth_date"),
        ({"nickname": "x" * (NICKNAME_MAX + 1)}, "nickname"),
        ({"nickname": 5}, "nickname"),
        ({"comment": "x" * (COMMENT_MAX + 1)}, "comment"),
        ({"comment": "a\u0000b"}, "comment"),
        ({"name": "Nora", "birth_date": "9999-01-01"}, "birth_date"),
    ],
)
async def test_patch_invalid_input_is_422_and_changes_nothing(signed_in, child, payload, field):
    res = await signed_in.patch(f"/api/children/{child['id']}", json=payload)
    assert res.status_code == 422
    error = res.json()["error"]
    assert error["code"] == "validation_error" and field in error["fields"]
    assert (await signed_in.get(f"/api/children/{child['id']}")).json() == child


@pytest.mark.parametrize("raw", ["null", "[]", '"Emma"', "{"])
async def test_patch_body_that_is_not_an_object_is_422(signed_in, child, raw):
    url = f"/api/children/{child['id']}"
    res = await signed_in.patch(url, content=raw, headers={"content-type": "application/json"})
    assert res.status_code == 422 and res.json()["error"]["code"] == "validation_error"
    assert (await signed_in.get(url)).json() == child


async def test_patch_lone_surrogate_is_422(signed_in, child):
    res = await signed_in.patch(
        f"/api/children/{child['id']}", content='{"nickname": "a\\ud800b"}', headers={"content-type": "application/json"}
    )
    assert res.status_code == 422 and "nickname" in res.json()["error"]["fields"]


async def test_patch_future_birth_date_uses_the_earliest_time_zone(signed_in, child, monkeypatch):
    from app.modules.children import schemas

    # 10:30 UTC on the 13th is already the 14th in UTC+14, so a plain UTC rule would refuse the 14th.
    fixed = datetime(2026, 12, 13, 10, 30, tzinfo=UTC)
    real_latest_today = schemas.latest_today
    monkeypatch.setattr(schemas, "latest_today", lambda now=None: real_latest_today(now or fixed))
    url = f"/api/children/{child['id']}"
    too_late = await signed_in.patch(url, json={"birth_date": "2026-12-15"})
    assert too_late.status_code == 422 and "birth_date" in too_late.json()["error"]["fields"]
    ok = await signed_in.patch(url, json={"birth_date": "2026-12-14"})
    assert ok.status_code == 200 and ok.json()["birth_date"] == "2026-12-14"


async def test_patch_unknown_child_is_404_even_with_a_bad_body(signed_in):
    res = await signed_in.patch(f"/api/children/{uuid.uuid4()}", json={"name": ""})
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"


async def test_patch_other_accounts_child_is_404_and_unchanged(signed_in, session):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    await session.commit()
    res = await signed_in.patch(f"/api/children/{theirs.id}", json={"name": "Kapret"})
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"
    await session.refresh(theirs)
    assert theirs.name == "Annen"


async def test_patch_needs_a_session(client):
    res = await client.patch(f"/api/children/{uuid.uuid4()}", json={"name": "Emma"})
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


async def test_cross_site_patch_is_refused(signed_in, child):
    url = f"/api/children/{child['id']}"
    res = await signed_in.patch(url, json={"name": "Nora"}, headers={"sec-fetch-site": "cross-site"})
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"
    assert (await signed_in.get(url)).json()["name"] == "Emma"
    same = await signed_in.patch(url, json={"name": "Nora"}, headers={"sec-fetch-site": "same-origin"})
    assert same.status_code == 200 and same.json()["name"] == "Nora"


async def test_demo_edits_are_wiped_by_the_next_reset(client, session):
    await reset_demo_in(session)
    await session.commit()
    assert (await client.post("/api/auth/demo")).status_code == 200
    emma = (await client.get("/api/children")).json()[0]
    res = await client.patch(f"/api/children/{emma['id']}", json={"name": "Ekte navn", "comment": "Hemmelig"})
    assert res.status_code == 200

    await reset_demo_in(session)
    await session.commit()
    after = (await client.get("/api/children")).json()
    assert [(c["name"], c["comment"]) for c in after] == [("Emma", None)]


# --- Retro action 7: retry-safe create with a client id (AD-26) -----------------------------

EMMA = {"name": "Emma", "birth_date": "2026-03-12"}


async def test_create_without_id_makes_a_new_child_each_time(signed_in):
    first = await signed_in.post("/api/children", json=EMMA)
    second = await signed_in.post("/api/children", json=EMMA)
    assert first.status_code == 201 and second.status_code == 201
    assert first.json()["id"] != second.json()["id"]
    assert len((await signed_in.get("/api/children")).json()) == 2


async def test_create_with_a_client_id_stores_that_id(signed_in):
    client_id = str(uuid.uuid4())
    res = await signed_in.post("/api/children", json={**EMMA, "id": client_id})
    assert res.status_code == 201 and res.json()["id"] == client_id
    assert (await signed_in.get(f"/api/children/{client_id}")).json() == res.json()


async def test_retry_with_the_same_id_returns_the_stored_child(signed_in):
    body = {**EMMA, "id": str(uuid.uuid4()), "nickname": "Mini"}
    first = await signed_in.post("/api/children", json=body)
    assert first.status_code == 201
    again = await signed_in.post("/api/children", json=body)
    assert again.status_code == 200 and again.json() == first.json()
    assert (await signed_in.get("/api/children")).json() == [first.json()]


async def test_retry_with_another_body_ignores_the_payload(signed_in):
    client_id = str(uuid.uuid4())
    first = await signed_in.post("/api/children", json={**EMMA, "id": client_id})
    assert first.status_code == 201
    other = {"id": client_id, "name": "Nora", "birth_date": "2025-01-01", "nickname": "Nono", "comment": "Annen"}
    res = await signed_in.post("/api/children", json=other)
    assert res.status_code == 200 and res.json() == first.json()
    assert (await signed_in.get("/api/children")).json() == [first.json()]


async def test_retry_returns_the_child_as_it_is_now(signed_in):
    client_id = str(uuid.uuid4())
    first = await signed_in.post("/api/children", json={**EMMA, "id": client_id})
    patched = await signed_in.patch(f"/api/children/{client_id}", json={"nickname": "Mus"})
    assert patched.status_code == 200
    res = await signed_in.post("/api/children", json={**EMMA, "id": client_id})
    assert res.status_code == 200 and res.json() == {**first.json(), "nickname": "Mus"}


async def test_retry_body_that_breaks_the_rules_is_422(signed_in):
    # Validation runs before the id lookup, as for sleeps; an unchanged retry always passes it again.
    client_id = str(uuid.uuid4())
    first = await signed_in.post("/api/children", json={**EMMA, "id": client_id})
    res = await signed_in.post("/api/children", json={"id": client_id, "name": "  ", "birth_date": "2026-03-12"})
    assert res.status_code == 422 and "name" in res.json()["error"]["fields"]
    assert (await signed_in.get("/api/children")).json() == [first.json()]


async def test_malformed_client_id_is_422(signed_in):
    res = await signed_in.post("/api/children", json={**EMMA, "id": "ikke-en-uuid"})
    assert res.status_code == 422 and "id" in res.json()["error"]["fields"]
    assert (await signed_in.get("/api/children")).json() == []


async def test_id_of_another_accounts_child_is_409_and_stores_nothing(signed_in, session):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    await session.commit()
    res = await signed_in.post("/api/children", json={"id": str(theirs.id), "name": "Kapret", "birth_date": "2026-03-12"})
    assert res.status_code == 409 and res.json()["error"]["code"] == "conflict"
    assert (await signed_in.get("/api/children")).json() == []
    await session.refresh(theirs)
    assert (theirs.user_id, theirs.name, theirs.birth_date) == (other.id, "Annen", date(2026, 1, 1))


async def test_create_or_replay_for_a_user_that_is_gone_is_401(session):
    data = ChildCreate(id=uuid.uuid4(), name="Emma", birth_date=date(2026, 3, 12))
    with pytest.raises(ApiError) as info:
        await children_service.create_or_replay(session, uuid.uuid4(), data)
    assert info.value.status_code == 401 and info.value.code == "unauthorized"


@pytest.fixture
async def committed_user(engine):
    """A user committed outside the rollback fixture; removed (with its children) afterwards."""
    maker = async_sessionmaker(engine, expire_on_commit=False)
    async with maker() as s:
        user = await identity_service.create_user(s, f"race-{uuid.uuid4().hex}@eksempel.no", PASSWORD)
        await s.commit()
    try:
        yield maker, user
    finally:
        async with maker() as s:
            await s.execute(delete(User).where(User.id == user.id))
            await s.commit()


async def _create_and_commit(maker, user_id, data: ChildCreate):
    async with maker() as s:
        try:
            child, created = await children_service.create_or_replay(s, user_id, data)
            await s.commit()
            return ("created" if created else "replayed", child.id)
        except (ApiError, IntegrityError) as exc:
            await s.rollback()
            return ("error", exc)


async def test_concurrent_retries_with_one_id_store_one_child(committed_user, monkeypatch):
    maker, user = committed_user
    data = ChildCreate(id=uuid.uuid4(), name="Emma", birth_date=date(2026, 3, 12))
    # Deterministic race: each task's first lookup waits until both have seen "no row", so
    # neither can replay early; only the lock and the re-check keep it to one child.
    real_lookup = children_repository.get_any_user
    both_looked = asyncio.Barrier(2)
    looked: set[int] = set()

    async def lookup_then_meet(session, child_id):
        found = await real_lookup(session, child_id)
        if id(session) not in looked:
            looked.add(id(session))
            await asyncio.wait_for(both_looked.wait(), timeout=10)
        return found

    monkeypatch.setattr(children_repository, "get_any_user", lookup_then_meet)
    results = await asyncio.gather(_create_and_commit(maker, user.id, data), _create_and_commit(maker, user.id, data))
    # The user-row lock serializes the two: one insert and one replay, never a unique violation.
    assert sorted(r[0] for r in results) == ["created", "replayed"], results
    assert {r[1] for r in results} == {data.id}
    async with maker() as s:
        count = (await s.execute(select(func.count()).select_from(Child).where(Child.user_id == user.id))).scalar_one()
    assert count == 1
