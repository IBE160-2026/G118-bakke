"""Demo sleep plan (AD-17). Pure: stdlib and ``sleep.domain`` only; no DB, clock or settings.

``generate_demo_sleeps(now, tz)`` plans about four weeks of fictional sleep for a child of
about nine months: a night sleep (sometimes split by one night waking) and two or three
naps a day, in the local time zone ``tz``. The output depends only on the instant ``now``:
every local day draws from its own ``random.Random`` seeded with ``RNG_SEED`` and the day's
ordinal, so a calendar day looks the same whichever "now" includes it, except that the empty
day moves with "now" and the sleep running at the cutoff is cut short or left out.

Rules the seed must never break (the sleep service checks them again on write):
- every time is a whole minute at or before the cutoff (``now`` floored to the minute,
  minus one minute); a sleep still running at the cutoff ends there, or is dropped when it
  has lasted under ``MIN_RUNNING_MINUTES``; nothing is ever left open;
- no two sleeps overlap (``domain.overlaps()``, half-open intervals);
- the local day ``today - EMPTY_DAY_OFFSET`` has no sleep that starts on it (AR25).

Anchors are local wall times between 05:45 and 21:30, far from the 02:00-03:00 DST
change, and night wakings are offsets in elapsed time, so DST never inverts an interval.
"""

import random
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.modules.sleep.domain import Quality, overlaps

# Fixed seed: the demo looks the same at every reset for the same "now" (AD-17).
RNG_SEED = 20261213
# Local days with entries: today and the 27 days before it.
DEMO_DAYS = 28
# today - 3 is a day with no entries, inside the last seven days (AR25). Meals reuse it.
EMPTY_DAY_OFFSET = 3
# A sleep cut short by the cutoff is kept only if it has lasted this long.
MIN_RUNNING_MINUTES = 20

_QUALITIES = (Quality.calm, Quality.restless, Quality.not_rated)
_QUALITY_WEIGHTS = (55, 20, 25)


@dataclass(frozen=True)
class DemoSleep:
    started_at: datetime  # UTC
    ended_at: datetime  # UTC, always set: the seed never leaves a sleep open
    quality: Quality


@dataclass(frozen=True)
class _Day:
    """One local day's draws. Times are minutes after local midnight; durations are minutes."""

    wake: int  # morning wake-up, the end of the previous night
    naps: tuple[tuple[int, int, Quality], ...]  # (start, duration, quality)
    bedtime: int
    night_quality: Quality
    # Night waking: (minutes asleep before waking, minutes awake, quality of the second part).
    waking: tuple[int, int, Quality] | None


def _rng(day: date) -> random.Random:
    return random.Random(RNG_SEED * 10_000_000 + day.toordinal())


def _quality(rng: random.Random) -> Quality:
    return rng.choices(_QUALITIES, weights=_QUALITY_WEIGHTS)[0]


def _draw_day(day: date) -> _Day:
    """Everything about ``day``, drawn in a fixed order from the day's own RNG."""
    rng = _rng(day)
    wake = rng.randint(5 * 60 + 45, 7 * 60 + 15)

    nap1_start = wake + rng.randint(135, 180)
    nap1 = (nap1_start, rng.randint(40, 90), _quality(rng))
    nap2_start = nap1_start + nap1[1] + rng.randint(165, 210)
    nap2 = (nap2_start, rng.randint(50, 120), _quality(rng))
    naps = [nap1, nap2]
    last_end = nap2_start + nap2[1]

    # A short late-afternoon catnap on some days, when the second nap ended early.
    catnap = rng.random() < 0.3
    catnap_gap, catnap_len, catnap_quality = rng.randint(120, 150), rng.randint(20, 35), _quality(rng)
    if catnap and last_end <= 15 * 60 + 30:
        naps.append((last_end + catnap_gap, catnap_len, catnap_quality))
        last_end = last_end + catnap_gap + catnap_len

    bedtime = max(rng.randint(19 * 60, 20 * 60 + 30), last_end + 120)
    night_quality = _quality(rng)

    wakes = rng.random() < 0.3
    waking = (rng.randint(240, 420), rng.randint(15, 45), _quality(rng))
    return _Day(wake, tuple(naps), bedtime, night_quality, waking if wakes else None)


def _local(day: date, minutes: int, tz: ZoneInfo) -> datetime:
    """A local wall time on ``day`` (minutes after midnight, < 24 h) as a UTC instant."""
    return datetime.combine(day, time(minutes // 60, minutes % 60), tzinfo=tz).astimezone(UTC)


def _plan(today: date, tz: ZoneInfo) -> list[DemoSleep]:
    """The full plan for the local days ``today - DEMO_DAYS + 1`` … ``today``, before the cutoff."""
    empty_day = today - timedelta(days=EMPTY_DAY_OFFSET)
    first_day = today - timedelta(days=DEMO_DAYS - 1)
    plan: list[DemoSleep] = []
    for offset in range(DEMO_DAYS):
        day = first_day + timedelta(days=offset)
        if day == empty_day:
            continue  # no naps and no night starting today; last night still ends this morning
        draws = _draw_day(day)
        for start, length, quality in draws.naps:
            plan.append(DemoSleep(_local(day, start, tz), _local(day, start + length, tz), quality))

        next_day = day + timedelta(days=1)
        night_start = _local(day, draws.bedtime, tz)
        night_end = _local(next_day, _draw_day(next_day).wake, tz)
        if draws.waking is not None:
            asleep, awake, second_quality = draws.waking
            woke = night_start + timedelta(minutes=asleep)
            back = woke + timedelta(minutes=awake)
            if night_end - back >= timedelta(minutes=60):
                plan.append(DemoSleep(night_start, woke, draws.night_quality))
                plan.append(DemoSleep(back, night_end, second_quality))
                continue
        plan.append(DemoSleep(night_start, night_end, draws.night_quality))
    return plan


def generate_demo_sleeps(now: datetime, tz: ZoneInfo) -> list[DemoSleep]:
    """About four weeks of fictional sleep up to ``now`` (aware), sorted by start, no overlaps."""
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("now must be timezone-aware")
    now_utc = now.astimezone(UTC)
    cutoff = now_utc.replace(second=0, microsecond=0) - timedelta(minutes=1)
    today = now_utc.astimezone(tz).date()

    kept: list[DemoSleep] = []
    for sleep in sorted(_plan(today, tz), key=lambda s: (s.started_at, s.ended_at)):
        if sleep.ended_at > cutoff:
            if cutoff - sleep.started_at < timedelta(minutes=MIN_RUNNING_MINUTES):
                continue  # started too recently (or after the cutoff): leave it out
            sleep = DemoSleep(sleep.started_at, cutoff, sleep.quality)
        if sleep.ended_at <= sleep.started_at:
            continue
        # Defensive: the plan never overlaps (tested), but a future plan bug must not turn into a
        # 409 in the sleep service that aborts startup (AD-17).
        if any(overlaps(sleep.started_at, sleep.ended_at, k.started_at, k.ended_at) for k in kept):
            continue
        kept.append(sleep)
    return kept
