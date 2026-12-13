"""Bokmål lexicon: reads a meal sentence into typed readings (AD-13).

Pure: imports only the standard library, `app.core.text` and this slice's
schema literals. The guard checks provider output against these readings, and
the MockProvider (Story 4.2) is meant to build drafts from the same readings.

A reading records the token span it came from, so the guard can tell which
quantity belongs to which food and which clock reading is an end time.
"""

import re
from dataclasses import dataclass, field

from app.core.text import normalize_name
from app.modules.ai_draft.schemas import BottleSubtype, MealType, Side, Unit

# --- Words -----------------------------------------------------------------

ONE_WORDS = frozenset({"en", "én", "ei", "et", "ett"})

SMALL_NUMBERS: dict[str, int] = {
    "null": 0, "en": 1, "én": 1, "ei": 1, "et": 1, "ett": 1, "to": 2, "tre": 3,
    "fire": 4, "fem": 5, "seks": 6, "sju": 7, "syv": 7, "åtte": 8, "ni": 9,
    "ti": 10, "elleve": 11, "tolv": 12, "tretten": 13, "fjorten": 14,
    "femten": 15, "seksten": 16, "sytten": 17, "atten": 18, "nitten": 19,
}  # fmt: skip
DIGIT_WORDS: dict[str, int] = {
    "en": 1, "ett": 1, "to": 2, "tre": 3, "fire": 4, "fem": 5, "seks": 6,
    "sju": 7, "syv": 7, "åtte": 8, "ni": 9,
}  # fmt: skip
TENS: dict[str, int] = {
    "tjue": 20, "tretti": 30, "tredve": 30, "førti": 40, "femti": 50,
    "seksti": 60, "sytti": 70, "åtti": 80, "nitti": 90,
}  # fmt: skip
FRACTIONS: dict[str, float] = {"½": 0.5, "¼": 0.25, "¾": 0.75}
HALF_WORDS = frozenset({"halv", "halvt"})
ONE_AND_A_HALF = frozenset({"halvannen", "halvannet"})

UNIT_WORDS: dict[str, Unit] = {
    "ml": "ml", "milliliter": "ml",
    "g": "g", "gr": "g", "gram": "g",
    "dl": "dl", "desiliter": "dl",
    "ss": "ss", "spiseskje": "ss", "spiseskjeer": "ss", "spiseskjer": "ss",
    "ts": "ts", "teskje": "ts", "teskjeer": "ts", "teskjer": "ts",
    "stk": "stk", "stykk": "stk", "stykker": "stk",
}  # fmt: skip

MINUTE_WORDS = frozenset({"min", "minutt", "minutter", "minuttene"})
HOUR_WORDS = frozenset({"time", "timer", "timen"})
QUARTER_HOUR_WORDS = frozenset({"kvarter", "kvarteret"})
HALF_HOUR_WORDS = frozenset({"halvtime", "halvtimen"})

CLOCK_PREFIXES = frozenset({"klokka", "klokken", "kl"})
END_MARKERS = frozenset({"ferdig", "til", "slutt", "sluttet", "slutta", "stoppet", "avsluttet"})
CLOCK_FILLERS = frozenset({"ved", "rundt", "cirka", "ca", "omtrent", "på"})

SIDE_WORDS: dict[str, Side] = {
    "venstre": "left", "høyre": "right", "begge": "both",
}  # fmt: skip
BOTTLE_SUBTYPE_WORDS: dict[str, BottleSubtype] = {
    "morsmelk": "expressed_breast_milk", "morsmelken": "expressed_breast_milk",
    "brystmelk": "expressed_breast_milk", "pumpemelk": "expressed_breast_milk",
    "morsmelkerstatning": "formula", "morsmelkerstatningen": "formula",
    "mme": "formula", "erstatning": "formula", "erstatningen": "formula",
}  # fmt: skip

