"""Sleep create, complete, rate and delete; overlap is refused on every path (Story 2.1, AD-8/9/26)."""

import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

import bcrypt
import pytest
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.errors import ApiError
from app.modules.children import service as children_service
from app.modules.children.models import Child
from app.modules.children.schemas import ChildCreate
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
from app.modules.sleep import domain
from app.modules.sleep import service as sleep_service
from app.modules.sleep.models import SleepEntry
from app.modules.sleep.schemas import SleepCreate

PASSWORD = "riktig-passord"
NOW = datetime(2026, 12, 13, 12, 0, tzinfo=UTC)


def iso(value: datetime) -> str:
    return value.isoformat().replace("+00:00", "Z")


def at(**delta) -> str:
    """NOW minus/plus a delta as an ISO string with Z, e.g. at(hours=-2)."""
    return iso(NOW + timedelta(**delta))


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setattr(sleep_service, "now", lambda: NOW)


@pytest.fixture(autouse=True)
def cheap_bcrypt(monkeypatch):
    """Every test signs in; the lowest bcrypt cost keeps this module fast. Login is tested elsewhere."""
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
async def signed_in(client, real_user):
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    return client


@pytest.fixture
def sleeps(child):
    return f"/api/children/{child.id}/sleeps"


async def count_sleeps(session, child_id) -> int:
    stmt = select(func.count()).select_from(SleepEntry).where(SleepEntry.child_id == child_id)
    return (await session.execute(stmt)).scalar_one()


async def post(c, url, **body):
    return await c.post(url, json=body)


# --- create -----------------------------------------------------------------------------


async def test_create_open_sleep(signed_in, sleeps):
    res = await post(signed_in, sleeps, started_at=iso(NOW))
    assert res.status_code == 201, res.text
    body = res.json()
    assert set(body) == {"id", "started_at", "ended_at", "quality", "duration_minutes"}
    assert body["started_at"] == "2026-12-13T12:00:00Z"
    assert body["ended_at"] is None and body["quality"] == "not_rated" and body["duration_minutes"] is None


