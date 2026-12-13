"""reset-demo writes the generated diapers through the diapers service, in the same transaction
as the demo child, sleeps and meals, and never touches a Real Account (Story 7.2, AD-17, AR25/AR35)."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import bcrypt
import pytest
from sqlalchemy import func, select

from app.modules.children.models import Child
from app.modules.diapers import repository as diapers_repository
from app.modules.diapers import service as diapers_service
from app.modules.diapers.models import DiaperEntry
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
from app.modules.meals import service as meals_service
from app.modules.sleep import service as sleep_service
from app.modules.sleep.models import SleepEntry
from app.seed import demo as demo_seed
from app.seed.demo import reset_demo_in
from app.seed.generator import EMPTY_DAY_OFFSET, DemoDiaper, generate_demo_diapers, generate_demo_sleeps

OSLO = ZoneInfo("Europe/Oslo")
DAYS = [date(2026, 12, 12), date(2026, 3, 29), date(2026, 10, 25)]
NOWS = [datetime(d.year, d.month, d.day, h, m, tzinfo=OSLO) for d in DAYS for h, m in [(0, 5), (6, 0), (23, 55)]]
PASSWORD = "riktig-passord"
EVER = (datetime(2000, 1, 1, tzinfo=UTC), datetime(2100, 1, 1, tzinfo=UTC))


@pytest.fixture(autouse=True)
def cheap_bcrypt(monkeypatch):
    real = bcrypt.gensalt
    monkeypatch.setattr(bcrypt, "gensalt", lambda rounds=4, prefix=b"2b": real(4, prefix))


@pytest.fixture(autouse=True)
def no_demo_meals(monkeypatch):
    """These tests are about the diapers; the meals (~3 s per reset) are tested in test_demo_meals.py."""
    monkeypatch.setattr(demo_seed, "generate_demo_meals", lambda now, tz: [])


def use_clock(monkeypatch, now: datetime) -> None:
    """Run the reset as if the server clock read ``now`` (every service judges in_future by it)."""
    for service in (sleep_service, meals_service, diapers_service):
        monkeypatch.setattr(service, "now", lambda: now.astimezone(UTC))


def as_row(d) -> tuple:
    """A stored ``DiaperEntry`` or a planned ``DemoDiaper`` in one comparable shape."""
    return (d.changed_at, d.kind, d.colour, d.consistency, d.comment)


async def demo_child(session) -> Child:
    stmt = select(Child).join(User, User.id == Child.user_id).where(User.is_demo)
    return (await session.execute(stmt)).scalar_one()


async def demo_diapers(session) -> list[DiaperEntry]:
    child = await demo_child(session)
    _, diapers = await diapers_repository.overview_rows(session, child.id, *EVER)
    return diapers


@pytest.mark.parametrize("now", NOWS, ids=lambda n: n.strftime("%Y-%m-%d_%H%M"))
async def test_reset_writes_the_generated_diapers_through_the_service(session, monkeypatch, now):
    use_clock(monkeypatch, now)
    calls = []
    real_create = diapers_service.create_diaper

    async def spy(session_, child_id, data):
        calls.append(child_id)
        return await real_create(session_, child_id, data)

    monkeypatch.setattr(diapers_service, "create_diaper", spy)
    expected: list[DemoDiaper] = generate_demo_diapers(now, OSLO)

    # A second reset replaces the diapers, it does not add to them.
    resets = 2 if now == NOWS[0] else 1
    for _ in range(resets):
        await reset_demo_in(session, now)
        await session.commit()

    child = await demo_child(session)
    stored = await demo_diapers(session)
    assert len(expected) > 120
    assert [as_row(d) for d in stored] == [as_row(d) for d in expected]
    assert len(calls) == resets * len(expected) and set(calls[-len(expected) :]) == {child.id}
    assert (await session.execute(select(func.count()).select_from(DiaperEntry))).scalar_one() == len(expected)
    # The sleeps are still exactly the generated ones.
    sleeps = (await session.execute(select(func.count()).select_from(SleepEntry).where(SleepEntry.child_id == child.id))).scalar_one()
    assert sleeps == len(generate_demo_sleeps(now, OSLO))


async def test_the_last_seven_days_have_diapers_except_the_empty_day(session, monkeypatch):
    now = datetime(2026, 12, 12, 12, 0, tzinfo=OSLO)
    use_clock(monkeypatch, now)
    await reset_demo_in(session, now)
    await session.commit()
    child = await demo_child(session)
    today = now.date()
    window_from = datetime.combine(today - timedelta(days=6), datetime.min.time(), tzinfo=OSLO)
    window_to = datetime.combine(today + timedelta(days=1), datetime.min.time(), tzinfo=OSLO)
    last, diapers = await diapers_repository.overview_rows(session, child.id, window_from, window_to)
    assert last == diapers[-1].changed_at
    days = {d.changed_at.astimezone(OSLO).date() for d in diapers}
    window = [today - timedelta(days=o) for o in range(7)]
    assert [d for d in window if d not in days] == [today - timedelta(days=EMPTY_DAY_OFFSET)]
    assert {d.kind for d in diapers} == {"wet", "dirty", "both"}


async def test_a_failing_diaper_rolls_back_the_whole_reset(session, monkeypatch):
    now = NOWS[2]
    use_clock(monkeypatch, now)
    await reset_demo_in(session, now)
    await session.commit()
    before_child = (await demo_child(session)).id
    before = [as_row(d) for d in await demo_diapers(session)]

    real_create = diapers_service.create_diaper
    calls = 0

    async def fail_on_twentieth(session_, child_id, data):
        nonlocal calls
        calls += 1
        if calls == 20:
            raise RuntimeError("seed failure")
        return await real_create(session_, child_id, data)

    monkeypatch.setattr(diapers_service, "create_diaper", fail_on_twentieth)
    use_clock(monkeypatch, NOWS[5])
    with pytest.raises(RuntimeError):
        async with session.begin_nested():
            await reset_demo_in(session, NOWS[5])
    assert calls == 20

    session.expire_all()
    assert (await demo_child(session)).id == before_child
    assert [as_row(d) for d in await demo_diapers(session)] == before


async def test_reset_leaves_a_real_accounts_diapers_untouched(client, session, monkeypatch):
    now = datetime(2026, 12, 12, 12, 0, tzinfo=UTC)
    use_clock(monkeypatch, now)
    real_id = (await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)).id
    await session.commit()
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    res = await client.post("/api/children", json={"name": "Ekte", "birth_date": "2026-03-01"})
    assert res.status_code == 201, res.text
    child_id = res.json()["id"]
    for body in [
        {"changed_at": "2026-12-12T08:10:00Z", "kind": "wet"},
        {"changed_at": "2026-12-12T09:10:00Z", "kind": "both", "colour": "green", "consistency": "runny", "comment": "Notat"},
    ]:
        res = await client.post(f"/api/children/{child_id}/diapers", json=body)
        assert res.status_code == 201, res.text

    async def snapshot():
        session.expire_all()
        rows = (
            await session.execute(select(DiaperEntry).join(Child).where(Child.user_id == real_id).order_by(DiaperEntry.changed_at))
        ).scalars().all()
        return [(d.id, d.child_id, *as_row(d), d.created_at) for d in rows]

    before = await snapshot()
    assert len(before) == 2
    for _ in range(2):
        await reset_demo_in(session, now)
        await session.commit()
    assert await snapshot() == before
    total = (await session.execute(select(func.count()).select_from(DiaperEntry))).scalar_one()
    assert total == 2 + len(await demo_diapers(session))