BREASTFEEDING_WORDS = frozenset(
    {"amming", "ammingen", "amme", "ammet", "ammer", "ammes", "ammede", "bryst", "brystet", "brystene",
     "pupp", "puppe", "puppen"}
)
BOTTLE_WORDS = frozenset(
    {"flaske", "flasken", "flaska", "flasker", "tåteflaske", "tåteflasken", "flaskemat"}
)
SOLIDS_VERBS = frozenset({"spiste", "spise", "spiser", "spist", "åt", "smakte", "smake", "smakt", "smaker"})
# Mealtime nouns ("frokost", "middag") are left out: "flaske til frokost" is not solids.
SOLIDS_NOUNS = frozenset({"føde"})
# Common first foods. A sentence naming one (also in a compound such as "eplemos")
# is evidence of solids. Story 4.2's MockProvider can draw its fixed list from here.
FOOD_WORDS = frozenset(
    {"banan", "eple", "pære", "plomme", "fersken", "mango", "avokado", "melon", "jordbær",
     "blåbær", "bringebær", "appelsin", "kiwi", "grøt", "havregrøt", "risgrøt", "byggrøt",
     "mos", "eplemos", "potetmos", "potet", "søtpotet", "gulrot", "brokkoli", "blomkål",
     "erter", "mais", "squash", "kålrot", "pastinakk", "ris", "pasta", "brød", "brødskive",
     "knekkebrød", "yoghurt", "kesam", "ost", "egg", "omelett", "fisk", "laks", "torsk",
     "kylling", "kjøtt", "kjøttdeig", "leverpostei", "linser", "bønner", "smoothie", "suppe",
     "grateng", "fiskegrateng", "frukt", "grønnsaker", "puré", "barnemat", "skinke", "pølse"}
)  # fmt: skip

VAGUE_WORDS = frozenset(
    {"litt", "noe", "lite", "mye", "masse", "noen", "par", "bitte", "smak", "smakebit", "del", "smule", "skvett"}
)
# A number before one of these counts pieces, not a unit amount ("to biter banan"),
# so it is never read as an item amount.
MEASURE_NOUNS = frozenset(
    {"bit", "biter", "biten", "skive", "skiver", "glass", "kopp", "kopper", "porsjon", "porsjoner",
     "skje", "skjeer", "boks", "pose", "klype"}
)  # fmt: skip
NEGATION_WORDS = frozenset({"ikke", "aldri", "ingen", "nektet", "nekta", "uten"})
# Day parts settle a 12-hour reading ("klokka tre i natt" = 03:00).
AM_WORDS = frozenset({"morges", "morgenen", "formiddag", "formiddagen"})
PM_WORDS = frozenset({"ettermiddag", "ettermiddagen", "kveld", "kvelden", "kveldes"})
NIGHT_WORDS = frozenset({"natt", "natten", "nattes"})
DAY_PART_WORDS = AM_WORDS | PM_WORDS | NIGHT_WORDS

QUESTION_PHRASES: tuple[tuple[str, ...], ...] = (
    ("?",),
    ("er", "det", "normalt"),
    ("er", "dette", "normalt"),
    ("er", "det", "vanlig"),
    ("er", "det", "nok"),
    ("er", "det", "farlig"),
    ("bør",),
    ("burde",),
    ("skal", "jeg"),
    ("skal", "vi"),
    ("må", "jeg"),
    ("kan", "jeg"),
    ("hvor", "mye"),
    ("hvor", "mange"),
    ("hvor", "ofte"),
    ("hvor", "lenge"),
    ("hvorfor",),
    ("hva", "skal"),
    ("hva", "bør"),
    ("hva", "gjør"),
    ("anbefaler",),
    ("anbefalt",),
    ("anbefale",),
    ("råd",),
    ("bekymret",),
    ("dose",),
    ("dosering",),
)

# Tokens that separate one item from the next: a quantity never binds across them.
CLAUSE_BOUNDARIES = frozenset({"og", ",", ".", "!", ";", "?", "så", "pluss", "etterpå", "deretter"})