async def test_create_after_the_fact_across_midnight_in_utc(signed_in, sleeps, session, child):
    # 22:40 → 03:15 next day, local Oslo time (+01:00); stored and returned in UTC.
    res = await post(
        signed_in, sleeps, started_at="2026-12-12T22:40:00+01:00", ended_at="2026-12-13T03:15:00+01:00", quality="calm"
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["started_at"] == "2026-12-12T21:40:00Z" and body["ended_at"] == "2026-12-13T02:15:00Z"
    assert body["quality"] == "calm" and body["duration_minutes"] == 275
    assert await count_sleeps(session, child.id) == 1


async def test_explicit_null_ended_at_creates_an_open_sleep(signed_in, sleeps):
    res = await signed_in.post(sleeps, json={"started_at": at(hours=-1), "ended_at": None})
    assert res.status_code == 201, res.text
    assert res.json()["ended_at"] is None and res.json()["duration_minutes"] is None


async def test_siblings_may_sleep_at_the_same_time(signed_in, sleeps, session, real_user, child):
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    assert (await post(signed_in, f"/api/children/{sibling.id}/sleeps", started_at=at(hours=-3))).status_code == 201
    res = await post(signed_in, sleeps, started_at=at(hours=-2), ended_at=at(hours=-1))
    assert res.status_code == 201, res.text
    assert await count_sleeps(session, sibling.id) == 1 and await count_sleeps(session, child.id) == 1


async def test_duration_is_floored(signed_in, sleeps):
    res = await post(signed_in, sleeps, started_at=at(hours=-2), ended_at=at(hours=-2, minutes=44, seconds=59))
    assert res.status_code == 201 and res.json()["duration_minutes"] == 44


async def test_touching_endpoints_are_allowed(signed_in, sleeps):
    assert (await post(signed_in, sleeps, started_at=at(hours=-3), ended_at=at(hours=-2))).status_code == 201
    # Starts exactly at the other's end, and ends exactly at another's start.
    assert (await post(signed_in, sleeps, started_at=at(hours=-2), ended_at=at(hours=-1))).status_code == 201
    assert (await post(signed_in, sleeps, started_at=at(hours=-4), ended_at=at(hours=-3))).status_code == 201
    # An open sleep may start at the latest end.
    assert (await post(signed_in, sleeps, started_at=at(hours=-1))).status_code == 201


@pytest.mark.parametrize(
    ("start", "end"),
    [
        # The first sleep is 09:00–10:00Z (NOW is 12:00Z).
        ({"hours": -3, "minutes": 30}, {"hours": -1}),  # 09:30–11:00, overlaps the end
        ({"hours": -4}, {"hours": -3, "minutes": 1}),  # 08:00–09:01, overlaps the start
        ({"hours": -3, "minutes": 15}, {"hours": -3, "minutes": 45}),  # contained
        ({"hours": -5}, {"hours": -1}),  # containing
        ({"hours": -3}, {"hours": -2}),  # identical
        ({"hours": -3, "minutes": 30}, None),  # open, starting inside
        ({"hours": -4}, None),  # open, starting before
    ],
)
async def test_overlap_is_409_with_conflict_and_stores_nothing(signed_in, sleeps, session, child, start, end):
    first = (await post(signed_in, sleeps, started_at=at(hours=-3), ended_at=at(hours=-2))).json()
    body = {"started_at": at(**start)} | ({"ended_at": at(**end)} if end else {})
    res = await signed_in.post(sleeps, json=body)
    assert res.status_code == 409, res.text
    error = res.json()["error"]
    assert error["code"] == "sleep_overlap"
    assert error["details"]["conflict"] == {"id": first["id"], "started_at": first["started_at"], "ended_at": first["ended_at"]}
    assert await count_sleeps(session, child.id) == 1


async def test_overlap_across_midnight(signed_in, sleeps):
    night = (await post(signed_in, sleeps, started_at="2026-12-11T21:40:00Z", ended_at="2026-12-12T05:15:00Z")).json()
    res = await post(signed_in, sleeps, started_at="2026-12-12T00:30:00Z", ended_at="2026-12-12T01:00:00Z")
    assert res.status_code == 409 and res.json()["error"]["details"]["conflict"]["id"] == night["id"]


async def test_completed_sleep_after_an_open_sleep_is_409(signed_in, sleeps):
    open_sleep = (await post(signed_in, sleeps, started_at=at(hours=-3))).json()
    res = await post(signed_in, sleeps, started_at=at(hours=-1), ended_at=at(minutes=-30))
    assert res.status_code == 409
    assert res.json()["error"]["details"]["conflict"] == {
        "id": open_sleep["id"],
        "started_at": open_sleep["started_at"],
        "ended_at": None,
    }


async def test_second_open_sleep_is_409(signed_in, sleeps, session, child):
    open_sleep = (await post(signed_in, sleeps, started_at=at(hours=-1))).json()
    res = await post(signed_in, sleeps, started_at=iso(NOW))
    assert res.status_code == 409
    conflict = res.json()["error"]["details"]["conflict"]
    assert conflict["id"] == open_sleep["id"] and conflict["ended_at"] is None
    assert await count_sleeps(session, child.id) == 1


@pytest.mark.parametrize("end", [{"hours": -2}, {"hours": -3}])
async def test_end_not_after_start_is_422(signed_in, sleeps, session, child, end):
    res = await post(signed_in, sleeps, started_at=at(hours=-2), ended_at=at(**end))
    assert res.status_code == 422
    error = res.json()["error"]
    assert error["code"] == "sleep_end_before_start" and "ended_at" in error["fields"]
    assert await count_sleeps(session, child.id) == 0


async def test_end_before_start_wins_over_future(signed_in, sleeps):
    res = await post(signed_in, sleeps, started_at=at(hours=2), ended_at=at(hours=1))
    assert res.status_code == 422 and res.json()["error"]["code"] == "sleep_end_before_start"


@pytest.mark.parametrize(
    ("body", "fields"),
    [
        ({"started_at": at(minutes=5, seconds=1)}, {"started_at"}),
        ({"started_at": at(hours=-1), "ended_at": at(minutes=6)}, {"ended_at"}),
        ({"started_at": at(minutes=10), "ended_at": at(minutes=20)}, {"started_at", "ended_at"}),
    ],
)
async def test_future_times_are_422_in_future(signed_in, sleeps, session, child, body, fields):
    res = await signed_in.post(sleeps, json=body)
    assert res.status_code == 422
    error = res.json()["error"]
    assert error["code"] == "in_future" and set(error["fields"]) == fields
    assert await count_sleeps(session, child.id) == 0


async def test_five_minutes_ahead_is_still_allowed(signed_in, sleeps):
    res = await post(signed_in, sleeps, started_at=at(minutes=1), ended_at=at(minutes=5))
    assert res.status_code == 201, res.text


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"started_at": "2026-12-13T10:00:00"}, "started_at"),
        ({"started_at": at(hours=-2), "ended_at": "2026-12-13T11:00:00"}, "ended_at"),
        ({}, "started_at"),
        ({"started_at": None}, "started_at"),
        ({"started_at": 1765620000}, "started_at"),
        ({"started_at": "1765620000"}, "started_at"),
        ({"started_at": " +1765620000.5 "}, "started_at"),
        ({"started_at": ".5"}, "started_at"),
        ({"started_at": at(hours=-2), "ended_at": "1765620000"}, "ended_at"),
        ({"started_at": "i går"}, "started_at"),
        ({"started_at": "0001-01-01T00:30:00+01:00"}, "started_at"),
        ({"started_at": "9999-12-31T23:30:00-01:00"}, "started_at"),
        ({"started_at": at(hours=-2), "ended_at": "9999-12-31T23:30:00-01:00"}, "ended_at"),
        ({"started_at": at(hours=-2), "quality": "sleepy"}, "quality"),
        ({"started_at": at(hours=-2), "quality": None}, "quality"),
        ({"started_at": at(hours=-2), "id": "not-a-uuid"}, "id"),
    ],
)
async def test_invalid_create_is_422_validation_error(signed_in, sleeps, body, field):
    res = await signed_in.post(sleeps, json=body)
    assert res.status_code == 422, res.text
    error = res.json()["error"]
    assert error["code"] == "validation_error" and field in error["fields"]


