"""The demo sleep generator as a pure function (Story 2.6, AD-17, AR35). No DB."""

import ast
import itertools
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from app.modules.sleep.domain import Quality, overlaps
from app.seed import generator
from app.seed.generator import DEMO_DAYS, EMPTY_DAY_OFFSET, DemoSleep, generate_demo_sleeps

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


@pytest.fixture(params=NOWS, ids=lambda n: n.strftime("%Y-%m-%d_%H%M"))
def now(request) -> datetime:
    return request.param


@pytest.fixture
def sleeps(now) -> list[DemoSleep]:
    return generate_demo_sleeps(now, OSLO)


def test_no_two_sleeps_overlap(sleeps):
    for a, b in itertools.combinations(sleeps, 2):
        assert not overlaps(a.started_at, a.ended_at, b.started_at, b.ended_at), (a, b)


def test_every_sleep_is_completed_and_in_the_past(now, sleeps):
    cutoff = now - timedelta(minutes=1)
    for s in sleeps:
        assert s.ended_at is not None and s.started_at < s.ended_at
        assert s.started_at <= cutoff and s.ended_at <= cutoff
        assert s.started_at.utcoffset() == timedelta(0) and s.ended_at.utcoffset() == timedelta(0)
        assert s.started_at.second == s.started_at.microsecond == s.ended_at.second == s.ended_at.microsecond == 0


def test_output_is_sorted_and_identical_for_the_same_instant(now, sleeps):
    assert sleeps == sorted(sleeps, key=lambda s: s.started_at)
    assert generate_demo_sleeps(now, OSLO) == sleeps
    assert generate_demo_sleeps(now.astimezone(UTC), OSLO) == sleeps


def test_about_four_weeks_with_a_day_without_entries(now, sleeps):
    today = local_day(now)
    starts = Counter(local_day(s.started_at) for s in sleeps)
    assert min(starts) == today - timedelta(days=DEMO_DAYS - 1)
    assert max(starts) <= today
    empty = today - timedelta(days=EMPTY_DAY_OFFSET)
    assert starts[empty] == 0
    # Every other full day has naps and a night: at least three sleeps start on it.
    for offset in range(1, DEMO_DAYS):
        day = today - timedelta(days=offset)
        if day != empty:
            assert starts[day] >= 3, day


@pytest.mark.parametrize("now", REALISM_NOWS, ids=lambda n: n.strftime("%Y-%m-%d"))
def test_realistic_for_a_nine_month_old(now):
    sleeps = generate_demo_sleeps(now, OSLO)
    today = local_day(now)
    empty = today - timedelta(days=EMPTY_DAY_OFFSET)
    by_day: dict[date, list[DemoSleep]] = {}
    for s in sleeps:
        by_day.setdefault(local_day(s.started_at), []).append(s)
    for offset in range(2, DEMO_DAYS - 1):
        day = today - timedelta(days=offset)
        if day == empty:
            continue
        # Naps start and end on the day itself, in daytime; there are two or three of them.
        naps = [s for s in by_day[day] if 7 <= s.started_at.astimezone(OSLO).hour < 19]
        assert len(naps) in (2, 3), day
        assert all(timedelta(minutes=20) <= n.ended_at - n.started_at <= timedelta(hours=2) for n in naps)
    # Total sleep per full 24 h (07:00 to 07:00 local) stays plausible; offsets from 4 skip the
    # window that starts on the empty day (no night starts on it).
    for offset in range(4, DEMO_DAYS - 1):
        start = datetime.combine(today - timedelta(days=offset), datetime.min.time(), tzinfo=OSLO) + timedelta(hours=7)
        end = start + timedelta(days=1)
        total = sum(
            ((min(s.ended_at, end) - max(s.started_at, start)) for s in sleeps if s.started_at < end and s.ended_at > start),
            timedelta(),
        )
        assert timedelta(hours=11) <= total <= timedelta(hours=16), (start, total)
    # The pattern really varies: some nights are split by a waking, some days have a catnap,
    # and calm is the most common quality.
    wakings = [
        (a, b)
        for a, b in itertools.pairwise(sleeps)
        if a.started_at.astimezone(OSLO).hour >= 18
        and timedelta(minutes=15) <= b.started_at - a.ended_at <= timedelta(minutes=45)
    ]
    assert wakings
    assert any(
        len([s for s in by_day.get(today - timedelta(days=o), []) if 7 <= s.started_at.astimezone(OSLO).hour < 19]) == 3
        for o in range(1, DEMO_DAYS)
    )
    assert Counter(s.quality for s in sleeps).most_common(1)[0][0] == Quality.calm


def test_qualities_are_mixed_and_nights_cross_midnight(sleeps):
    assert {s.quality for s in sleeps} == set(Quality)
    crossing = [s for s in sleeps if local_day(s.started_at) != local_day(s.ended_at)]
    assert len(crossing) >= 3


