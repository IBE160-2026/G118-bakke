"""Demo sleep and meal plan (AD-17). Pure: stdlib, ``sleep.domain`` and ``meals.domain`` only;
no DB, clock or settings.

``generate_demo_sleeps(now, tz)`` plans about four weeks of fictional sleep for a child of
about nine months: a night sleep (sometimes split by one night waking) and two or three
naps a day, in the local time zone ``tz``. The output depends only on the instant ``now``:
every local day draws from its own ``random.Random`` seeded with ``RNG_SEED`` and the day's
ordinal, so a calendar day looks the same whichever "now" includes it, except that the empty
day moves with "now", the night before the empty day is never split by a waking, and the
sleep running at the cutoff is cut short or left out.

Rules the seed must never break (the sleep service checks them again on write):
- every time is a whole minute at or before the cutoff (``now`` floored to the minute,
  minus one minute); a sleep still running at the cutoff ends there, or is dropped when it
  has lasted under ``MIN_RUNNING_MINUTES``; nothing is ever left open;
- no two sleeps overlap (``domain.overlaps()``, half-open intervals);
- the local day ``today - EMPTY_DAY_OFFSET`` has no sleep that starts on it (AR25); a night
  that starts the day before it is not split when its second part would start on it.

Anchors are local wall times between 05:45 and 21:30, far from the 02:00-03:00 DST
change, and night wakings are offsets in elapsed time, so DST never inverts an interval.

``generate_demo_meals(now, tz)`` plans the meals for the same days from the same sleep draws,
with its own per-day RNG (``MEAL_RNG_SEED``) so the sleeps do not depend on it: a morning
breastfeed, breakfast, an optional feed after nap 1, lunch on most days, a feed after nap 2,
dinner, a bedtime feed and, when a night is split by a waking, a night breastfeed inside that
waking. Every meal lies in an awake window, so no meal is inside a planned sleep. Foods come
from ``FOODS`` and are introduced on fixed day offsets (counted back from today, so the last
seven days always hold first-time foods); the same cutoff and empty day apply. Meal times
draw from the day's meal RNG and food choices from a separate food RNG, so a calendar day's
meal times are the same from any "now" (with the same exceptions as the sleeps), while its
foods follow the schedule, which moves with "now".

``generate_demo_diapers(now, tz)`` plans the diaper changes for the same days from the same
sleep draws, with its own per-day RNG (``DIAPER_RNG_SEED``): five changes a day (after the
morning feed, after nap 1, before nap 2, after nap 2 and before bed), one optional afternoon
change and, when a night is split by a waking, an optional night change at the waking. That
is 5-8 changes per local day, mostly wet, dirty and both with a colour and a consistency, a
few with a short comment. The same cutoff and empty day apply; when "now" is so early that
today has no planned change before the cutoff, one wet change is added at the cutoff, so today
always has a diaper.
"""

import random
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from app.modules.diapers.domain import DiaperColour, DiaperConsistency, DiaperKind
from app.modules.meals.domain import BottleSubtype, MealType, Side, Unit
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


@dataclass(frozen=True)
class _Night:
    """The night that starts on a day: UTC instants; ``waking`` is ``(woke, back)`` or None."""

    start: datetime
    end: datetime
    waking: tuple[datetime, datetime] | None


def _night(day: date, draws: _Day, tz: ZoneInfo, empty_day: date) -> _Night:
    """The night starting on ``day`` (bedtime to the next morning's wake-up), maybe split by a waking.

    The waking is kept only if at least 60 min of sleep follow it and the second part does not
    start on ``empty_day`` (a night that starts the day before the empty day may run into it,
    but nothing may start on it).
    """
    next_day = day + timedelta(days=1)
    start = _local(day, draws.bedtime, tz)
    end = _local(next_day, _draw_day(next_day).wake, tz)
    if draws.waking is not None:
        asleep, awake, _ = draws.waking
        woke = start + timedelta(minutes=asleep)
        back = woke + timedelta(minutes=awake)
        if end - back >= timedelta(minutes=60) and back.astimezone(tz).date() != empty_day:
            return _Night(start, end, (woke, back))
    return _Night(start, end, None)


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

        night = _night(day, draws, tz, empty_day)
        if night.waking is not None:
            assert draws.waking is not None
            woke, back = night.waking
            plan.append(DemoSleep(night.start, woke, draws.night_quality))
            plan.append(DemoSleep(back, night.end, draws.waking[2]))
        else:
            plan.append(DemoSleep(night.start, night.end, draws.night_quality))
    return plan


