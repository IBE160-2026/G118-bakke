"""The demo meal generator as a pure function (Story 3.4, AD-17, AR25, AR35). No DB."""

import itertools
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from pydantic import TypeAdapter

from app.modules.meals import domain as meals_domain
from app.modules.meals.schemas import MealCreate
from app.modules.sleep.domain import overlaps
from app.seed import generator
from app.seed.generator import (
    DEMO_DAYS,
    EMPTY_DAY_OFFSET,
    FOODS,
    DemoMeal,
    generate_demo_meals,
    generate_demo_sleeps,
)

OSLO = ZoneInfo("Europe/Oslo")
# A normal day, spring forward (02:00 -> 03:00) and fall back (03:00 -> 02:00) in Oslo.
DAYS = [date(2026, 12, 13), date(2026, 3, 29), date(2026, 10, 25)]
TIMES = [(0, 5), (6, 0), (12, 0), (23, 55)]
NOWS = [datetime(d.year, d.month, d.day, h, m, tzinfo=OSLO) for d in DAYS for h, m in TIMES]
# A few days after each DST change, so both DST nights fall inside the full-day checks.
REALISM_NOWS = [datetime(2026, 12, 13, 12, 0, tzinfo=OSLO), datetime(2026, 4, 2, 12, 0, tzinfo=OSLO),
                datetime(2026, 10, 29, 12, 0, tzinfo=OSLO)]
MEAL_CREATE = TypeAdapter(MealCreate)


def local_day(value: datetime) -> date:
    return value.astimezone(OSLO).date()


def cutoff_of(now: datetime) -> datetime:
    return now.astimezone(UTC).replace(second=0, microsecond=0) - timedelta(minutes=1)


def span(meal: DemoMeal) -> tuple[datetime, datetime]:
    return meal.started_at, meal.ended_at or meal.started_at + timedelta(minutes=1)


def first_days(meals: list[DemoMeal]) -> dict[str, date]:
    first: dict[str, date] = {}
    for meal in meals:
        for item in meal.items:
            first.setdefault(item.name, local_day(meal.started_at))
    return first


@pytest.fixture(params=NOWS, ids=lambda n: n.strftime("%Y-%m-%d_%H%M"))
def now(request) -> datetime:
    return request.param


@pytest.fixture
def meals(now) -> list[DemoMeal]:
    return generate_demo_meals(now, OSLO)


def test_every_meal_is_in_the_past_in_whole_utc_minutes(now, meals):
    cutoff = cutoff_of(now)
    assert meals
    for m in meals:
        for t in (m.started_at, m.ended_at):
            if t is None:
                continue
            assert t <= cutoff and t.utcoffset() == timedelta(0)
            assert t.second == t.microsecond == 0


def test_output_is_sorted_and_identical_for_the_same_instant(now, meals):
    assert meals == sorted(meals, key=lambda m: m.started_at)
    assert generate_demo_meals(now, OSLO) == meals
    assert generate_demo_meals(now.astimezone(UTC), OSLO) == meals


def test_every_meal_passes_the_create_contract(meals):
    """The same rules the meal service applies: schema limits, 1-600 min, unit needs an amount."""
    for m in meals:
        body = {"meal_type": m.meal_type, "started_at": m.started_at.isoformat()}
        if m.meal_type == "breastfeeding":
            assert m.ended_at is not None and m.amount_ml is None and m.bottle_subtype is None and not m.items
            assert 1 <= meals_domain.duration_minutes(m.started_at, m.ended_at) <= meals_domain.DURATION_MAX
            body |= {"ended_at": m.ended_at.isoformat(), "side": m.side}
        elif m.meal_type == "bottle":
            assert m.ended_at is None and m.side is None and not m.items
            body |= {"amount_ml": m.amount_ml, "bottle_subtype": m.bottle_subtype}
        else:
            assert m.ended_at is None and m.side is None and m.amount_ml is None and m.bottle_subtype is None
            assert len({i.name for i in m.items}) == len(m.items)
            assert all((i.amount is None) == (i.unit is None) for i in m.items)
            body["items"] = [{"name": i.name, "amount": i.amount, "unit": i.unit} for i in m.items]
        MEAL_CREATE.validate_python(body)