def test_the_plan_itself_never_overlaps(now):
    plan = generator._plan(local_day(now), OSLO)
    assert all(s.started_at < s.ended_at for s in plan)
    for a, b in itertools.combinations(plan, 2):
        assert not overlaps(a.started_at, a.ended_at, b.started_at, b.ended_at), (a, b)


def test_the_cutoff_keeps_ends_or_drops_each_planned_sleep(now, sleeps):
    """Independent of the random draws: the output is exactly the plan with the cutoff applied."""
    cutoff = now.astimezone(UTC).replace(second=0, microsecond=0) - timedelta(minutes=1)
    expected = []
    for p in sorted(generator._plan(local_day(now), OSLO), key=lambda s: (s.started_at, s.ended_at)):
        if p.ended_at <= cutoff:
            expected.append(p)
        elif cutoff - p.started_at >= timedelta(minutes=generator.MIN_RUNNING_MINUTES):
            expected.append(DemoSleep(p.started_at, cutoff, p.quality))
    assert sleeps == expected


def test_a_sleep_running_at_the_cutoff_ends_there():
    # At 05:00 the night is always running (latest return after a waking is ~04:20, earliest wake 05:45).
    for day in DAYS:
        now = datetime(day.year, day.month, day.day, 5, 0, tzinfo=OSLO)
        last = generate_demo_sleeps(now, OSLO)[-1]
        assert last.ended_at == (now - timedelta(minutes=1)).astimezone(UTC)


def test_the_safety_pass_drops_overlapping_and_inverted_sleeps(monkeypatch):
    t = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    first = DemoSleep(t, t + timedelta(hours=1), Quality.calm)
    overlapping = DemoSleep(t + timedelta(minutes=30), t + timedelta(hours=2), Quality.restless)
    inverted = DemoSleep(t + timedelta(hours=3), t + timedelta(hours=3), Quality.calm)
    valid = DemoSleep(t + timedelta(hours=4), t + timedelta(hours=5), Quality.not_rated)
    monkeypatch.setattr(generator, "_plan", lambda today, tz: [valid, inverted, overlapping, first])
    assert generate_demo_sleeps(datetime(2026, 12, 13, 12, 0, tzinfo=UTC), OSLO) == [first, valid]


def test_a_sleep_that_started_under_twenty_minutes_ago_is_left_out():
    # Find this evening's bedtime, then reset just after it: the night sleep is not there yet.
    evening = generate_demo_sleeps(datetime(2026, 12, 13, 23, 55, tzinfo=OSLO), OSLO)[-1]
    assert local_day(evening.started_at) == date(2026, 12, 13)
    for minutes, present in [(5, False), (20, False), (21, True)]:
        now = evening.started_at + timedelta(minutes=minutes)
        last = generate_demo_sleeps(now, OSLO)[-1]
        assert (last.started_at == evening.started_at) is present, minutes


def test_a_calendar_day_looks_the_same_from_any_now():
    early = generate_demo_sleeps(datetime(2026, 12, 13, 12, 0, tzinfo=OSLO), OSLO)
    later = generate_demo_sleeps(datetime(2026, 12, 15, 12, 0, tzinfo=OSLO), OSLO)
    day = date(2026, 12, 1)
    assert [s for s in early if local_day(s.started_at) == day] == [s for s in later if local_day(s.started_at) == day]


def test_seconds_in_now_never_push_a_time_past_now_minus_one_minute():
    now = datetime(2026, 12, 13, 5, 0, 59, 999999, tzinfo=OSLO)
    assert generate_demo_sleeps(now, OSLO)[-1].ended_at == datetime(2026, 12, 13, 3, 59, tzinfo=UTC)


def test_naive_now_is_refused():
    with pytest.raises(ValueError):
        generate_demo_sleeps(datetime(2026, 12, 13, 12, 0), OSLO)


def test_generator_is_pure():
    tree = ast.parse(Path(generator.__file__).read_text(encoding="utf-8"))
    imported = {
        alias.name if isinstance(node, ast.Import) else node.module
        for node in ast.walk(tree)
        if isinstance(node, (ast.Import, ast.ImportFrom))
        for alias in node.names
    }
    assert imported <= {"random", "dataclasses", "datetime", "zoneinfo", "typing", "app.modules.sleep.domain",
                        "app.modules.meals.domain", "app.modules.diapers.domain"}, imported
    # No clock and no shared RNG: only random.Random(seed) is allowed.
    attrs = [node for node in ast.walk(tree) if isinstance(node, ast.Attribute)]
    assert not [a.attr for a in attrs if a.attr in {"now", "today", "utcnow", "time_ns", "monotonic"}]
    assert {a.attr for a in attrs if isinstance(a.value, ast.Name) and a.value.id == "random"} <= {"Random"}
