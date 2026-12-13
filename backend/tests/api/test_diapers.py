"""Diaper create and delete (Story 7.1, FR-19, FR-20, AD-5, AD-26)."""

import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

import bcrypt
import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.errors import ApiError
from app.modules.children import service as children_service
from app.modules.children.models import Child
from app.modules.children.schemas import ChildCreate
from app.modules.diapers import service as diapers_service
from app.modules.diapers.models import DiaperEntry
from app.modules.diapers.schemas import DiaperCreate
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
from app.seed import demo as demo_seed
from app.seed.demo import reset_demo_in

PASSWORD = "riktig-passord"
NOW = datetime(2026, 12, 13, 12, 0, tzinfo=UTC)
DIAPER_KEYS = {"id", "child_id", "changed_at", "kind", "colour", "consistency", "comment"}


def iso(value: datetime) -> str:
    return value.isoformat().replace("+00:00", "Z")


def at(**delta) -> str:
    return iso(NOW + timedelta(**delta))


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setattr(diapers_service, "now", lambda: NOW)


@pytest.fixture(autouse=True)
def cheap_bcrypt(monkeypatch):
    real = bcrypt.gensalt
    monkeypatch.setattr(bcrypt, "gensalt", lambda rounds=4, prefix=b"2b": real(4, prefix))


@pytest.fixture
async def real_user(session):
    user = await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)
    await session.commit()
    return user


@pytest.fixture
async def child(session, real_user):
    c = await children_service.create_child(session, real_user.id, ChildCreate(name="Emma", birth_date=date(2026, 3, 12)))
    await session.commit()
    return c


@pytest.fixture
async def sibling(session, real_user):
    c = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    return c


@pytest.fixture
async def signed_in(client, real_user):
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    return client


@pytest.fixture
def diapers(child):
    return f"/api/children/{child.id}/diapers"


async def count_diapers(session, child_id) -> int:
    stmt = select(func.count()).select_from(DiaperEntry).where(DiaperEntry.child_id == child_id)
    return (await session.execute(stmt)).scalar_one()


def wet(**kw):
    return {"changed_at": at(minutes=-30), "kind": "wet"} | kw


def dirty(**kw):
    return {"changed_at": at(minutes=-30), "kind": "dirty", "colour": "brown", "consistency": "soft"} | kw


def assert_422(res, code: str, fields: set[str]):
    assert res.status_code == 422, res.text
    error = res.json()["error"]
    assert error["code"] == code, error
    assert set(error["fields"]) == fields, error


# --- create ---------------------------------------------------------------------------------


async def test_create_dirty_with_details_in_utc(signed_in, diapers, session, child):
    res = await signed_in.post(diapers, json=dirty(changed_at="2026-12-13T10:15:00+01:00", comment="  Etter grøt  "))
    assert res.status_code == 201, res.text
    body = res.json()
    assert set(body) == DIAPER_KEYS
    assert body["changed_at"] == "2026-12-13T09:15:00Z" and body["child_id"] == str(child.id)
    assert (body["kind"], body["colour"], body["consistency"], body["comment"]) == ("dirty", "brown", "soft", "Etter grøt")
    assert await count_diapers(session, child.id) == 1


async def test_create_wet_without_details(signed_in, diapers):
    res = await signed_in.post(diapers, json=wet())
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["kind"] == "wet" and body["colour"] is None and body["consistency"] is None and body["comment"] is None


@pytest.mark.parametrize("kind", ["dirty", "both"])
async def test_details_are_optional_for_dirty_and_both(signed_in, diapers, kind):
    res = await signed_in.post(diapers, json={"changed_at": at(minutes=-5), "kind": kind})
    assert res.status_code == 201, res.text
    assert res.json()["colour"] is None and res.json()["consistency"] is None


@pytest.mark.parametrize("colour", ["yellow", "brown", "green", "black", "other"])
@pytest.mark.parametrize("consistency", ["runny", "soft", "firm"])
async def test_every_colour_and_consistency_is_accepted(signed_in, diapers, colour, consistency):
    res = await signed_in.post(diapers, json=dirty(kind="both", colour=colour, consistency=consistency))
    assert res.status_code == 201, res.text


@pytest.mark.parametrize("comment", ["", "   ", "\n\t", None])
async def test_an_empty_comment_is_stored_as_null(signed_in, diapers, comment):
    res = await signed_in.post(diapers, json=wet(comment=comment))
    assert res.status_code == 201, res.text
    assert res.json()["comment"] is None


async def test_comment_limit_is_500_after_trimming(signed_in, diapers, session, child):
    ok = await signed_in.post(diapers, json=wet(comment="  " + "x" * 500 + "  "))
    assert ok.status_code == 201 and len(ok.json()["comment"]) == 500
    assert_422(await signed_in.post(diapers, json=wet(comment="x" * 501)), "validation_error", {"comment"})
    assert await count_diapers(session, child.id) == 1