def _cutoff_and_today(now: datetime, tz: ZoneInfo) -> tuple[datetime, date]:
    """``now`` floored to the minute minus one minute (UTC), and today in ``tz``."""
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("now must be timezone-aware")
    now_utc = now.astimezone(UTC)
    return now_utc.replace(second=0, microsecond=0) - timedelta(minutes=1), now_utc.astimezone(tz).date()


def generate_demo_sleeps(now: datetime, tz: ZoneInfo) -> list[DemoSleep]:
    """About four weeks of fictional sleep up to ``now`` (aware), sorted by start, no overlaps."""
    cutoff, today = _cutoff_and_today(now, tz)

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


# ---------------------------------------------------------------------------------------------
# Meals (Story 3.4)

# Own RNG stream per day, so the meal draws never change the sleeps.
MEAL_RNG_SEED = RNG_SEED + 1

_Kind = Literal["grain", "fruit", "dairy", "veg", "carb", "protein"]
# Foods of these kinds are introduced at breakfast; the others at dinner.
_BREAKFAST_KINDS = ("grain", "fruit", "dairy")


@dataclass(frozen=True)
class DemoFood:
    name: str  # display spelling, also the name the meal is logged with
    kind: _Kind
    intro_offset: int  # first logged on today - intro_offset (never earlier)
    unit: Unit
    amounts: tuple[float, ...]  # the first one is the small first-time portion


# Fictional, ordinary Norwegian baby foods (design screen 10 plus Gulrot, Potet, Laks). No two
# names merge under normalize_name()/inflection_bases() (tested). The first four are there from
# the first day; Blåbær and Avokado are first logged inside the last seven days, so the catalog
# shows "Ny" for every "now" (AR25).
FOODS: tuple[DemoFood, ...] = (
    DemoFood("Havregrøt", "grain", DEMO_DAYS - 1, "ss", (3, 4, 5, 6)),
    DemoFood("Banan", "fruit", DEMO_DAYS - 1, "stk", (0.5,)),
    DemoFood("Gulrot", "veg", DEMO_DAYS - 1, "ss", (2, 3, 4)),
    DemoFood("Potet", "carb", DEMO_DAYS - 1, "ss", (2, 3, 4)),
    DemoFood("Pære", "fruit", 24, "ss", (2, 3)),
    DemoFood("Kylling", "protein", 20, "g", (15, 20, 25, 30)),
    DemoFood("Søtpotet", "carb", 17, "ss", (2, 3, 4)),
    DemoFood("Yoghurt", "dairy", 13, "dl", (0.5, 1)),
    DemoFood("Laks", "protein", 10, "g", (15, 20, 25)),
    DemoFood("Brokkoli", "veg", 8, "ss", (1, 2, 3)),
    DemoFood("Blåbær", "fruit", 2, "ss", (1, 2)),
    DemoFood("Avokado", "veg", 1, "ss", (1, 2, 3)),
)

_SIDES: tuple[Side | None, ...] = ("left", "right", "both", None)
_SIDE_WEIGHTS = (35, 35, 15, 15)
_SUBTYPES: tuple[BottleSubtype, ...] = ("formula", "expressed_breast_milk")
_SUBTYPE_WEIGHTS = (60, 40)


@dataclass(frozen=True)
class DemoItem:
    name: str
    amount: float | None
    unit: Unit | None


@dataclass(frozen=True)
class DemoMeal:
    meal_type: MealType
    started_at: datetime  # UTC
    ended_at: datetime | None = None  # UTC; breastfeeding only
    side: Side | None = None
    amount_ml: int | None = None
    bottle_subtype: BottleSubtype | None = None
    items: tuple[DemoItem, ...] = ()


def _meal_rng(day: date) -> random.Random:
    return random.Random(MEAL_RNG_SEED * 10_000_000 + day.toordinal())


def _food_rng(day: date) -> random.Random:
    """Food choices draw from their own stream, so the meal times of a calendar day do not depend
    on which foods the day offers (that depends on "today")."""
    return random.Random(MEAL_RNG_SEED * 10_000_000 + 5_000_000 + day.toordinal())