# Words that carry structure, not food: a food name may not contain any of them.
STRUCTURE_WORDS = (
    frozenset(SMALL_NUMBERS) | frozenset(TENS) | frozenset(FRACTIONS) | HALF_WORDS | ONE_AND_A_HALF
    | frozenset(UNIT_WORDS) | MINUTE_WORDS | HOUR_WORDS | QUARTER_HOUR_WORDS | HALF_HOUR_WORDS
    | CLOCK_PREFIXES | END_MARKERS | frozenset(SIDE_WORDS) | frozenset(BOTTLE_SUBTYPE_WORDS)
    | BREASTFEEDING_WORDS | BOTTLE_WORDS | SOLIDS_VERBS | VAGUE_WORDS | CLAUSE_BOUNDARIES
    | MEASURE_NOUNS | NEGATION_WORDS | DAY_PART_WORDS
    | frozenset({"hundre", "kvart", "over", "side", "sider", "siden", "?"})
    | frozenset(word for phrase in QUESTION_PHRASES for word in phrase)
)  # fmt: skip
# Words that are fine inside a food name ("grøt med melk") but are never a food alone.
FILLER_WORDS = frozenset(
    {"i", "på", "av", "med", "den", "det", "de", "fra", "ved", "som", "han", "hun", "barnet",
     "hadde", "har", "fikk", "ga", "gav", "gitt", "var", "ble", "også", "etter", "før", "ca",
     "cirka", "rundt", "omtrent", "nesten", "bare", "kun", "mat", "fast", "litt", "dag", "idag",
     "igjen", "nå", "frokost", "lunsj", "middag", "kveldsmat", "måltid"}
)  # fmt: skip

DEFINITE_SUFFIXES = ("ene", "en", "et", "a")
# Indefinite plurals ("bananer", "epler") are stripped too, so "2 bananer" matches "banan".
PLURAL_SUFFIXES = ("er", "r")

_RANGE = r"\d+(?:[.,]\d+)?[-–]\d+(?:[.,]\d+)?"
_TOKEN_RE = re.compile(
    rf"{_RANGE}|\d+/\d+|\d+(?:[.,:]\d+)?|[½¼¾]|[^\W\d_]+(?:-[^\W\d_]+)*|[?,;.!]"
)
_RANGE_RE = re.compile(rf"^{_RANGE}$")
_HHMM_RE = re.compile(r"^(\d{1,2})[:.](\d{2})$")


# --- Readings --------------------------------------------------------------


@dataclass(frozen=True)
class Quantity:
    value: float
    unit: Unit | None
    start: int
    end: int


@dataclass(frozen=True)
class Duration:
    minutes: int
    start: int
    end: int


@dataclass(frozen=True)
class ClockReading:
    """A clock time in minutes after midnight.

    `twelve_hour`: the hour was stated as 1–12, so a provider may give either half
    of the day. `ambiguous`: no day part settled which half; when False,
    `minutes` is the settled time.
    """

    minutes: int
    ambiguous: bool
    is_end: bool
    start: int
    end: int
    twelve_hour: bool = False

    def candidates(self) -> frozenset[int]:
        """The provider times that read this clock."""
        if self.ambiguous or self.twelve_hour:
            return frozenset({self.minutes, (self.minutes + 720) % 1440})
        return frozenset({self.minutes})


@dataclass(frozen=True)
class SentenceReading:
    tokens: tuple[str, ...]
    quantities: tuple[Quantity, ...] = ()
    durations: tuple[Duration, ...] = ()
    clocks: tuple[ClockReading, ...] = ()
    sides: frozenset[Side] = frozenset()
    bottle_subtypes: frozenset[BottleSubtype] = frozenset()
    meal_types: frozenset[MealType] = frozenset()
    vague_positions: tuple[int, ...] = ()
    negation_positions: tuple[int, ...] = ()
    is_question: bool = False
    consumed: frozenset[int] = field(default_factory=frozenset)


# --- Tokenizing and numbers ------------------------------------------------


def tokenize(text: str) -> tuple[str, ...]:
    """Normalize with `normalize_name()` and split into words, numbers and punctuation."""
    normalized = re.sub(r"\bkl\.", "kl ", normalize_name(text))
    return tuple(_TOKEN_RE.findall(normalized))


def _word_number(token: str) -> int | None:
    """One number word, including compounds such as "tjuefem" and "hundreogfemti"."""
    if token in SMALL_NUMBERS:
        return SMALL_NUMBERS[token]
    if token in TENS:
        return TENS[token]
    if "-" in token:
        parts = token.split("-")
        values = [_word_number(p) for p in parts]
        if len(parts) == 2 and values[0] in TENS.values() and parts[1] in DIGIT_WORDS:
            return values[0] + DIGIT_WORDS[parts[1]]
        return None
    if "hundre" in token:
        left, right = token.split("hundre", 1)
        lv = 1 if left in ("", "en", "ett", "et") else _word_number(left)
        right = right.removeprefix("og")
        rv = 0 if right == "" else _word_number(right)
        if lv is None or rv is None or lv > 9 or rv >= 100:
            return None
        return lv * 100 + rv
    for tens_word, tens_value in TENS.items():
        rest = token.removeprefix(tens_word)
        if rest != token and rest in DIGIT_WORDS:
            return tens_value + DIGIT_WORDS[rest]
    return None