async def test_extra_create_fields_are_ignored(signed_in, sleeps):
    res = await post(signed_in, sleeps, started_at=at(hours=-1), duration_minutes=999, child_id=str(uuid.uuid4()))
    assert res.status_code == 201 and res.json()["duration_minutes"] is None


# --- idempotent create (AD-26) ----------------------------------------------------------


async def test_retry_with_same_id_returns_the_stored_entry(signed_in, sleeps, session, child):
    client_id = str(uuid.uuid4())
    first = await post(signed_in, sleeps, id=client_id, started_at=at(hours=-3), ended_at=at(hours=-2), quality="calm")
    assert first.status_code == 201 and first.json()["id"] == client_id
    # Same payload: no self-overlap.
    again = await post(signed_in, sleeps, id=client_id, started_at=at(hours=-3), ended_at=at(hours=-2), quality="calm")
    assert again.status_code == 200 and again.json() == first.json()
    # Any payload is ignored, even an invalid or future one.
    other = await post(signed_in, sleeps, id=client_id, started_at=at(hours=3), ended_at=at(hours=1))
    assert other.status_code == 200 and other.json() == first.json()
    assert await count_sleeps(session, child.id) == 1


async def test_id_of_another_child_is_409_conflict(signed_in, sleeps, session, real_user, child):
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    client_id = str(uuid.uuid4())
    assert (await post(signed_in, f"/api/children/{sibling.id}/sleeps", id=client_id, started_at=at(hours=-1))).status_code == 201
    res = await post(signed_in, sleeps, id=client_id, started_at=at(hours=-5), ended_at=at(hours=-4))
    assert res.status_code == 409 and res.json()["error"]["code"] == "conflict"
    assert await count_sleeps(session, child.id) == 0


# --- PATCH ------------------------------------------------------------------------------