@pytest.mark.parametrize(
    ("extra", "fields"),
    [
        ({"colour": "green"}, {"colour"}),
        ({"consistency": "firm"}, {"consistency"}),
        ({"colour": "green", "consistency": "firm"}, {"colour", "consistency"}),
    ],
)
async def test_wet_with_colour_or_consistency_is_422_on_that_field(signed_in, diapers, session, child, extra, fields):
    assert_422(await signed_in.post(diapers, json=wet(**extra)), "validation_error", fields)
    assert await count_diapers(session, child.id) == 0


async def test_future_is_422_in_future(signed_in, diapers, session, child):
    assert_422(await signed_in.post(diapers, json=wet(changed_at=at(minutes=5, seconds=1))), "in_future", {"changed_at"})
    assert await count_diapers(session, child.id) == 0
    assert (await signed_in.post(diapers, json=wet(changed_at=at(minutes=5)))).status_code == 201


@pytest.mark.parametrize(
    ("body", "fields"),
    [
        (wet(changed_at="2026-12-13T10:00:00"), {"changed_at"}),  # naive (AD-7)
        (wet(changed_at="1765620000"), {"changed_at"}),  # a Unix number as text
        (wet(changed_at=1765620000), {"changed_at"}),
        (wet(changed_at="i dag"), {"changed_at"}),
        (wet(changed_at="0001-01-01T00:00:00+01:00"), {"changed_at"}),  # out of range after UTC conversion
        (wet(changed_at="9999-12-31T23:59:59-01:00"), {"changed_at"}),
        ({"kind": "wet"}, {"changed_at"}),
        ({"changed_at": at(minutes=-5)}, {"kind"}),
        (wet(kind="soaked"), {"kind"}),
        (dirty(colour="red"), {"colour"}),
        (dirty(consistency="hard"), {"consistency"}),
        (wet(comment=12), {"comment"}),
        (wet(comment="a\x00b"), {"comment"}),
        (wet(id="not-a-uuid"), {"id"}),
    ],
    ids=["naive", "number-text", "number", "garbage", "out-of-range-low", "out-of-range-high", "no-time", "no-kind", "bad-kind", "bad-colour",
         "bad-consistency", "comment-number", "comment-nul", "bad-id"],
)
async def test_invalid_create_is_422_validation_error(signed_in, diapers, session, child, body, fields):
    assert_422(await signed_in.post(diapers, json=body), "validation_error", fields)
    assert await count_diapers(session, child.id) == 0


async def test_extra_fields_are_ignored(signed_in, diapers):
    res = await signed_in.post(diapers, json=wet(ended_at=at(minutes=-1), child_id=str(uuid.uuid4())))
    assert res.status_code == 201, res.text


# --- idempotent create (AD-26) ----------------------------------------------------------


async def test_retry_with_same_id_returns_the_stored_entry(signed_in, diapers, session, child):
    client_id = str(uuid.uuid4())
    first = await signed_in.post(diapers, json=dirty(id=client_id))
    assert first.status_code == 201 and first.json()["id"] == client_id
    again = await signed_in.post(diapers, json=dirty(id=client_id))
    assert again.status_code == 200 and again.json() == first.json()
    # Any payload is ignored, even an invalid or future one.
    other = await signed_in.post(diapers, json=wet(id=client_id, colour="green", changed_at=at(hours=3)))
    assert other.status_code == 200 and other.json() == first.json()
    assert await count_diapers(session, child.id) == 1


async def test_id_of_another_child_is_409_conflict(signed_in, diapers, session, sibling, child):
    client_id = str(uuid.uuid4())
    assert (await signed_in.post(f"/api/children/{sibling.id}/diapers", json=wet(id=client_id))).status_code == 201
    res = await signed_in.post(diapers, json=wet(id=client_id))
    assert res.status_code == 409 and res.json()["error"]["code"] == "conflict"
    assert await count_diapers(session, child.id) == 0


async def test_id_owned_by_another_user_is_409_conflict(signed_in, diapers, session, child):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    stored, _ = await diapers_service.create_diaper(session, theirs.id, DiaperCreate(changed_at=NOW, kind="wet"))
    await session.commit()
    res = await signed_in.post(diapers, json=wet(id=str(stored.id)))
    assert res.status_code == 409 and res.json()["error"]["code"] == "conflict"
    assert await count_diapers(session, child.id) == 0 and await count_diapers(session, theirs.id) == 1


# --- DELETE -------------------------------------------------------------------------------


async def test_delete_is_204_and_idempotent(signed_in, diapers, session, child):
    diaper = (await signed_in.post(diapers, json=dirty())).json()
    url = f"{diapers}/{diaper['id']}"
    first = await signed_in.delete(url)
    assert first.status_code == 204 and first.content == b""
    assert await count_diapers(session, child.id) == 0
    assert (await signed_in.delete(url)).status_code == 204
    assert (await signed_in.delete(f"{diapers}/{uuid.uuid4()}")).status_code == 204


async def test_delete_does_not_touch_another_childs_diaper(signed_in, diapers, session, sibling):
    theirs = (await signed_in.post(f"/api/children/{sibling.id}/diapers", json=wet())).json()
    assert (await signed_in.delete(f"{diapers}/{theirs['id']}")).status_code == 204
    assert await count_diapers(session, sibling.id) == 1