def _digit_number(token: str) -> float | None:
    if re.fullmatch(r"\d+(?:[.,]\d+)?", token):
        return float(token.replace(",", "."))
    fraction = re.fullmatch(r"(\d+)/(\d+)", token)
    if fraction and int(fraction.group(2)) != 0:
        return int(fraction.group(1)) / int(fraction.group(2))
    return None


def parse_number(tokens: tuple[str, ...], i: int) -> tuple[float, int] | None:
    """A number starting at token `i`: returns (value, end index) or None."""
    n = len(tokens)
    tok = tokens[i]
    if tok in FRACTIONS:
        return FRACTIONS[tok], i + 1
    if tok in ONE_AND_A_HALF:
        return 1.5, i + 1
    if tok in ONE_WORDS and i + 1 < n and tokens[i + 1] in HALF_WORDS:
        return 0.5, i + 2
    if tok in ONE_WORDS and i + 1 < n and tokens[i + 1] == "kvart":
        return 0.25, i + 2
    if tok in HALF_WORDS:
        return 0.5, i + 1
    if tok == "kvart":  # "kvart over/på N" is read as a clock before numbers are tried
        return 0.25, i + 1

    value: float | None = _digit_number(tok)
    j = i + 1
    if value is not None:
        if j < n and tokens[j] in FRACTIONS:
            value += FRACTIONS[tokens[j]]
            j += 1
    else:
        word = 100 if tok == "hundre" else _word_number(tok)
        if word is None:
            return None
        value = float(word)
        if word in TENS.values() and j < n and tokens[j] in DIGIT_WORDS:
            value += DIGIT_WORDS[tokens[j]]
            j += 1
        elif tok != "hundre" and 1 <= word <= 9 and j < n and tokens[j] == "hundre":
            value *= 100
            j += 1
        if tok == "hundre" or (j > i + 1 and tokens[j - 1] == "hundre"):
            if j + 1 < n and tokens[j] == "og":
                rest = _word_number(tokens[j + 1])
                if rest is not None and rest < 100:
                    value += rest
                    j += 2
    # "en og en halv", "to og en halv"
    if j + 1 < n and tokens[j] == "og" and tokens[j + 1] in HALF_WORDS:
        return value + 0.5, j + 2
    if j + 2 < n and tokens[j] == "og" and tokens[j + 1] in ONE_WORDS and tokens[j + 2] in HALF_WORDS:
        return value + 0.5, j + 3
    return value, j


def _hour_number(tokens: tuple[str, ...], i: int, *, max_hour: int) -> int | None:
    """A whole hour written as digits or a single number word, 0..max_hour."""
    if i >= len(tokens):
        return None
    tok = tokens[i]
    if tok.isdecimal():
        value = int(tok)
    else:
        word = _word_number(tok)
        if word is None:
            return None
        value = word
    return value if 0 <= value <= max_hour else None


# --- Clock and duration ----------------------------------------------------

_MINUTE_OFFSETS: dict[str, int] = {"fem": 5, "5": 5, "ti": 10, "10": 10, "tjue": 20, "20": 20, "kvart": 15}