async def test_complete_an_open_sleep(signed_in, sleeps):
    sleep = (await post(signed_in, sleeps, started_at="2026-12-12T21:40:00Z")).json()
    res = await signed_in.patch(f"{sleeps}/{sleep['id']}", json={"ended_at": "2026-12-13T03:15:00+01:00"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ended_at"] == "2026-12-13T02:15:00Z" and body["duration_minutes"] == 275
    assert body["quality"] == "not_rated"


async def test_complete_touching_a_previous_sleep_does_not_conflict_with_itself(signed_in, sleeps):
    assert (await post(signed_in, sleeps, started_at=at(hours=-4), ended_at=at(hours=-3))).status_code == 201
    sleep = (await post(signed_in, sleeps, started_at=at(hours=-3))).json()
    res = await signed_in.patch(f"{sleeps}/{sleep['id']}", json={"ended_at": iso(NOW), "quality": "restless"})
    assert res.status_code == 200, res.text
    assert res.json()["duration_minutes"] == 180 and res.json()["quality"] == "restless"


@pytest.mark.parametrize(
    ("end", "code", "field"),
    [
        ({"hours": -2}, "sleep_end_before_start", "ended_at"),
        ({"hours": -3}, "sleep_end_before_start", "ended_at"),
        ({"minutes": 6}, "in_future", "ended_at"),
    ],
)
async def test_complete_with_bad_end_is_422(signed_in, sleeps, end, code, field):
    sleep = (await post(signed_in, sleeps, started_at=at(hours=-2))).json()
    res = await signed_in.patch(f"{sleeps}/{sleep['id']}", json={"ended_at": at(**end)})
    assert res.status_code == 422
    error = res.json()["error"]
    assert error["code"] == code and set(error["fields"]) == {field}


async def test_complete_runs_the_conflict_search_excluding_itself(signed_in, sleeps, monkeypatch):
    """An open sleep cannot coexist with a later one, so inject one to reach the PATCH 409 path."""
    sleep = (await post(signed_in, sleeps, started_at=at(hours=-3))).json()
    ghost = SleepEntry(id=uuid.uuid4(), started_at=NOW - timedelta(hours=1), ended_at=NOW - timedelta(minutes=30))
    real = sleep_service.repository.overlapping_candidates

    async def with_ghost(*args, **kwargs):
        return [*(await real(*args, **kwargs)), ghost]

    monkeypatch.setattr(sleep_service.repository, "overlapping_candidates", with_ghost)
    res = await signed_in.patch(f"{sleeps}/{sleep['id']}", json={"ended_at": iso(NOW)})
    assert res.status_code == 409
    assert res.json()["error"]["details"]["conflict"]["id"] == str(ghost.id)
    ok = await signed_in.patch(f"{sleeps}/{sleep['id']}", json={"ended_at": at(hours=-1)})
    assert ok.status_code == 200 and ok.json()["duration_minutes"] == 120


async def test_patch_ended_at_on_completed_sleep(signed_in, sleeps):
    sleep = (await post(signed_in, sleeps, started_at=at(hours=-3), ended_at=at(hours=-2))).json()
    url = f"{sleeps}/{sleep['id']}"
    same = await signed_in.patch(url, json={"ended_at": "2026-12-13T11:00:00+01:00"})  # same instant, other offset
    assert same.status_code == 200 and same.json() == sleep
    other = await signed_in.patch(url, json={"ended_at": at(hours=-1)})
    assert other.status_code == 409 and other.json()["error"]["code"] == "sleep_already_completed"


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"ended_at": None}, "ended_at"),
        ({"quality": None}, "quality"),
        ({"started_at": "2026-12-13T09:00:00Z"}, "started_at"),
        ({"ended_at": "2026-12-13T11:00:00"}, "ended_at"),
        ({"ended_at": "1765620000"}, "ended_at"),
        ({"ended_at": 1765620000}, "ended_at"),
        ({"ended_at": "9999-12-31T23:30:00-01:00"}, "ended_at"),
        ({"ended_at": "0001-01-01T00:30:00+01:00"}, "ended_at"),
        ({"quality": "sleepy"}, "quality"),
        ({"ended_at": iso(NOW), "id": str(uuid.uuid4())}, "id"),
    ],
)
async def test_invalid_patch_is_422_validation_error(signed_in, sleeps, body, field):
    sleep = (await post(signed_in, sleeps, started_at=at(hours=-2))).json()
    res = await signed_in.patch(f"{sleeps}/{sleep['id']}", json=body)
    assert res.status_code == 422
    error = res.json()["error"]
    assert error["code"] == "validation_error" and field in error["fields"]


