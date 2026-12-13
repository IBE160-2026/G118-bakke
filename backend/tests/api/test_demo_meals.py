"""reset-demo writes the generated meals through the meals service, in the same transaction as
the demo child and sleeps, and never touches a Real Account (Story 3.4, AD-17, AR25/AR35)."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import bcrypt
import pytest
from sqlalchemy import func, select

from app.modules.children.models import Child
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
from app.modules.meals import repository as meals_repository
from app.modules.meals import service as meals_service
from app.modules.meals.models import Food, MealEntry, MealItem
from app.modules.sleep import service as sleep_service
from app.modules.sleep.models import SleepEntry
from app.seed import demo as demo_seed
from app.seed.demo import reset_demo_in
from app.seed.generator import EMPTY_DAY_OFFSET, FOODS, DemoMeal, generate_demo_meals, generate_demo_sleeps

OSLO = ZoneInfo("Europe/Oslo")
DAYS = [date(2026, 12, 12), date(2026, 3, 29), date(2026, 10, 25)]
NOWS = [datetime(d.year, d.month, d.day, h, m, tzinfo=OSLO) for d in DAYS for h, m in [(0, 5), (6, 0), (23, 55)]]
PASSWORD = "riktig-passord"
EVER = (datetime(2000, 1, 1, tzinfo=UTC), datetime(2100, 1, 1, tzinfo=UTC))


@pytest.fixture(autouse=True)
def no_demo_diapers(monkeypatch):
    """These tests are about the meals; the diapers are tested in test_demo_diapers.py."""
    monkeypatch.setattr(demo_seed, "generate_demo_diapers", lambda now, tz: [])


@pytest.fixture(autouse=True)
def cheap_bcrypt(monkeypatch):
    real = bcrypt.gensalt
    monkeypatch.setattr(bcrypt, "gensalt", lambda rounds=4, prefix=b"2b": real(4, prefix))


def use_clock(monkeypatch, now: datetime) -> None:
    """Run the reset as if the server clock read ``now`` (both services judge in_future by it)."""
    monkeypatch.setattr(sleep_service, "now", lambda: now.astimezone(UTC))
    monkeypatch.setattr(meals_service, "now", lambda: now.astimezone(UTC))


def as_row(meal) -> tuple:
    """A stored ``repository.Meal`` or a planned ``DemoMeal`` in one comparable shape."""
    items = tuple((i.name, i.amount, i.unit) for i in meal.items)
    return (meal.meal_type, meal.started_at, meal.ended_at, meal.side, meal.amount_ml, meal.bottle_subtype, items)


async def demo_child(session) -> Child:
    stmt = select(Child).join(User, User.id == Child.user_id).where(User.is_demo)
    return (await session.execute(stmt)).scalar_one()


async def demo_meals(session) -> list:
    child = await demo_child(session)
    _, meals = await meals_repository.overview_rows(session, child.id, *EVER)
    return meals


@pytest.mark.parametrize("now", NOWS, ids=lambda n: n.strftime("%Y-%m-%d_%H%M"))
async def test_reset_writes_the_generated_meals_through_the_service(session, monkeypatch, now):
    use_clock(monkeypatch, now)
    calls = []
    real_create = meals_service.create_meal

    async def spy(session_, user_id, child_id, data):
        calls.append((user_id, child_id))
        return await real_create(session_, user_id, child_id, data)

    monkeypatch.setattr(meals_service, "create_meal", spy)
    expected: list[DemoMeal] = generate_demo_meals(now, OSLO)

    # A second reset replaces the meals and foods, it does not add to them (once is enough: ~3 s each).
    resets = 2 if now == NOWS[0] else 1
    for _ in range(resets):
        demo = await reset_demo_in(session, now)
        await session.commit()

    child = await demo_child(session)
    stored = await demo_meals(session)
    assert len(expected) > 150
    assert [as_row(m) for m in stored] == [as_row(m) for m in expected]
    # Every meal went through the service: once per reset, the last batch for the current child.
    assert len(calls) == resets * len(expected) and set(calls[-len(expected) :]) == {(demo.id, child.id)}

    # One food per FOODS entry that has been logged, under its own spelling, and each food's
    # first item is flagged first_for_child.
    foods = (await session.execute(select(Food.name).where(Food.user_id == demo.id))).scalars().all()
    logged = {i.name for m in expected for i in m.items}
    assert sorted(foods) == sorted(logged) and logged <= {f.name for f in FOODS}
    firsts: dict[str, datetime] = {}
    for m in stored:
        for item in m.items:
            assert item.first_for_child == (item.name not in firsts)
            firsts.setdefault(item.name, m.started_at)
    # The sleeps are still exactly the generated ones (meals did not change them).
    sleeps = (await session.execute(select(func.count()).select_from(SleepEntry).where(SleepEntry.child_id == child.id))).scalar_one()
    assert sleeps == len(generate_demo_sleeps(now, OSLO))


async def test_the_last_seven_days_show_new_foods_and_one_empty_day(session, monkeypatch):
    now = datetime(2026, 12, 12, 12, 0, tzinfo=OSLO)
    use_clock(monkeypatch, now)
    await reset_demo_in(session, now)
    await session.commit()
    child = await demo_child(session)
    today = now.date()
    window_from = datetime.combine(today - timedelta(days=6), datetime.min.time(), tzinfo=OSLO)
    window_to = datetime.combine(today + timedelta(days=1), datetime.min.time(), tzinfo=OSLO)
    _, meals = await meals_repository.overview_rows(session, child.id, window_from, window_to)
    new_in_window = {i.name for m in meals for i in m.items if i.first_for_child}
    assert {f.name for f in FOODS if f.intro_offset < 7} <= new_in_window

    sleep_starts = (
        await session.execute(select(SleepEntry.started_at).where(SleepEntry.child_id == child.id))
    ).scalars().all()
    days_with_entries = {s.astimezone(OSLO).date() for s in sleep_starts} | {m.started_at.astimezone(OSLO).date() for m in meals}
    window = [today - timedelta(days=o) for o in range(7)]
    assert [d for d in window if d not in days_with_entries] == [today - timedelta(days=EMPTY_DAY_OFFSET)]


async def test_a_failing_meal_rolls_back_the_whole_reset(session, monkeypatch):
    now = NOWS[2]
    use_clock(monkeypatch, now)
    demo_id = (await reset_demo_in(session, now)).id
    await session.commit()
    before_child = (await demo_child(session)).id
    before_meals = [as_row(m) for m in await demo_meals(session)]
    before_sleeps = (await session.execute(select(func.count()).select_from(SleepEntry))).scalar_one()
    before_foods = (await session.execute(select(Food.id, Food.name).where(Food.user_id == demo_id).order_by(Food.name))).all()

    real_create = meals_service.create_meal
    calls = 0

    async def fail_on_twentieth(session_, user_id, child_id, data):
        nonlocal calls
        calls += 1
        if calls == 20:
            raise RuntimeError("seed failure")
        return await real_create(session_, user_id, child_id, data)

    monkeypatch.setattr(meals_service, "create_meal", fail_on_twentieth)
    use_clock(monkeypatch, NOWS[5])
    with pytest.raises(RuntimeError):
        async with session.begin_nested():
            await reset_demo_in(session, NOWS[5])
    assert calls == 20  # the new child, all its sleeps and 19 meals were written, then undone

    session.expire_all()
    assert (await demo_child(session)).id == before_child
    assert [as_row(m) for m in await demo_meals(session)] == before_meals
    assert (await session.execute(select(func.count()).select_from(SleepEntry))).scalar_one() == before_sleeps
    after_foods = (await session.execute(select(Food.id, Food.name).where(Food.user_id == demo_id).order_by(Food.name))).all()
    assert after_foods == before_foods


async def test_reset_leaves_a_real_accounts_meals_and_foods_untouched(client, session, monkeypatch):
    now = datetime(2026, 12, 12, 12, 0, tzinfo=UTC)
    use_clock(monkeypatch, now)
    real_id = (await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)).id
    await session.commit()
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    res = await client.post("/api/children", json={"name": "Ekte", "birth_date": "2026-03-01"})
    assert res.status_code == 201, res.text
    child_id = res.json()["id"]
    for path, body in [
        ("sleeps", {"started_at": "2026-12-12T08:10:00Z", "ended_at": "2026-12-12T09:00:00Z", "quality": "calm"}),
        # Same food names as the demo: the demo's foods must not merge into or replace these.
        ("meals", {"meal_type": "solids", "started_at": "2026-12-12T10:00:00Z",
                   "items": [{"name": "Banan", "amount": 1, "unit": "stk"}, {"name": "Kiwi"}]}),
        ("meals", {"meal_type": "breastfeeding", "started_at": "2026-12-12T07:00:00Z", "duration_minutes": 15}),
        ("meals", {"meal_type": "bottle", "started_at": "2026-12-12T11:00:00Z", "amount_ml": 150,
                   "bottle_subtype": "formula"}),
    ]:
        res = await client.post(f"/api/children/{child_id}/{path}", json=body)
        assert res.status_code == 201, res.text

    async def snapshot():
        session.expire_all()
        user = await session.get(User, real_id)
        kids = (await session.execute(select(Child).where(Child.user_id == real_id))).scalars().all()
        sleeps = (
            await session.execute(select(SleepEntry).join(Child).where(Child.user_id == real_id).order_by(SleepEntry.started_at))
        ).scalars().all()
        meals = (
            await session.execute(select(MealEntry).join(Child).where(Child.user_id == real_id).order_by(MealEntry.started_at))
        ).scalars().all()
        items = (
            await session.execute(
                select(MealItem).join(MealEntry).join(Child).where(Child.user_id == real_id).order_by(MealItem.id)
            )
        ).scalars().all()
        foods = (await session.execute(select(Food).where(Food.user_id == real_id).order_by(Food.name))).scalars().all()
        return (
            (user.email, user.password_hash, user.is_demo),
            [(c.id, c.name, c.birth_date, c.created_at) for c in kids],
            [(s.id, s.started_at, s.ended_at, s.quality, s.created_at) for s in sleeps],
            [(m.id, m.meal_type, m.started_at, m.ended_at, m.side, m.amount_ml, m.bottle_subtype, m.created_at) for m in meals],
            [(i.id, i.meal_entry_id, i.food_id, i.amount, i.unit) for i in items],
            [(f.id, f.name, f.normalized_name, f.created_at) for f in foods],
        )

    before = await snapshot()
    assert len(before[3]) == 3 and len(before[4]) == 2 and len(before[5]) == 2
    for _ in range(2):
        await reset_demo_in(session, now)
        await session.commit()
    assert await snapshot() == before
    total = (await session.execute(select(func.count()).select_from(MealEntry))).scalar_one()
    assert total == 3 + len(await demo_meals(session))