async def test_there_is_no_patch(signed_in, diapers):
    diaper = (await signed_in.post(diapers, json=wet())).json()
    res = await signed_in.patch(f"{diapers}/{diaper['id']}", json={"kind": "dirty"})
    assert res.status_code == 405


# --- access (AD-5) ----------------------------------------------------------------------------


@pytest.mark.parametrize("method", ["POST", "DELETE"])
async def test_cross_site_writes_are_refused(signed_in, diapers, session, child, method):
    path = diapers if method == "POST" else f"{diapers}/{uuid.uuid4()}"
    res = await signed_in.request(method, path, json=wet(), headers={"sec-fetch-site": "cross-site"})
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"
    assert await count_diapers(session, child.id) == 0


@pytest.mark.parametrize("method", ["POST", "DELETE"])
async def test_diaper_routes_need_a_session(client, child, method):
    path = f"/api/children/{child.id}/diapers" + ("" if method == "POST" else f"/{uuid.uuid4()}")
    res = await client.request(method, path, json=wet())
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize("body", [wet(), {}, {"kind": "soaked"}], ids=["valid", "empty", "bad-kind"])
async def test_other_accounts_child_is_404_whatever_the_body(signed_in, session, body):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    diaper, _ = await diapers_service.create_diaper(session, theirs.id, DiaperCreate(changed_at=NOW, kind="wet"))
    await session.commit()
    res = await signed_in.post(f"/api/children/{theirs.id}/diapers", json=body)
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"
    res = await signed_in.delete(f"/api/children/{theirs.id}/diapers/{diaper.id}")
    assert res.status_code == 404
    assert await count_diapers(session, theirs.id) == 1


async def test_the_demo_account_reaches_only_the_demo_child(client, session, child, monkeypatch):
    # Only the demo child matters here; its generated meals (~3 s) are tested elsewhere.
    monkeypatch.setattr(demo_seed, "generate_demo_meals", lambda now, tz: [])
    await reset_demo_in(session, NOW)
    await session.commit()
    assert (await client.post("/api/auth/demo")).status_code == 200
    demo_child_id = (await client.get("/api/children")).json()[0]["id"]
    assert (await client.post(f"/api/children/{child.id}/diapers", json=wet())).status_code == 404
    res = await client.post(f"/api/children/{demo_child_id}/diapers", json=wet())
    assert res.status_code == 201, res.text
    assert await count_diapers(session, child.id) == 0


# --- database -------------------------------------------------------------------------------


async def test_deleting_a_child_deletes_its_diapers(signed_in, diapers, session, child):
    await signed_in.post(diapers, json=wet())
    await session.execute(delete(Child).where(Child.id == child.id))
    assert await count_diapers(session, child.id) == 0


@pytest.mark.parametrize(
    ("values", "constraint"),
    [
        ({"kind": "soaked"}, "ck_diaper_entries_kind"),
        ({"kind": "dirty", "colour": "red"}, "ck_diaper_entries_colour"),
        ({"kind": "dirty", "consistency": "hard"}, "ck_diaper_entries_consistency"),
        ({"kind": "wet", "colour": "brown"}, "ck_diaper_entries_wet_has_no_details"),
        ({"kind": "wet", "consistency": "soft"}, "ck_diaper_entries_wet_has_no_details"),
    ],
)
async def test_diaper_check_constraints(session, child, values, constraint):
    with pytest.raises(IntegrityError) as info:
        async with session.begin_nested():
            session.add(DiaperEntry(child_id=child.id, changed_at=NOW, **values))
            await session.flush()
    assert constraint in str(info.value)


# --- concurrency (two real connections, committed data) --------------------------------


@pytest.fixture
async def committed_child(engine):
    """A user with one child, committed outside the rollback fixture; removed (cascade) afterwards."""
    maker = async_sessionmaker(engine, expire_on_commit=False)
    async with maker() as s:
        user = await identity_service.create_user(s, f"race-{uuid.uuid4().hex}@eksempel.no", PASSWORD)
        c = await children_service.create_child(s, user.id, ChildCreate(name="Emma", birth_date=date(2026, 3, 12)))
        await s.commit()
    try:
        yield maker, c
    finally:
        async with maker() as s:
            await s.execute(delete(User).where(User.id == user.id))
            await s.commit()


async def _create_and_commit(maker, child_id, data):
    async with maker() as s:
        try:
            entry, created = await diapers_service.create_diaper(s, child_id, data)
            await s.commit()
            return ("created" if created else "replayed", entry.id)
        except (ApiError, IntegrityError) as exc:
            await s.rollback()
            return ("error", exc)


async def test_concurrent_retries_with_the_same_id_store_one_diaper(committed_child):
    maker, c = committed_child
    data = DiaperCreate(id=uuid.uuid4(), changed_at=NOW - timedelta(hours=1), kind="wet")
    results = await asyncio.gather(*(_create_and_commit(maker, c.id, data) for _ in range(2)))
    assert sorted(r[0] for r in results) == ["created", "replayed"], results
    assert {r[1] for r in results} == {data.id}
    async with maker() as s:
        assert await count_diapers(s, c.id) == 1