class _DayMeals:
    """Builds one local day's meals; times are minutes after local midnight."""

    def __init__(self, day: date, offset: int, tz: ZoneInfo) -> None:
        self.day, self.tz, self.rng, self.food_rng = day, tz, _meal_rng(day), _food_rng(day)
        self.known = [f for f in FOODS if f.intro_offset > offset]
        self.new = [f for f in FOODS if f.intro_offset == offset]
        self.meals: list[DemoMeal] = []

    def _side(self) -> Side | None:
        return self.rng.choices(_SIDES, weights=_SIDE_WEIGHTS)[0]

    def breastfeed_at(self, start: datetime, minutes: int) -> None:
        self.meals.append(DemoMeal("breastfeeding", start, start + timedelta(minutes=minutes), side=self._side()))

    def breastfeed(self, start: int, minutes: int) -> None:
        self.breastfeed_at(_local(self.day, start, self.tz), minutes)

    def bottle(self, start: int) -> None:
        ml = self.rng.randint(12, 21) * 10
        subtype = self.rng.choices(_SUBTYPES, weights=_SUBTYPE_WEIGHTS)[0]
        self.meals.append(DemoMeal("bottle", _local(self.day, start, self.tz), amount_ml=ml, bottle_subtype=subtype))

    def _item(self, food: DemoFood) -> DemoItem:
        if food in self.new:
            return DemoItem(food.name, food.amounts[0], food.unit)  # a small first taste
        if self.food_rng.random() < 0.2:
            return DemoItem(food.name, None, None)  # amount not noted
        return DemoItem(food.name, self.food_rng.choice(food.amounts), food.unit)

    def _pick(self, kinds: tuple[_Kind, ...]) -> DemoFood | None:
        options = [f for f in self.known if f.kind in kinds]
        return self.food_rng.choice(options) if options else None

    def solids(self, start: int, foods: list[DemoFood | None], intro: tuple[_Kind, ...] = ()) -> None:
        """A solids meal with ``foods`` plus today's new foods of the ``intro`` kinds."""
        chosen: list[DemoFood] = []
        for food in [*foods, *(f for f in self.new if f.kind in intro)]:
            if food is not None and food not in chosen:
                chosen.append(food)
        if chosen:
            items = tuple(self._item(f) for f in chosen)
            self.meals.append(DemoMeal("solids", _local(self.day, start, self.tz), items=items))


def _plan_day_meals(day: date, offset: int, draws: _Day, night: _Night | None, tz: ZoneInfo) -> list[DemoMeal]:
    """One day's meals in its awake windows (see ``_draw_day`` for the sleep times)."""
    m = _DayMeals(day, offset, tz)
    rng, food_rng = m.rng, m.food_rng
    wake = draws.wake
    nap1_start, nap1_len, _ = draws.naps[0]
    nap2_start, nap2_len, _ = draws.naps[1]
    nap1_end, nap2_end = nap1_start + nap1_len, nap2_start + nap2_len
    last_end = draws.naps[-1][0] + draws.naps[-1][1]

    # Morning feed right after waking (ends <= wake + 30); breakfast before nap 1 (>= wake + 135).
    m.breastfeed(wake + rng.randint(0, 10), rng.randint(10, 20))
    breakfast = [m._pick(("grain",)) if food_rng.random() < 0.8 else m._pick(("dairy",)) or m._pick(("grain",))]
    if food_rng.random() < 0.7:
        breakfast.append(m._pick(("fruit",)))
    m.solids(wake + rng.randint(45, 75), breakfast, intro=_BREAKFAST_KINDS)

    # After nap 1: sometimes a short feed (ends <= nap1_end + 30); lunch on most days, before nap 2.
    if rng.random() < 0.5:
        m.breastfeed(nap1_end + rng.randint(5, 15), rng.randint(8, 15))
    if rng.random() < 0.7:
        lunch = [m._pick(("veg", "carb"))]
        if food_rng.random() < 0.5:
            lunch.append(m._pick(("fruit", "dairy")))
        m.solids(nap1_end + rng.randint(45, 75), lunch)

    # After nap 2: a bottle or a short feed (ends <= nap2_end + 30, before any catnap).
    if rng.random() < 0.6:
        m.bottle(nap2_end + rng.randint(5, 15))
    else:
        m.breastfeed(nap2_end + rng.randint(5, 15), rng.randint(8, 15))

    # Dinner around 16:00-17:30, at least 45 min after the last nap and 45 min before bed.
    dinner_at = min(max(rng.randint(16 * 60, 17 * 60 + 30), last_end + 45), draws.bedtime - 45)
    dinner = [m._pick(("carb",)), m._pick(("veg",))]
    if food_rng.random() < 0.7:
        dinner.append(m._pick(("protein",)))
    m.solids(dinner_at, dinner, intro=("veg", "carb", "protein"))

    # Bedtime: a feed that ends just before bed, or a bottle 20-30 min before.
    if rng.random() < 0.25:
        m.bottle(draws.bedtime - rng.randint(20, 30))
    else:
        minutes = rng.randint(10, 20)
        m.breastfeed(draws.bedtime - rng.randint(0, 5) - minutes, minutes)

    # A night feed inside the night waking, when there is one (elapsed time: DST-safe).
    if night is not None and night.waking is not None:
        woke, back = night.waking
        gap = (back - woke) // timedelta(minutes=1)
        delay = rng.randint(2, 5)
        m.breastfeed_at(woke + timedelta(minutes=delay), rng.randint(8, min(25, gap - delay - 2)))
    return m.meals