def _clock_body(tokens: tuple[str, ...], i: int, *, prefixed: bool) -> tuple[int, bool, int] | None:
    """A clock body at `i`: returns (minutes after midnight, ambiguous, end) or None."""
    n = len(tokens)
    if i >= n:
        return None
    tok = tokens[i]

    match = _HHMM_RE.match(tok)
    if match and (prefixed or ":" in tok):
        hour, minute = int(match.group(1)), int(match.group(2))
        if hour > 23 or minute > 59:
            return None
        explicit_24h = hour == 0 or hour > 12 or match.group(1).startswith("0")
        return hour * 60 + minute, not explicit_24h, i + 1

    # "halv tre" = 02:30
    if tok == "halv":
        hour = _hour_number(tokens, i + 1, max_hour=12)
        if hour is not None and hour >= 1 and not _followed_by_amount_word(tokens, i + 2):
            return ((hour - 1) % 12) * 60 + 30, True, i + 2
        return None

    # "kvart over tre", "ti på halv fire", "fem over tre"
    if tok in _MINUTE_OFFSETS and i + 2 < n and tokens[i + 1] in ("over", "på"):
        offset = _MINUTE_OFFSETS[tok] if tokens[i + 1] == "over" else -_MINUTE_OFFSETS[tok]
        j = i + 2
        half = tokens[j] == "halv" and tok != "kvart"
        if half:
            j += 1
        hour = _hour_number(tokens, j, max_hour=12)
        if hour is not None and hour >= 1:
            base = ((hour - 1) % 12) * 60 + 30 if half else (hour % 12) * 60
            return (base + offset) % 720, True, j + 1
        # Not an offset ("klokka ti på venstre side"): fall through to a plain hour.

    if prefixed:
        hour = _hour_number(tokens, i, max_hour=23)
        if hour is not None:
            explicit_24h = hour == 0 or hour > 12 or (tok.isdecimal() and len(tok) == 2 and tok.startswith("0"))
            return hour * 60, not explicit_24h, i + 1
    return None


def _followed_by_amount_word(tokens: tuple[str, ...], j: int) -> bool:
    return j < len(tokens) and (
        tokens[j] in UNIT_WORDS
        or tokens[j] in HOUR_WORDS
        or tokens[j] in MINUTE_WORDS
        or tokens[j] in MEASURE_NOUNS
        or tokens[j] in QUARTER_HOUR_WORDS
    )


def _is_end_marked(tokens: tuple[str, ...], start: int) -> bool:
    """True when the clock reading starting at `start` is introduced as an end time."""
    j = start - 1
    while j >= 0 and tokens[j] in CLOCK_FILLERS:
        j -= 1
    return j >= 0 and tokens[j] in END_MARKERS


# "fra 10", "ved 10", "til 10:20" read as clocks when no unit or duration word follows.
SOFT_CLOCK_PREFIXES = frozenset({"fra", "ved", "til"})


def _day_part(tokens: tuple[str, ...], start: int, end: int) -> frozenset[str] | None:
    """The day-part word set right before or after a clock reading, if any."""
    nearby = [tokens[k] for k in (start - 2, start - 1, end, end + 1) if 0 <= k < len(tokens)]
    for words in (AM_WORDS, PM_WORDS, NIGHT_WORDS):
        if any(t in words for t in nearby):
            return words
    return None


def _parse_clock(tokens: tuple[str, ...], i: int) -> ClockReading | None:
    tok = tokens[i]
    if tok in CLOCK_PREFIXES:
        body = _clock_body(tokens, i + 1, prefixed=True)
    elif tok in SOFT_CLOCK_PREFIXES:
        body = _clock_body(tokens, i + 1, prefixed=True)
        if body is not None and _followed_by_amount_word(tokens, body[2]):
            body = None
    else:
        body = _clock_body(tokens, i, prefixed=False)
    if body is None:
        return None
    minutes, ambiguous, end = body
    twelve_hour = ambiguous
    if ambiguous:
        part = _day_part(tokens, i, end)
        base = minutes % 720
        if part is AM_WORDS:
            minutes, ambiguous = base, False
        elif part is PM_WORDS:
            minutes, ambiguous = base + 720, False
        elif part is NIGHT_WORDS:
            minutes, ambiguous = (base if base < 360 else base + 720), False
    is_end = tok == "til" or _is_end_marked(tokens, i)
    return ClockReading(minutes, ambiguous, is_end, i, end, twelve_hour)


def _parse_duration(tokens: tuple[str, ...], i: int) -> Duration | None:
    n = len(tokens)
    tok = tokens[i]
    if tok in QUARTER_HOUR_WORDS:
        return Duration(15, i, i + 1)
    if tok in HALF_HOUR_WORDS:
        return Duration(30, i, i + 1)
    number = parse_number(tokens, i)
    if number is None:
        return None
    value, j = number
    if j >= n:
        return None
    unit = tokens[j]
    minutes: float | None = None
    if unit in MINUTE_WORDS:
        minutes = value
    elif unit in HOUR_WORDS:
        minutes = value * 60
    elif unit in QUARTER_HOUR_WORDS:
        minutes = value * 15
    elif unit in HALF_HOUR_WORDS and value == 1:
        minutes = 30
    if minutes is None or minutes <= 0 or minutes != int(minutes):
        return None
    return Duration(int(minutes), i, j + 1)