def test_no_meal_starts_on_the_empty_day_and_none_is_inside_a_sleep(now, meals):
    today = local_day(now)
    empty = today - timedelta(days=EMPTY_DAY_OFFSET)
    assert all(local_day(m.started_at) != empty for m in meals)
    # Against the whole plan (also sleeps after the cutoff) and against what is written.
    sleeps = generator._plan(today, OSLO) + generate_demo_sleeps(now, OSLO)
    for m in meals:
        start, end = span(m)
        for s in sleeps:
            assert not overlaps(start, end, s.started_at, s.ended_at), (m, s)


def test_meals_never_overlap_each_other(meals):
    for a, b in itertools.combinations(meals, 2):
        assert not overlaps(*span(a), *span(b)), (a, b)


def test_the_plan_itself_keeps_every_rule(now):
    """The safety pass in ``generate_demo_meals`` never has to drop a planned meal."""
    cutoff = cutoff_of(now)
    planned = [
        m for m in generator._meal_plan(local_day(now), OSLO)
        if m.started_at <= cutoff and (m.ended_at is None or m.ended_at <= cutoff)
    ]
    assert generate_demo_meals(now, OSLO) == sorted(planned, key=lambda m: m.started_at)


def test_a_running_breastfeed_is_dropped_not_cut_short():
    # Find this morning's first feed, then generate one minute after it started.
    day_meals = generate_demo_meals(datetime(2026, 12, 13, 23, 55, tzinfo=OSLO), OSLO)
    feed = next(m for m in day_meals if local_day(m.started_at) == date(2026, 12, 13) and m.meal_type == "breastfeeding")
    now = feed.started_at + timedelta(minutes=2)  # cutoff = start + 1 min, the feed still runs
    out = generate_demo_meals(now, OSLO)
    assert all(m.started_at < feed.started_at for m in out)
    assert generate_demo_meals(feed.ended_at + timedelta(minutes=1), OSLO)[-1] == feed


@pytest.mark.parametrize("day", DAYS)
def test_just_after_midnight_today_is_empty_and_yesterday_complete(day):
    """00:05 (matrix "Early night"): nothing today yet; yesterday as complete as seen at 23:55."""
    yesterday = day - timedelta(days=1)
    at_0005 = generate_demo_meals(datetime(day.year, day.month, day.day, 0, 5, tzinfo=OSLO), OSLO)
    late = generate_demo_meals(datetime(yesterday.year, yesterday.month, yesterday.day, 23, 55, tzinfo=OSLO), OSLO)
    assert not [m for m in at_0005 if local_day(m.started_at) == day]

    def daytime(meals):
        return [m for m in meals if local_day(m.started_at) == yesterday and 5 <= m.started_at.astimezone(OSLO).hour < 22]

    # Same calendar day, same time draws; only the foods may differ (their schedule counts back from "today").
    assert [(m.meal_type, m.started_at, m.ended_at) for m in daytime(at_0005)] == [
        (m.meal_type, m.started_at, m.ended_at) for m in daytime(late)
    ]


@pytest.mark.parametrize("day", DAYS)
def test_late_evening_today_is_complete_through_the_bedtime_feed(day):
    """23:55 (matrix "Late evening"): today has its morning feed, 2-3 solids and the bedtime feed."""
    now = datetime(day.year, day.month, day.day, 23, 55, tzinfo=OSLO)
    today = [m for m in generate_demo_meals(now, OSLO) if local_day(m.started_at) == day]
    planned = [m for m in generator._meal_plan(day, OSLO) if local_day(m.started_at) == day]
    assert today == [m for m in planned if (m.ended_at or m.started_at) <= cutoff_of(now)]
    daytime = [m for m in today if m.started_at.astimezone(OSLO).hour < 22]
    assert daytime[0].meal_type == "breastfeeding" and daytime[-1].meal_type in ("breastfeeding", "bottle")
    assert len([m for m in daytime if m.meal_type == "solids"]) in (2, 3)
    bedtime = generator._draw_day(day).bedtime
    assert (daytime[-1].ended_at or daytime[-1].started_at) <= generator._local(day, bedtime, OSLO)