def _meal_plan(today: date, tz: ZoneInfo) -> list[DemoMeal]:
    """Every planned meal for the local days ``today - DEMO_DAYS + 1`` … ``today``, before the cutoff."""
    empty_day = today - timedelta(days=EMPTY_DAY_OFFSET)
    plan: list[DemoMeal] = []
    for offset in range(DEMO_DAYS - 1, -1, -1):
        day = today - timedelta(days=offset)
        if day == empty_day:
            continue
        draws = _draw_day(day)
        plan.extend(_plan_day_meals(day, offset, draws, _night(day, draws, tz, empty_day), tz))
    return plan


def _meal_span(meal: DemoMeal) -> tuple[datetime, datetime]:
    """A meal's interval for overlap checks; an instant counts as one minute."""
    return meal.started_at, meal.ended_at or meal.started_at + timedelta(minutes=1)


def generate_demo_meals(now: datetime, tz: ZoneInfo) -> list[DemoMeal]:
    """About four weeks of fictional meals up to ``now`` (aware), sorted by start.

    Nothing starts or ends after the cutoff (a breastfeed still running then is left out),
    nothing starts on the empty day, and no meal overlaps a planned sleep or another meal.
    """
    cutoff, today = _cutoff_and_today(now, tz)
    empty_day = today - timedelta(days=EMPTY_DAY_OFFSET)
    sleeps = _plan(today, tz)

    kept: list[DemoMeal] = []
    for meal in sorted(_meal_plan(today, tz), key=lambda m: m.started_at):
        start, end = _meal_span(meal)
        if meal.started_at > cutoff or (meal.ended_at is not None and meal.ended_at > cutoff):
            continue
        # Defensive: the plan keeps all of these (tested), but a future plan bug must not turn
        # into a 422 in the meal service that aborts startup (AD-17).
        if meal.started_at.astimezone(tz).date() == empty_day or end <= start:
            continue
        if any(overlaps(start, end, s.started_at, s.ended_at) for s in sleeps):
            continue
        if kept and overlaps(start, end, *_meal_span(kept[-1])):
            continue
        kept.append(meal)
    return kept


# ---------------------------------------------------------------------------------------------
# Diapers (Story 7.2)

# Own RNG stream per day, so the diaper draws never change the sleeps or the meals.
DIAPER_RNG_SEED = RNG_SEED + 2

_DIAPER_KINDS: tuple[DiaperKind, ...] = ("wet", "dirty", "both")
_DIAPER_KIND_WEIGHTS = (70, 12, 18)
# A nine-month-old on solids: mostly brown, some yellow and green; never black (that would worry a reader).
_DIAPER_COLOURS: tuple[DiaperColour, ...] = ("brown", "yellow", "green", "other")
_DIAPER_COLOUR_WEIGHTS = (55, 25, 15, 5)
_DIAPER_CONSISTENCIES: tuple[DiaperConsistency, ...] = ("soft", "firm", "runny")
_DIAPER_CONSISTENCY_WEIGHTS = (60, 25, 15)
# Fictional, short and harmless.
DIAPER_COMMENTS: tuple[str, ...] = (
    "Litt rød i huden, smurt med krem",
    "Lekket litt ut i bodyen",
    "Byttet på farten",
    "Ny pakke bleier",
    "Sov videre etterpå",
)
_DIAPER_COMMENT_CHANCE = 0.06
# Five changes every day, one optional in the afternoon, one optional at a night waking.
_DIAPER_SLOTS = 7


@dataclass(frozen=True)
class DemoDiaper:
    changed_at: datetime  # UTC
    kind: DiaperKind
    colour: DiaperColour | None = None  # dirty and both only
    consistency: DiaperConsistency | None = None  # dirty and both only
    comment: str | None = None


def _diaper_rng(day: date) -> random.Random:
    return random.Random(DIAPER_RNG_SEED * 10_000_000 + day.toordinal())


