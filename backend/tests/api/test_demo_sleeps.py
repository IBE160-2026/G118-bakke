"""reset-demo writes the generated sleeps through the sleep service, in one transaction,
and never touches a Real Account (Story 2.6, AD-17, AR25/AR35)."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import bcrypt
import pytest
from sqlalchemy import func, select

from app.modules.children.models import Child
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
from app.modules.sleep import service as sleep_service
from app.modules.sleep.models import SleepEntry
from app.seed import demo as demo_seed
from app.seed.demo import DEMO_CHILD_NAME, reset_demo_in
from app.seed.generator import generate_demo_sleeps

OSLO = ZoneInfo("Europe/Oslo")
DAYS = [date(2026, 12, 12), date(2026, 3, 29), date(2026, 10, 25)]
NOWS = [datetime(d.year, d.month, d.day, h, m, tzinfo=OSLO) for d in DAYS for h, m in [(0, 5), (6, 0), (23, 55)]]
PASSWORD = "riktig-passord"


@pytest.fixture(autouse=True)
def cheap_bcrypt(monkeypatch):
    real = bcrypt.gensalt
    monkeypatch.setattr(bcrypt, "gensalt", lambda rounds=4, prefix=b"2b": real(4, prefix))


@pytest.fixture(autouse=True)
def no_demo_meals(monkeypatch):
    """These tests are about the sleeps; the meals (~3 s per reset) are tested in test_demo_meals.py."""
    monkeypatch.setattr(demo_seed, "generate_demo_meals", lambda now, tz: [])
    monkeypatch.setattr(demo_seed, "generate_demo_diapers", lambda now, tz: [])


def use_clock(monkeypatch, now: datetime) -> None:
    """Run the reset as if the server clock read ``now`` (the service judges in_future by it)."""
    monkeypatch.setattr(sleep_service, "now", lambda: now.astimezone(UTC))


async def demo_sleeps(session) -> list[tuple]:
    stmt = (
        select(SleepEntry.started_at, SleepEntry.ended_at, SleepEntry.quality)
        .join(Child, Child.id == SleepEntry.child_id)
        .join(User, User.id == Child.user_id)
        .where(User.is_demo)
        .order_by(SleepEntry.started_at)
    )
    return [tuple(row) for row in (await session.execute(stmt)).all()]


@pytest.mark.parametrize("now", NOWS, ids=lambda n: n.strftime("%Y-%m-%d_%H%M"))
async def test_reset_writes_the_generated_sleeps_through_the_service(session, monkeypatch, now):
    use_clock(monkeypatch, now)
    calls = []
    real_create = sleep_service.create_sleep

    async def spy(session_, child_id, data):
        calls.append(child_id)
        return await real_create(session_, child_id, data)

    monkeypatch.setattr(sleep_service, "create_sleep", spy)
    expected = [(s.started_at, s.ended_at, s.quality.value) for s in generate_demo_sleeps(now, OSLO)]

    for _ in range(2):  # a second reset replaces the sleeps, it does not add to them
        demo = await reset_demo_in(session, now)
        await session.commit()

    children = (await session.execute(select(Child).where(Child.user_id == demo.id))).scalars().all()
    assert [c.name for c in children] == [DEMO_CHILD_NAME]
    assert len(expected) > 80
    assert await demo_sleeps(session) == expected
    # Every sleep went through the service: once per reset, the last batch for the current child.
    assert len(calls) == 2 * len(expected) and set(calls[len(expected) :]) == {children[0].id}
    assert all(ended is not None for _, ended, _ in expected)


async def test_a_failing_reset_leaves_the_previous_demo_in_place(session, monkeypatch):
    now = NOWS[0]
    use_clock(monkeypatch, now)
    demo_id = (await reset_demo_in(session, now)).id
    await session.commit()
    before_child = (await session.execute(select(Child.id).where(Child.user_id == demo_id))).scalar_one()
    before = await demo_sleeps(session)

    real_create = sleep_service.create_sleep
    calls = 0

    async def fail_on_tenth(session_, child_id, data):
        nonlocal calls
        calls += 1
        if calls == 10:
            raise RuntimeError("seed failure")
        return await real_create(session_, child_id, data)

    monkeypatch.setattr(sleep_service, "create_sleep", fail_on_tenth)
    use_clock(monkeypatch, NOWS[1])
    with pytest.raises(RuntimeError):
        async with session.begin_nested():
            await reset_demo_in(session, NOWS[1])
    assert calls == 10  # nine sleeps were written before the failure, and are undone with the rest

    session.expire_all()
    after_child = (await session.execute(select(Child.id).where(Child.user_id == demo_id))).scalar_one()
    assert after_child == before_child
    assert await demo_sleeps(session) == before


async def test_a_rolled_back_reset_leaves_no_demo_child_or_sleep(session, monkeypatch):
    use_clock(monkeypatch, NOWS[0])
    async with session.begin_nested() as savepoint:
        await reset_demo_in(session, NOWS[0])
        assert len(await demo_sleeps(session)) > 80
        await savepoint.rollback()
    session.expire_all()
    demo_children = (
        await session.execute(select(func.count()).select_from(Child).join(User, User.id == Child.user_id).where(User.is_demo))
    ).scalar_one()
    assert demo_children == 0
    assert await demo_sleeps(session) == []


async def test_reset_leaves_a_real_accounts_rows_untouched(client, session, monkeypatch):
    now = datetime(2026, 12, 12, 12, 0, tzinfo=UTC)
    use_clock(monkeypatch, now)
    real_id = (await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)).id
    await session.commit()
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    res = await client.post("/api/children", json={"name": "Ekte", "birth_date": "2026-03-01"})
    assert res.status_code == 201, res.text
    child_id = res.json()["id"]
    sleeps = f"/api/children/{child_id}/sleeps"
    for body in [
        {"started_at": "2026-12-11T19:30:00Z", "ended_at": "2026-12-12T05:40:00Z", "quality": "calm"},
        {"started_at": "2026-12-12T08:10:00Z", "ended_at": "2026-12-12T09:00:00Z", "quality": "restless"},
        {"started_at": "2026-12-12T11:00:00Z"},  # open
    ]:
        assert (await client.post(sleeps, json=body)).status_code == 201

    async def snapshot():
        session.expire_all()
        user = await session.get(User, real_id)
        kids = (await session.execute(select(Child).where(Child.user_id == real_id))).scalars().all()
        rows = (
            await session.execute(
                select(SleepEntry)
                .join(Child, Child.id == SleepEntry.child_id)
                .where(Child.user_id == real_id)
                .order_by(SleepEntry.started_at)
            )
        ).scalars().all()
        return (
            (user.email, user.password_hash, user.is_demo),
            [(c.id, c.name, c.birth_date, c.nickname, c.comment, c.created_at) for c in kids],
            [(s.id, s.child_id, s.started_at, s.ended_at, s.quality, s.created_at) for s in rows],
        )

    before = await snapshot()
    assert len(before[2]) == 3
    for _ in range(2):
        await reset_demo_in(session, now)
        await session.commit()
    assert await snapshot() == before
    total = (await session.execute(select(func.count()).select_from(SleepEntry))).scalar_one()
    assert total == 3 + len(await demo_sleeps(session))