@pytest.mark.parametrize("completed", [False, True])
async def test_patch_quality(signed_in, sleeps, completed):
    body = {"started_at": at(hours=-2)} | ({"ended_at": at(hours=-1)} if completed else {})
    sleep = (await signed_in.post(sleeps, json=body)).json()
    url = f"{sleeps}/{sleep['id']}"
    for quality in ("calm", "restless", "not_rated"):
        res = await signed_in.patch(url, json={"quality": quality})
        assert res.status_code == 200 and res.json()["quality"] == quality
        assert res.json()["ended_at"] == sleep["ended_at"]


async def test_empty_patch_is_a_no_op(signed_in, sleeps):
    sleep = (await post(signed_in, sleeps, started_at=at(hours=-2))).json()
    res = await signed_in.patch(f"{sleeps}/{sleep['id']}", json={})
    assert res.status_code == 200 and res.json() == sleep


async def test_patch_missing_or_other_childs_sleep_is_404(signed_in, sleeps, session, real_user):
    res = await signed_in.patch(f"{sleeps}/{uuid.uuid4()}", json={"quality": "calm"})
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    theirs = (await post(signed_in, f"/api/children/{sibling.id}/sleeps", started_at=at(hours=-1))).json()
    res = await signed_in.patch(f"{sleeps}/{theirs['id']}", json={"quality": "calm"})
    assert res.status_code == 404


# --- DELETE -----------------------------------------------------------------------------


async def test_delete_is_204_and_idempotent(signed_in, sleeps, session, child):
    sleep = (await post(signed_in, sleeps, started_at=at(hours=-2))).json()
    url = f"{sleeps}/{sleep['id']}"
    first = await signed_in.delete(url)
    assert first.status_code == 204 and first.content == b""
    assert await count_sleeps(session, child.id) == 0
    assert (await signed_in.delete(url)).status_code == 204
    assert (await signed_in.delete(f"{sleeps}/{uuid.uuid4()}")).status_code == 204
    assert (await signed_in.patch(url, json={"quality": "calm"})).status_code == 404
    # The freed interval can be logged again.
    assert (await post(signed_in, sleeps, started_at=at(hours=-2))).status_code == 201


async def test_delete_does_not_touch_another_childs_sleep(signed_in, sleeps, session, real_user):
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    theirs = (await post(signed_in, f"/api/children/{sibling.id}/sleeps", started_at=at(hours=-1))).json()
    assert (await signed_in.delete(f"{sleeps}/{theirs['id']}")).status_code == 204
    assert await count_sleeps(session, sibling.id) == 1


# --- access -----------------------------------------------------------------------------


@pytest.mark.parametrize("method", ["POST", "PATCH", "DELETE"])
async def test_cross_site_writes_are_refused(signed_in, sleeps, method):
    path = sleeps if method == "POST" else f"{sleeps}/{uuid.uuid4()}"
    body = {"started_at": at(hours=-1)} if method == "POST" else {"quality": "calm"}
    res = await signed_in.request(method, path, json=body, headers={"sec-fetch-site": "cross-site"})
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize("method", ["POST", "PATCH", "DELETE"])
async def test_sleep_routes_need_a_session(client, child, method):
    path = f"/api/children/{child.id}/sleeps" + ("" if method == "POST" else f"/{uuid.uuid4()}")
    res = await client.request(method, path, json={"started_at": at(hours=-1)})
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


async def test_other_accounts_child_is_404(signed_in, session):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    await session.commit()
    res = await post(signed_in, f"/api/children/{theirs.id}/sleeps", started_at=at(hours=-1))
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"
    assert await count_sleeps(session, theirs.id) == 0


# --- database -------------------------------------------------------------------------


async def test_deleting_a_child_deletes_its_sleeps(signed_in, sleeps, session, child):
    assert (await post(signed_in, sleeps, started_at=at(hours=-1))).status_code == 201
    await session.execute(delete(Child).where(Child.id == child.id))
    assert await count_sleeps(session, child.id) == 0


async def test_constraint_backstop_answers_409_without_details(signed_in, sleeps, session, child, monkeypatch):
    assert (await post(signed_in, sleeps, started_at=at(hours=-3), ended_at=at(hours=-1))).status_code == 201
    monkeypatch.setattr(domain, "find_conflict", lambda *args, **kwargs: None)
    res = await post(signed_in, sleeps, started_at=at(hours=-2), ended_at=at(hours=-1, minutes=30))
    assert res.status_code == 409
    error = res.json()["error"]
    assert error["code"] == "sleep_overlap" and "details" not in error


