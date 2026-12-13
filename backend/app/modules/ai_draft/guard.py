"""The deterministic guard: keep only what the parent's sentence says (AD-13, FR-15).

Runs on every provider output, the mock included. Pure: imports only the
standard library, `app.core.text` and this slice's lexicon and schemas.

The guard never adds a value the provider did not give. It only removes values
the sentence does not support, and replaces two with their sentence form: a
matched 12-hour time becomes its resolved reading, and an item's unit becomes
the unit stated with its amount.
"""

from datetime import datetime, time

from app.core.text import normalize_name
from app.modules.ai_draft.lexicon import (
    BOTTLE_WORDS,
    CLAUSE_BOUNDARIES,
    FILLER_WORDS,
    ONE_WORDS,
    STRUCTURE_WORDS,
    Quantity,
    SentenceReading,
    definite_forms,
    read_sentence,
    tokenize,
)
from app.modules.ai_draft.schemas import DraftItem, GuardedDraft, MealDraft, MealType

_EPSILON = 1e-6
_ML_PER_UNIT = {None: 1, "ml": 1, "dl": 100}


def guard_draft(
    sentence: str,
    draft: MealDraft | None,
    *,
    meal_type_hint: MealType | None = None,
    client_local_time: datetime | time,
) -> GuardedDraft:
    """Check a provider's draft against the sentence and compute missing paths and status.

    `client_local_time` is the parent's local wall-clock time; only its hour and
    minute are used, to resolve 12-hour clock readings to the most recent past.
    """
    reading = read_sentence(sentence)
    draft = draft or MealDraft()
    now = client_local_time.time() if isinstance(client_local_time, datetime) else client_local_time
    now_minutes = now.hour * 60 + now.minute

    items, spans = _guard_items(reading, draft.items)
    meal_type = _resolve_meal_type(set(reading.meal_types), meal_type_hint, draft.meal_type)
    kept_time = _guard_time(reading, draft.time, now_minutes)

    result = MealDraft(meal_type=meal_type, time=kept_time)
    if meal_type == "breastfeeding":
        if draft.duration_minutes in {d.minutes for d in reading.durations}:
            result.duration_minutes = draft.duration_minutes
        if draft.side in reading.sides:
            result.side = draft.side
    elif meal_type == "bottle":
        if draft.amount_ml is not None and _is_stated_ml(reading, draft.amount_ml):
            result.amount_ml = draft.amount_ml
        if draft.bottle_subtype in reading.bottle_subtypes:
            result.bottle_subtype = draft.bottle_subtype
    elif meal_type == "solids":
        result.items = _guard_amounts(reading, items, spans)

    if _has_data(result, question=reading.is_question):
        return GuardedDraft(
            status="ok", draft=result, missing=_missing(result), question_ignored=reading.is_question
        )
    if reading.is_question:
        return GuardedDraft(status="declined")
    return GuardedDraft(status="empty", draft=result, missing=_missing(result))


def _has_data(draft: MealDraft, *, question: bool) -> bool:
    """At least one field other than `meal_type` and `time` survived.

    A question that only names a food, side or content ("Bør jeg gi mer
    morsmelkerstatning?") is still a question: with a question marker, only a
    stated amount or duration counts as a logged meal.
    """
    amounts = [draft.duration_minutes, draft.amount_ml, *(item.amount for item in draft.items)]
    if question:
        return any(value is not None for value in amounts)
    return any(value is not None for value in amounts + [draft.side, draft.bottle_subtype]) or bool(
        draft.items
    )


def _resolve_meal_type(
    evidence: set[str], hint: MealType | None, provided: MealType | None
) -> MealType | None:
    """One type evidenced by the sentence wins; otherwise the hint. The provider's alone never counts."""
    if len(evidence) == 1:
        return next(iter(evidence))  # type: ignore[return-value]
    if evidence:
        for candidate in (hint, provided):
            if candidate in evidence:
                return candidate
        return None
    return hint


def _guard_time(reading: SentenceReading, value: str | None, now_minutes: int) -> str | None:
    """Keep `time` only if it matches a start clock reading; resolve 12-hour readings to the past."""
    if value is None:
        return None
    hour, minute = (int(part) for part in value.split(":"))
    provided = hour * 60 + minute
    for clock in reading.clocks:
        if clock.is_end or provided not in clock.candidates():
            continue
        if clock.ambiguous:
            resolved = min(clock.candidates(), key=lambda c: (now_minutes - c) % 1440)
        else:
            resolved = clock.minutes
        return f"{resolved // 60:02d}:{resolved % 60:02d}"
    return None