def _draw_diaper(rng: random.Random) -> tuple[DiaperKind, DiaperColour | None, DiaperConsistency | None, str | None]:
    """One change's contents. Always the same number of draws, so later slots never shift."""
    kind = rng.choices(_DIAPER_KINDS, weights=_DIAPER_KIND_WEIGHTS)[0]
    colour = rng.choices(_DIAPER_COLOURS, weights=_DIAPER_COLOUR_WEIGHTS)[0]
    consistency = rng.choices(_DIAPER_CONSISTENCIES, weights=_DIAPER_CONSISTENCY_WEIGHTS)[0]
    comment = rng.choice(DIAPER_COMMENTS) if rng.random() < _DIAPER_COMMENT_CHANCE else None
    if kind == "wet":
        return kind, None, None, comment
    return kind, colour, consistency, comment


def _plan_day_diapers(day: date, draws: _Day, night: _Night | None, tz: ZoneInfo) -> list[DemoDiaper]:
    """One day's changes (see ``_draw_day`` for the sleep times and ``_plan_day_meals`` for the feeds)."""
    rng = _diaper_rng(day)
    wake, bedtime = draws.wake, draws.bedtime
    nap1_start, nap1_len, _ = draws.naps[0]
    nap2_start, nap2_len, _ = draws.naps[1]
    nap1_end, nap2_end = nap1_start + nap1_len, nap2_start + nap2_len
    last_end = draws.naps[-1][0] + draws.naps[-1][1]

    # Every value is drawn whether or not it is used, in a fixed order.
    morning = wake + rng.randint(31, 40)  # after the morning feed (ends <= wake + 30), before breakfast
    after_nap1 = nap1_end + rng.randint(1, 4)  # before the feed after nap 1 (>= nap1_end + 5)
    before_nap2 = nap2_start - rng.randint(5, 15)
    after_nap2 = nap2_end + rng.randint(1, 4)  # before the bottle or feed after nap 2
    before_bed = bedtime - rng.randint(31, 40)  # before the bedtime feed or bottle (>= bedtime - 30)
    after_catnap = last_end + rng.randint(1, 4)
    afternoon_roll, afternoon = rng.random(), (nap2_end + before_bed) // 2 + rng.randint(-10, 10)
    night_roll = rng.random()
    contents = [_draw_diaper(rng) for _ in range(_DIAPER_SLOTS)]

    times = [morning, after_nap1, before_nap2, after_nap2, before_bed]
    if len(draws.naps) > 2:
        times.append(after_catnap)
    elif afternoon_roll < 0.6:
        times.append(afternoon)
    instants = [_local(day, t, tz) for t in sorted(times)]
    # A night change right at the waking, before the night feed (elapsed time: DST-safe).
    if night is not None and night.waking is not None and night_roll < 0.7:
        instants.append(night.waking[0] + timedelta(minutes=1))
    return [DemoDiaper(at, *content) for at, content in zip(instants, contents, strict=False)]


def _diaper_plan(today: date, tz: ZoneInfo) -> list[DemoDiaper]:
    """Every planned change for the local days ``today - DEMO_DAYS + 1`` … ``today``, before the cutoff."""
    empty_day = today - timedelta(days=EMPTY_DAY_OFFSET)
    plan: list[DemoDiaper] = []
    for offset in range(DEMO_DAYS - 1, -1, -1):
        day = today - timedelta(days=offset)
        if day == empty_day:
            continue
        draws = _draw_day(day)
        plan.extend(_plan_day_diapers(day, draws, _night(day, draws, tz, empty_day), tz))
    return plan


def generate_demo_diapers(now: datetime, tz: ZoneInfo) -> list[DemoDiaper]:
    """About four weeks of fictional diaper changes up to ``now`` (aware), sorted by time.

    Nothing after the cutoff and nothing on the empty day. When the cutoff falls on today and no
    planned change of today lies before it (just after midnight, or before the morning wake-up),
    one wet change is added at the cutoff, so today is never without a diaper.
    """
    cutoff, today = _cutoff_and_today(now, tz)
    empty_day = today - timedelta(days=EMPTY_DAY_OFFSET)
    kept = sorted(
        (
            d
            for d in _diaper_plan(today, tz)
            if d.changed_at <= cutoff and d.changed_at.astimezone(tz).date() != empty_day
        ),
        key=lambda d: d.changed_at,
    )
    if cutoff.astimezone(tz).date() == today and not any(d.changed_at.astimezone(tz).date() == today for d in kept):
        kept.append(DemoDiaper(cutoff, "wet"))
    return kept