@pytest.mark.parametrize(
    ("sql", "constraint"),
    [
        (
            "INSERT INTO sleep_entries (id, child_id, started_at, quality) VALUES (:id, :child, now(), 'sleepy')",
            "ck_sleep_entries_quality",
        ),
        (
            "INSERT INTO sleep_entries (id, child_id, started_at, ended_at) VALUES (:id, :child, now(), now())",
            "ck_sleep_entries_end_after_start",
        ),
        (
            "INSERT INTO sleep_entries (id, child_id, started_at, ended_at)"
            " VALUES (:id, :child, now(), now() - interval '1 minute')",
            "ck_sleep_entries_end_after_start",
        ),
    ],
)
async def test_check_constraints(session, child, sql, constraint):
    with pytest.raises(IntegrityError) as info:
        async with session.begin_nested():
            await session.execute(text(sql), {"id": uuid.uuid4(), "child": child.id})
    assert constraint in str(info.value)


async def test_quality_defaults_to_not_rated_in_the_database(session, child):
    sleep_id = uuid.uuid4()
    await session.execute(
        text("INSERT INTO sleep_entries (id, child_id, started_at) VALUES (:id, :child, now())"),
        {"id": sleep_id, "child": child.id},
    )
    quality = (await session.execute(text("SELECT quality FROM sleep_entries WHERE id = :id"), {"id": sleep_id})).scalar_one()
    assert quality == "not_rated"


async def test_exclusion_constraint_refuses_two_open_sleeps(session, child):
    await session.execute(
        text("INSERT INTO sleep_entries (id, child_id, started_at) VALUES (:id, :child, :t)"),
        {"id": uuid.uuid4(), "child": child.id, "t": NOW - timedelta(hours=2)},
    )
    with pytest.raises(IntegrityError) as info:
        async with session.begin_nested():
            await session.execute(
                text("INSERT INTO sleep_entries (id, child_id, started_at) VALUES (:id, :child, :t)"),
                {"id": uuid.uuid4(), "child": child.id, "t": NOW - timedelta(hours=1)},
            )
    assert "ex_sleep_entries_no_overlap" in str(info.value)


# --- concurrency (two real connections, committed data) --------------------------------


@pytest.fixture
async def committed_child(engine):
    """A user and child committed outside the rollback fixture; removed (cascade) afterwards."""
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


async def _create_and_commit(maker, child_id, data: SleepCreate):
    async with maker() as s:
        try:
            entry, created = await sleep_service.create_sleep(s, child_id, data)
            await s.commit()
            return ("created" if created else "replayed", entry.id)
        except (ApiError, IntegrityError) as exc:
            await s.rollback()
            return ("error", exc)


async def test_two_overlapping_creates_race_and_exactly_one_wins(committed_child):
    maker, c = committed_child
    a = SleepCreate(started_at=NOW - timedelta(hours=3), ended_at=NOW - timedelta(hours=1))
    b = SleepCreate(started_at=NOW - timedelta(hours=2), ended_at=NOW)
    results = await asyncio.gather(_create_and_commit(maker, c.id, a), _create_and_commit(maker, c.id, b))
    outcomes = sorted(r[0] for r in results)
    assert outcomes == ["created", "error"], results
    winner = next(r[1] for r in results if r[0] == "created")
    error = next(r[1] for r in results if r[0] == "error")
    # The child lock serializes the two writes, so the loser sees the winner in the domain check.
    assert isinstance(error, ApiError) and error.code == "sleep_overlap"
    assert error.details is not None and error.details.conflict is not None
    assert str(error.details.conflict.id) == str(winner)
    async with maker() as s:
        assert await count_sleeps(s, c.id) == 1


async def test_concurrent_retries_with_the_same_id_do_not_overlap_themselves(committed_child):
    maker, c = committed_child
    data = SleepCreate(id=uuid.uuid4(), started_at=NOW - timedelta(hours=2))
    results = await asyncio.gather(_create_and_commit(maker, c.id, data), _create_and_commit(maker, c.id, data))
    assert sorted(r[0] for r in results) == ["created", "replayed"], results
    assert {r[1] for r in results} == {data.id}
    async with maker() as s:
        assert await count_sleeps(s, c.id) == 1