def _is_stated_ml(reading: SentenceReading, amount_ml: int) -> bool:
    tokens = reading.tokens
    for q in reading.quantities:
        if q.unit is None:
            # "Ga en flaske", "2 flasker": an article or a bottle count is not millilitres.
            lone_article = q.end - q.start == 1 and tokens[q.start] in ONE_WORDS
            counts_bottles = q.end < len(tokens) and tokens[q.end] in BOTTLE_WORDS
            if lone_article or counts_bottles:
                continue
        factor = _ML_PER_UNIT.get(q.unit)
        if factor is not None and abs(q.value * factor - amount_ml) < _EPSILON:
            return True
    return False


def _food_span(reading: SentenceReading, name: str, taken: set[int]) -> tuple[int, int] | None:
    """The first free token span of the sentence that the food name matches, or None."""
    words = tokenize(name)
    if not words or any(w in STRUCTURE_WORDS for w in words) or all(w in FILLER_WORDS for w in words):
        return None
    tokens = reading.tokens
    size = len(words)
    for start in range(len(tokens) - size + 1):
        span = range(start, start + size)
        if taken.intersection(span) or reading.consumed.intersection(span):
            continue
        head_matches = all(tokens[start + k] == words[k] for k in range(size - 1))
        if head_matches and words[-1] in definite_forms(tokens[start + size - 1]):
            return start, start + size
    return None


def _guard_items(
    reading: SentenceReading, items: list[DraftItem]
) -> tuple[list[DraftItem], list[tuple[int, int]]]:
    """Keep the items whose name is a span of the sentence; one item per food."""
    kept: list[DraftItem] = []
    spans: list[tuple[int, int]] = []
    seen: set[str] = set()
    taken: set[int] = set()
    for item in items:
        key = normalize_name(item.name)
        if key in seen:
            continue
        span = _food_span(reading, item.name, taken)
        if span is None:
            continue
        seen.add(key)
        taken.update(range(*span))
        # The kept name is the provider's matched words only: symbols the tokenizer drops never reach the parent.
        kept.append(DraftItem(name=" ".join(tokenize(item.name)), amount=item.amount, unit=item.unit))
        spans.append(span)
    return kept, spans


def _crosses_boundary(tokens: tuple[str, ...], start: int, end: int, *, allow_comma: bool = False) -> bool:
    return any(t in CLAUSE_BOUNDARIES and not (allow_comma and t == ",") for t in tokens[start:end])


def _bound_food(tokens: tuple[str, ...], spans: list[tuple[int, int]], start: int, end: int) -> int | None:
    """Index of the food a quantity or vague word at [start, end) describes.

    The nearest food after it in the same clause, else the nearest food before it
    (which may sit before a comma: "havregrøt, 2 ss").
    """
    after = [(s, k) for k, (s, _) in enumerate(spans) if s >= end and not _crosses_boundary(tokens, end, s)]
    if after:
        return min(after)[1]
    before = [(e, k) for k, (_, e) in enumerate(spans) if e <= start and not _crosses_boundary(tokens, e, start, allow_comma=True)]
    if before:
        return max(before)[1]
    return None


def _guard_amounts(
    reading: SentenceReading, items: list[DraftItem], spans: list[tuple[int, int]]
) -> list[DraftItem]:
    """Drop negated foods; keep an item's amount only if a quantity stated for that food has that value."""
    tokens = reading.tokens
    bound: dict[int, list[Quantity]] = {}
    for q in reading.quantities:
        k = _bound_food(tokens, spans, q.start, q.end)
        if k is not None:
            bound.setdefault(k, []).append(q)
    vague = {_bound_food(tokens, spans, p, p + 1) for p in reading.vague_positions}
    negated = {_bound_food(tokens, spans, p, p + 1) for p in reading.negation_positions}

    guarded: list[DraftItem] = []
    for k, item in enumerate(items):
        if k in negated:  # "spiste ikke banan": the food was not eaten
            continue
        match = None
        if item.amount is not None and k not in vague:
            match = next((q for q in bound.get(k, []) if abs(q.value - item.amount) < _EPSILON), None)
        if match is None:
            guarded.append(DraftItem(name=item.name))
        else:
            guarded.append(DraftItem(name=item.name, amount=item.amount, unit=match.unit))
    return guarded


def _missing(draft: MealDraft) -> list[str]:
    """Every blank field path of the draft's meal type, flattened like the create 422 paths."""
    missing: list[str] = []
    if draft.meal_type is None:
        missing.append("meal_type")
    if draft.time is None:
        missing.append("time")
    if draft.meal_type == "breastfeeding":
        missing += [f for f in ("duration_minutes", "side") if getattr(draft, f) is None]
    elif draft.meal_type == "bottle":
        missing += [f for f in ("amount_ml", "bottle_subtype") if getattr(draft, f) is None]
    elif draft.meal_type == "solids":
        if not draft.items:
            missing.append("items")
        missing += [f"items[{k}].amount" for k, item in enumerate(draft.items) if item.amount is None]
    return missing