def test_naive_now_is_refused():
    with pytest.raises(ValueError):
        generate_demo_meals(datetime(2026, 12, 13, 12, 0), OSLO)


@pytest.mark.parametrize("now", REALISM_NOWS, ids=lambda n: n.strftime("%Y-%m-%d"))
def test_realistic_for_a_nine_month_old(now):
    meals = generate_demo_meals(now, OSLO)
    sleeps = generate_demo_sleeps(now, OSLO)
    today = local_day(now)
    empty = today - timedelta(days=EMPTY_DAY_OFFSET)
    by_day: dict[date, list[DemoMeal]] = {}
    for m in meals:
        by_day.setdefault(local_day(m.started_at), []).append(m)
    assert min(by_day) == today - timedelta(days=DEMO_DAYS - 1)
    assert {m.meal_type for m in meals} == {"breastfeeding", "bottle", "solids"}
    for offset in range(1, DEMO_DAYS):
        day = today - timedelta(days=offset)
        if day == empty:
            continue
        daytime = [m for m in by_day[day] if 5 <= m.started_at.astimezone(OSLO).hour < 22]
        solids = [m for m in daytime if m.meal_type == "solids"]
        milk = [m for m in daytime if m.meal_type != "solids"]
        assert len(solids) in (2, 3), day
        assert 3 <= len(milk) <= 4, day
        # Dinner is the last solids meal, in the afternoon or early evening.
        assert 13 <= solids[-1].started_at.astimezone(OSLO).hour < 20, day
    for m in meals:
        if m.meal_type == "bottle":
            assert 120 <= m.amount_ml <= 210
        if m.meal_type == "breastfeeding":
            assert timedelta(minutes=8) <= m.ended_at - m.started_at <= timedelta(minutes=25)
    # Night feeds happen, and each lies inside a logged night waking (between two sleeps).
    night = [m for m in meals if m.started_at.astimezone(OSLO).hour < 5 or m.started_at.astimezone(OSLO).hour >= 22]
    assert night
    for m in night:
        assert m.meal_type == "breastfeeding"
        before = max((s for s in sleeps if s.ended_at <= m.started_at), key=lambda s: s.ended_at)
        after = min((s for s in sleeps if s.started_at >= m.ended_at), key=lambda s: s.started_at, default=None)
        assert m.started_at - before.ended_at <= timedelta(minutes=5)
        assert after is None or after.started_at - m.ended_at <= timedelta(minutes=45)
    assert Counter(m.side for m in meals if m.meal_type == "breastfeeding").keys() >= {"left", "right", "both", None}
    assert {m.bottle_subtype for m in meals if m.meal_type == "bottle"} == {"formula", "expressed_breast_milk"}


def test_foods_are_introduced_gradually_with_first_times_in_the_last_week(now, meals):
    today = local_day(now)
    first = first_days(meals)
    for food in FOODS:
        intro = today - timedelta(days=food.intro_offset)
        if intro < today:  # today's foods may lie after the cutoff
            assert first[food.name] == intro, food.name
    window = [n for n, d in first.items() if d >= today - timedelta(days=6)]
    assert {"Blåbær", "Avokado"} == {f.name for f in FOODS if f.intro_offset < 7} <= set(window)
    assert len(set(first.values())) >= 8  # spread over many days, not all at once


def test_first_time_items_are_small_tastes_and_other_amounts_vary(meals):
    seen: set[str] = set()
    amounts: Counter = Counter()
    by_name = {f.name: f for f in FOODS}
    for m in meals:
        for item in m.items:
            food = by_name[item.name]
            if item.name not in seen:
                assert (item.amount, item.unit) == (food.amounts[0], food.unit)
                seen.add(item.name)
            elif item.amount is not None:
                assert item.unit == food.unit and item.amount in food.amounts
            amounts[item.amount is None] += 1
    assert amounts[True] and amounts[False]