# --- Sentence --------------------------------------------------------------


def _phrase_at(tokens: tuple[str, ...], i: int, phrase: tuple[str, ...]) -> bool:
    return tokens[i : i + len(phrase)] == phrase


def read_sentence(sentence: str) -> SentenceReading:
    """Read a bokmål sentence into quantities, durations, clock readings and enum words."""
    tokens = tokenize(sentence)
    quantities: list[Quantity] = []
    durations: list[Duration] = []
    clocks: list[ClockReading] = []
    consumed: set[int] = set()

    vague: list[int] = [k for k, t in enumerate(tokens) if t in VAGUE_WORDS]
    i = 0
    while i < len(tokens):
        if _RANGE_RE.match(tokens[i]):
            # "100-120 ml" states no single amount: treat it as vague.
            vague.append(i)
            end = i + 2 if i + 1 < len(tokens) and tokens[i + 1] in UNIT_WORDS else i + 1
            consumed.update(range(i, end))
            i = end
            continue
        clock = _parse_clock(tokens, i)
        if clock is not None:
            clocks.append(clock)
            consumed.update(range(clock.start, clock.end))
            i = clock.end
            continue
        duration = _parse_duration(tokens, i)
        if duration is not None:
            # "for en time siden" says when, not how long: consume it, keep nothing.
            if not (duration.end < len(tokens) and tokens[duration.end] == "siden"):
                durations.append(duration)
            consumed.update(range(duration.start, duration.end))
            i = duration.end
            continue
        number = parse_number(tokens, i)
        if number is not None:
            value, j = number
            if j < len(tokens) and tokens[j] in MEASURE_NOUNS:
                consumed.update(range(i, j + 1))
                i = j + 1
                continue
            unit = UNIT_WORDS.get(tokens[j]) if j < len(tokens) else None
            end = j + 1 if unit else j
            quantities.append(Quantity(value, unit, i, end))
            consumed.update(range(i, end))
            i = end
            continue
        i += 1

    words = set(tokens)
    meal_types: set[MealType] = set()
    if words & BREASTFEEDING_WORDS:
        meal_types.add("breastfeeding")
    if words & BOTTLE_WORDS or words & set(BOTTLE_SUBTYPE_WORDS):
        meal_types.add("bottle")
    if words & SOLIDS_VERBS or words & SOLIDS_NOUNS or any(_is_food_word(t) for t in tokens):
        meal_types.add("solids")

    is_question = any(
        _phrase_at(tokens, i, phrase) for i in range(len(tokens)) for phrase in QUESTION_PHRASES
    )
    return SentenceReading(
        tokens=tokens,
        quantities=tuple(quantities),
        durations=tuple(durations),
        clocks=tuple(clocks),
        sides=frozenset(SIDE_WORDS[t] for t in tokens if t in SIDE_WORDS),
        bottle_subtypes=frozenset(BOTTLE_SUBTYPE_WORDS[t] for t in tokens if t in BOTTLE_SUBTYPE_WORDS),
        meal_types=frozenset(meal_types),
        vague_positions=tuple(sorted(vague)),
        negation_positions=tuple(k for k, t in enumerate(tokens) if t in NEGATION_WORDS),
        is_question=is_question,
        consumed=frozenset(consumed),
    )


def _is_food_word(token: str) -> bool:
    if token in DAY_PART_WORDS or token in FILLER_WORDS:
        return False
    forms = definite_forms(token)
    if forms & FOOD_WORDS:
        return True
    return any(form.endswith(food) for form in forms for food in FOOD_WORDS if len(food) >= 4)


def definite_forms(token: str) -> frozenset[str]:
    """A sentence token and its forms with a definite or plural suffix removed ("bananen" → "banan")."""
    forms = {token}
    for suffix in DEFINITE_SUFFIXES + PLURAL_SUFFIXES:
        if token.endswith(suffix) and len(token) - len(suffix) >= 2:
            forms.add(token[: -len(suffix)])
    # e-stems keep their -e: "eplet" → "eple", "eplene" → "eple".
    if token.endswith("et") and len(token) >= 4:
        forms.add(token[:-1])
    if token.endswith("ene") and len(token) >= 5:
        forms.add(token[:-2])
    return frozenset(forms)
