"""The demo diaper generator as a pure function (Story 7.2, AD-17, AR25, AR35). No DB."""

from collections import Counter
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.modules.diapers import domain as diapers_domain
from app.modules.diapers.schemas import DiaperCreate
from app.seed import generator
from app.seed.generator import (
    DEMO_DAYS,
    DIAPER_COMMENTS,
    EMPTY_DAY_OFFSET,
    DemoDiaper,
    generate_demo_diapers,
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


def local_day(value: datetime) -> date:
    return value.astimezone(OSLO).date()


def cutoff_of(now: datetime) -> datetime:
    return now.astimezone(UTC).replace(second=0, microsecond=0) - timedelta(minutes=1)


@pytest.fixture(params=NOWS, ids=lambda n: n.strftime("%Y-%m-%d_%H%M"))
def now(request) -> datetime:
    return request.param


@pytest.fixture
def diapers(now) -> list[DemoDiaper]:
    return generate_demo_diapers(now, OSLO)


def test_every_diaper_is_in_the_past_in_whole_utc_minutes(now, diapers):
    cutoff = cutoff_of(now)
    assert diapers
    for d in diapers:
        assert d.changed_at <= cutoff and d.changed_at.utcoffset() == timedelta(0)
        assert d.changed_at.second == d.changed_at.microsecond == 0


def test_output_is_sorted_and_identical_for_the_same_instant(now, diapers):
    assert diapers == sorted(diapers, key=lambda d: d.changed_at)
    assert generate_demo_diapers(now, OSLO) == diapers
    assert generate_demo_diapers(now.astimezone(UTC), OSLO) == diapers


def test_every_diaper_passes_the_create_contract(now, diapers):
    """The same rules the diaper service applies: schema, wet has no details, nothing in the future."""
    for d in diapers:
        data = DiaperCreate(
            changed_at=d.changed_at.isoformat(), kind=d.kind, colour=d.colour, consistency=d.consistency, comment=d.comment
        )
        assert data.comment == d.comment
        if d.kind == "wet":
            assert d.colour is None and d.consistency is None
        else:
            assert diapers_domain.allows_details(d.kind)


def test_the_empty_day_has_no_diapers_and_today_has_at_least_one(now, diapers):
    today = local_day(now)
    days = Counter(local_day(d.changed_at) for d in diapers)
    assert days[today - timedelta(days=EMPTY_DAY_OFFSET)] == 0
    assert days[today] >= 1
    assert min(days) == today - timedelta(days=DEMO_DAYS - 1) and max(days) == today


@pytest.mark.parametrize("day", DAYS)
def test_just_after_midnight_today_has_one_change_at_the_cutoff(day):
    """00:05: no planned change of today lies before the cutoff, so one wet change is added at it."""
    now = datetime(day.year, day.month, day.day, 0, 5, tzinfo=OSLO)
    today = [d for d in generate_demo_diapers(now, OSLO) if local_day(d.changed_at) == day]
    assert today == [DemoDiaper(cutoff_of(now), "wet")]


@pytest.mark.parametrize("day", DAYS)
def test_late_evening_today_is_complete(day):
    """23:55: today holds every planned change of the day (none is added at the cutoff)."""
    now = datetime(day.year, day.month, day.day, 23, 55, tzinfo=OSLO)
    today = [d for d in generate_demo_diapers(now, OSLO) if local_day(d.changed_at) == day]
    planned = [d for d in generator._diaper_plan(day, OSLO) if local_day(d.changed_at) == day and d.changed_at <= cutoff_of(now)]
    assert today == sorted(planned, key=lambda d: d.changed_at)
    assert 5 <= len(today) <= 8


def test_a_calendar_day_looks_the_same_from_any_later_now():
    """Per-day RNG: yesterday's daytime changes are the same seen at 00:05 today and at 23:55 yesterday."""
    day = date(2026, 12, 13)
    yesterday = day - timedelta(days=1)

    def daytime(diapers: list[DemoDiaper]) -> list[DemoDiaper]:
        return [d for d in diapers if local_day(d.changed_at) == yesterday and 5 <= d.changed_at.astimezone(OSLO).hour < 22]

    at_0005 = generate_demo_diapers(datetime(2026, 12, 13, 0, 5, tzinfo=OSLO), OSLO)
    late = generate_demo_diapers(datetime(2026, 12, 12, 23, 55, tzinfo=OSLO), OSLO)
    assert daytime(at_0005) == daytime(late) and daytime(late)


def test_naive_now_is_refused():
    with pytest.raises(ValueError):
        generate_demo_diapers(datetime(2026, 12, 13, 12, 0), OSLO)


@pytest.mark.parametrize("now", REALISM_NOWS, ids=lambda n: n.strftime("%Y-%m-%d"))
def test_realistic_mix_for_a_nine_month_old(now):
    diapers = generate_demo_diapers(now, OSLO)
    today = local_day(now)
    empty = today - timedelta(days=EMPTY_DAY_OFFSET)
    per_day = Counter(local_day(d.changed_at) for d in diapers)
    for offset in range(1, DEMO_DAYS):
        day = today - timedelta(days=offset)
        if day != empty:
            assert 5 <= per_day[day] <= 8, (day, per_day[day])
    kinds = Counter(d.kind for d in diapers)
    assert kinds["wet"] > kinds["dirty"] + kinds["both"] and kinds["dirty"] and kinds["both"]
    for d in diapers:
        if d.kind != "wet":
            assert d.colour in ("yellow", "brown", "green", "other") and d.consistency is not None
    assert {d.colour for d in diapers if d.colour} >= {"yellow", "brown", "green"}
    assert {d.consistency for d in diapers if d.consistency} == {"runny", "soft", "firm"}
    comments = [d.comment for d in diapers if d.comment]
    assert 1 <= len(comments) <= len(diapers) // 5 and set(comments) <= set(DIAPER_COMMENTS)
    # Day changes are not inside a planned daytime nap (a night change at a waking is fine).
    naps = [s for s in generator._plan(today, OSLO) if 5 <= s.started_at.astimezone(OSLO).hour < 19]
    for d in diapers:
        assert not any(s.started_at <= d.changed_at < s.ended_at for s in naps), d


def test_diapers_do_not_change_the_sleeps_or_meals():
    """Own RNG stream: the sleeps and meals are the same with or without the diaper plan."""
    now = datetime(2026, 12, 13, 12, 0, tzinfo=OSLO)
    sleeps, meals = generate_demo_sleeps(now, OSLO), generate_demo_meals(now, OSLO)
    generate_demo_diapers(now, OSLO)
    assert generate_demo_sleeps(now, OSLO) == sleeps and generate_demo_meals(now, OSLO) == meals


def test_exactly_one_past_day_in_the_window_is_empty_for_any_date():
    """Two years of noons (all DST changes): today - 3 has no diaper, every other window day has some."""
    start = date(2026, 1, 1)
    for i in range(730):
        day = start + timedelta(days=i)
        now = datetime(day.year, day.month, day.day, 12, 0, tzinfo=OSLO)
        days = Counter(local_day(d.changed_at) for d in generate_demo_diapers(now, OSLO))
        assert days[day] >= 1, now
        for offset in range(1, 7):
            d = day - timedelta(days=offset)
            if offset == EMPTY_DAY_OFFSET:
                assert days[d] == 0, now
            else:
                assert 5 <= days[d] <= 8, (now, d, days[d])


def test_the_safety_pass_drops_diapers_on_the_empty_day_and_after_the_cutoff(monkeypatch):
    now = datetime(2026, 12, 13, 12, 0, tzinfo=OSLO)
    valid = DemoDiaper(datetime(2026, 12, 12, 9, 0, tzinfo=UTC), "wet")
    plan = [
        valid,
        DemoDiaper(datetime(2026, 12, 10, 12, 0, tzinfo=OSLO).astimezone(UTC), "wet"),  # on the empty day (today - 3)
        DemoDiaper(cutoff_of(now) + timedelta(minutes=1), "dirty", "brown", "soft"),  # after the cutoff
    ]
    monkeypatch.setattr(generator, "_diaper_plan", lambda today, tz: plan)
    # Today has nothing left before the cutoff, so the fallback change is added.
    assert generate_demo_diapers(now, OSLO) == [valid, DemoDiaper(cutoff_of(now), "wet")]


def test_the_comments_fit_the_contract():
    for comment in DIAPER_COMMENTS:
        assert diapers_domain.clean_comment(comment) == comment and len(comment) <= 60