def test_no_two_demo_foods_merge_into_one():
    names = [f.name for f in FOODS]
    plan = meals_domain.plan_foods(names, [])
    assert len(set(plan.keys)) == len(names)
    # In any order, and against each other as existing foods.
    for name in names:
        others = [meals_domain.plan_foods([n], []).keys[0] for n in names if n != name]
        key = meals_domain.plan_foods([name], []).keys[0]
        assert meals_domain.resolve_food_key(key, others) == key, name


def test_exactly_one_past_day_in_the_window_is_empty_for_any_date():
    """Two years of noons (all DST changes): today - 3 has no sleep or meal start, every other past window day has both."""
    start = date(2026, 1, 1)
    for i in range(730):
        day = start + timedelta(days=i)
        now = datetime(day.year, day.month, day.day, 12, 0, tzinfo=OSLO)
        meals = generate_demo_meals(now, OSLO)
        sleep_days = {local_day(s.started_at) for s in generate_demo_sleeps(now, OSLO)}
        meal_days = {local_day(m.started_at) for m in meals}
        # The safety pass drops nothing, and every food is first logged on its own day.
        cutoff = cutoff_of(now)
        planned = [m for m in generator._meal_plan(day, OSLO) if (m.ended_at or m.started_at) <= cutoff]
        assert meals == sorted(planned, key=lambda m: m.started_at), now
        first = first_days(meals)
        assert all(first[f.name] == day - timedelta(days=f.intro_offset) for f in FOODS), now
        for offset in range(1, 7):
            d = day - timedelta(days=offset)
            if offset == EMPTY_DAY_OFFSET:
                assert d not in sleep_days and d not in meal_days, now
            else:
                assert d in sleep_days and d in meal_days, (now, d)


def test_the_safety_pass_drops_meals_that_break_a_rule(monkeypatch):
    now = datetime(2026, 12, 13, 12, 0, tzinfo=OSLO)
    nap = next(s for s in generator._plan(date(2026, 12, 13), OSLO) if local_day(s.started_at) == date(2026, 12, 12))
    t = datetime(2026, 12, 12, 4, 0, tzinfo=UTC)  # 05:00 local, before any wake-up

    def bottle(at: datetime) -> DemoMeal:
        return DemoMeal("bottle", at, amount_ml=150, bottle_subtype="formula")

    def feed(at: datetime, minutes: int) -> DemoMeal:
        return DemoMeal("breastfeeding", at, at + timedelta(minutes=minutes), side="left")

    empty_day = datetime(2026, 12, 10, 12, 0, tzinfo=OSLO)  # today - 3
    valid = feed(datetime(2026, 12, 12, 13, 0, tzinfo=OSLO) - timedelta(days=5), 10)
    plan = [
        valid,
        bottle(empty_day),  # on the empty day
        feed(valid.started_at + timedelta(minutes=5), 10),  # overlaps the previous meal
        feed(t, 0),  # ends at its start
        bottle(nap.started_at + timedelta(minutes=1)),  # inside a sleep
        bottle(cutoff_of(now) + timedelta(minutes=1)),  # after the cutoff
        feed(cutoff_of(now) - timedelta(minutes=5), 10),  # still running at the cutoff
    ]
    monkeypatch.setattr(generator, "_meal_plan", lambda today, tz: plan)
    assert generate_demo_meals(now, OSLO) == [valid]


def test_the_food_table_keeps_its_own_rules():
    for f in FOODS:
        assert f.amounts[0] == min(f.amounts), f.name  # the first taste is the smallest portion
        assert 1 <= f.intro_offset <= DEMO_DAYS - 1 and f.intro_offset != EMPTY_DAY_OFFSET, f.name
        assert f.unit in meals_domain.UNITS and all(0 < a <= meals_domain.AMOUNT_MAX for a in f.amounts)
