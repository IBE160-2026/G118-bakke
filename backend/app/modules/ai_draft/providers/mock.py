"""The deterministic MockProvider (AD-14): Mock Mode with no key, no network and no cost.

It reads the sentence with the same lexicon as the guard and fills `MealDraft`
from the readings and the fixed `FOOD_WORDS` list. The guard still runs on its
output, like on any provider's. Pure: no I/O, no clock, no randomness.
"""

from app.modules.ai_draft.guard import bound_food
from app.modules.ai_draft.lexicon import (
    BOTTLE_WORDS,
    FILLER_WORDS,
    FOOD_WORDS,
    ONE_WORDS,
    STRUCTURE_WORDS,
    SentenceReading,
    definite_forms,
    read_sentence,
)
from app.modules.ai_draft.schemas import DraftItem, MealDraft, MealType, ProviderInput

_ML_PER_UNIT = {"ml": 1, "dl": 100}
_MAX_ITEMS = 20
_MAX_NAME = 80
# A food word counts inside a compound only when it is this long ("kyllingmiddag", "bananmos").
_MIN_COMPOUND_PART = 4
_LONG_FOODS = tuple(sorted(food for food in FOOD_WORDS if len(food) >= _MIN_COMPOUND_PART))


class MockProvider:
    async def draft(self, request: ProviderInput) -> MealDraft | None:
        return mock_draft(request.sentence, request.meal_type_hint)


def mock_draft(sentence: str, meal_type_hint: MealType | None = None) -> MealDraft:
    reading = read_sentence(sentence)
    meal_type = _meal_type(reading, meal_type_hint)
    start = next((c for c in reading.clocks if not c.is_end), None)
    draft = MealDraft(
        meal_type=meal_type,
        time=f"{start.minutes // 60:02d}:{start.minutes % 60:02d}" if start else None,
    )
    if meal_type == "breastfeeding":
        draft.duration_minutes = next((d.minutes for d in reading.durations if 0 < d.minutes <= 600), None)
        draft.side = _only(reading.sides)
    elif meal_type == "bottle":
        draft.amount_ml = _bottle_ml(reading)
        draft.bottle_subtype = _only(reading.bottle_subtypes)
    elif meal_type == "solids":
        draft.items = _items(reading)
    return draft


def _only[T](values: frozenset[T]) -> T | None:
    return next(iter(values)) if len(values) == 1 else None


def _meal_type(reading: SentenceReading, hint: MealType | None) -> MealType | None:
    """The guard's rule: the one type the sentence names, else the hint if it fits."""
    types = reading.meal_types
    if len(types) == 1:
        return next(iter(types))
    if types:
        return hint if hint in types else None
    return hint


def _bottle_ml(reading: SentenceReading) -> int | None:
    """The first amount stated in ml or dl, else the first unitless one; never an article or a bottle count."""
    tokens = reading.tokens
    candidates: list[tuple[int, int, int]] = []  # (rank, order, ml)
    for order, q in enumerate(reading.quantities):
        if q.unit is None:
            lone_article = q.end - q.start == 1 and tokens[q.start] in ONE_WORDS
            counts_bottles = q.end < len(tokens) and tokens[q.end] in BOTTLE_WORDS
            if lone_article or counts_bottles:
                continue
            ml, rank = q.value, 1
        elif q.unit in _ML_PER_UNIT:
            ml, rank = q.value * _ML_PER_UNIT[q.unit], 0
        else:
            continue
        ml = round(ml, 6)  # "1,1 dl" is 110.00000000000001 ml in floating point
        if ml == int(ml) and 0 < ml <= 2_000:
            candidates.append((rank, order, int(ml)))
    return min(candidates)[2] if candidates else None


def _food_name(token: str) -> str | None:
    """The food a sentence token names, in a form the guard matches against that token."""
    if token in STRUCTURE_WORDS or token in FILLER_WORDS:
        return None
    forms = sorted(definite_forms(token), key=lambda f: (len(f), f))
    for form in forms:
        if form in FOOD_WORDS:
            return form
    for form in forms:
        # A compound whose last part is a food ("bananmos") or whose first part is ("kyllingmiddag").
        if any(form.endswith(food) or (form.startswith(food) and len(form) > len(food) + 2) for food in _LONG_FOODS):
            return form
    return None


def _items(reading: SentenceReading) -> list[DraftItem]:
    """One item per food word, "X med Y" joined, each with the amount stated for it."""
    tokens = reading.tokens
    names: list[str] = []
    spans: list[tuple[int, int]] = []
    i = 0
    while i < len(tokens) and len(names) < _MAX_ITEMS:
        name = None if i in reading.consumed else _food_name(tokens[i])
        if name is None:
            i += 1
            continue
        end = i + 1
        if end + 1 < len(tokens) and tokens[end] == "med" and end + 1 not in reading.consumed:
            tail = _food_name(tokens[end + 1])
            joined = f"{tokens[i]} med {tail}" if tail is not None else None
            if joined is not None and len(joined) <= _MAX_NAME:
                name, end = joined, end + 2
        if name not in names and len(name) <= _MAX_NAME:
            names.append(name)
            spans.append((i, end))
        i = end

    amounts: dict[int, tuple[float, str | None]] = {}
    for q in reading.quantities:
        k = bound_food(tokens, spans, q.start, q.end)
        if k is not None and k not in amounts and 0 < q.value <= 10_000:
            amounts[k] = (q.value, q.unit)
    vague = {bound_food(tokens, spans, p, p + 1) for p in reading.vague_positions}

    items: list[DraftItem] = []
    for k, name in enumerate(names):
        if k in amounts and k not in vague:
            value, unit = amounts[k]
            items.append(DraftItem(name=name, amount=value, unit=unit))
        else:
            items.append(DraftItem(name=name))
    return items
