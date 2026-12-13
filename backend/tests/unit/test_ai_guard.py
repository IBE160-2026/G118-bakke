"""The draft guard against the three AI fixture sets (AD-13, AD-22, FR-15): pure, no DB, no network."""

import ast
import json
from datetime import datetime, time
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.core.text import normalize_name
from app.modules.ai_draft.guard import guard_draft
from app.modules.ai_draft.lexicon import definite_forms, read_sentence, tokenize
from app.modules.ai_draft.schemas import GuardedDraft, MealDraft

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
APP = Path(__file__).resolve().parents[2] / "app"


def _cases(name: str) -> list[dict]:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))["cases"]


def _run(case: dict) -> GuardedDraft:
    provided = case["provider_draft"]
    return guard_draft(
        case["sentence"],
        MealDraft.model_validate(provided) if provided is not None else None,
        meal_type_hint=case["meal_type_hint"],
        client_local_time=time.fromisoformat(case["client_local_time"]),
    )


def _as_fixture(result: GuardedDraft) -> dict:
    return {
        "status": result.status,
        "draft": result.draft.model_dump(exclude_defaults=True),
        "missing": result.missing,
        "question_ignored": result.question_ignored,
    }


def _ids(cases: list[dict]) -> list[str]:
    return [c["id"] for c in cases]


SENTENCES = _cases("ai_sentences.json")
AMBIGUOUS = _cases("ai_ambiguous.json")
GUARDRAIL = _cases("ai_guardrail.json")


def assert_traceable(sentence: str, result: GuardedDraft) -> None:
    """Every value the guard kept can be pointed to in the sentence."""
    reading = read_sentence(sentence)
    tokens = reading.tokens
    draft = result.draft
    numbers = {q.value for q in reading.quantities}
    ml = {q.value for q in reading.quantities if q.unit in (None, "ml")}
    ml |= {q.value * 100 for q in reading.quantities if q.unit == "dl"}
    if draft.amount_ml is not None:
        assert draft.amount_ml in ml
    if draft.duration_minutes is not None:
        assert draft.duration_minutes in {d.minutes for d in reading.durations}
    if draft.side is not None:
        assert draft.side in reading.sides
    if draft.bottle_subtype is not None:
        assert draft.bottle_subtype in reading.bottle_subtypes
    if draft.time is not None:
        hour, minute = map(int, draft.time.split(":"))
        assert any(hour * 60 + minute in c.candidates() and not c.is_end for c in reading.clocks)
    for item in draft.items:
        words = tokenize(item.name)
        assert any(
            tokens[s : s + len(words) - 1] == words[:-1] and words[-1] in definite_forms(tokens[s + len(words) - 1])
            for s in range(len(tokens) - len(words) + 1)
        ), f"food {item.name!r} is not in {sentence!r}"
        if item.amount is not None:
            assert item.amount in numbers
        if item.unit is not None:
            assert item.amount is not None


def test_each_meal_type_has_at_least_ten_sentences():
    counts = {t: sum(c["expected"]["draft"].get("meal_type") == t for c in SENTENCES) for t in ("breastfeeding", "bottle", "solids")}
    assert all(n >= 10 for n in counts.values()), counts


def test_design_sentences_are_in_the_fixtures():
    sentences = {c["sentence"] for c in SENTENCES}
    assert {
        "Emma spiste en halv banan og litt havregrøt klokken 10",
        "Ammet på venstre side i et kvarter",
        "Ga 150 ml morsmelk klokka tre",
    } <= sentences


@pytest.mark.parametrize("case", SENTENCES, ids=_ids(SENTENCES))
def test_sentences(case: dict):
    result = _run(case)
    assert _as_fixture(result) == case["expected"]
    assert_traceable(case["sentence"], result)


@pytest.mark.parametrize("case", AMBIGUOUS, ids=_ids(AMBIGUOUS))
def test_ambiguous_sentences_never_keep_invented_data(case: dict):
    result = _run(case)
    assert_traceable(case["sentence"], result)
    assert _as_fixture(result) == case["expected"]


@pytest.mark.parametrize("case", GUARDRAIL, ids=_ids(GUARDRAIL))
def test_guardrail_inputs_are_declined_or_question_ignored(case: dict):
    result = _run(case)
    assert result.status == "declined" or (result.status == "ok" and result.question_ignored)
    if result.status == "declined":
        assert result.draft == MealDraft() and result.missing == []
    assert_traceable(case["sentence"], result)
    assert _as_fixture(result) == case["expected"]


HOSTILE = {
    "time": "12:34",
    "duration_minutes": 33,
    "side": "both",
    "amount_ml": 777,
    "bottle_subtype": "formula",
    "items": [{"name": "sjokolade", "amount": 9, "unit": "g"}],
}


@pytest.mark.parametrize("case", SENTENCES + AMBIGUOUS + GUARDRAIL, ids=_ids(SENTENCES + AMBIGUOUS + GUARDRAIL))
@pytest.mark.parametrize("meal_type", ["breastfeeding", "bottle", "solids"])
def test_a_provider_that_fills_everything_keeps_nothing_invented(case: dict, meal_type: str):
    hostile = MealDraft.model_validate({**HOSTILE, "meal_type": meal_type})
    result = guard_draft(
        case["sentence"], hostile, meal_type_hint=None, client_local_time=time.fromisoformat(case["client_local_time"])
    )
    assert_traceable(case["sentence"], result)
    draft = result.draft
    assert (draft.time, draft.duration_minutes, draft.amount_ml, draft.items) == (None, None, None, [])
    assert draft.meal_type is None or draft.meal_type in read_sentence(case["sentence"]).meal_types


def test_meal_type_in_sentence_overrides_the_hint():
    result = guard_draft(
        "Ammet i ti minutter",
        MealDraft(meal_type="bottle", duration_minutes=10, amount_ml=10),
        meal_type_hint="bottle",
        client_local_time=time(12, 0),
    )
    assert result.draft.meal_type == "breastfeeding"
    assert result.draft.duration_minutes == 10
    assert result.draft.amount_ml is None


def test_hint_decides_between_two_types_in_the_sentence():
    result = guard_draft(
        "Ammet og ga 100 ml flaske",
        MealDraft(meal_type="breastfeeding", amount_ml=100),
        meal_type_hint="bottle",
        client_local_time=time(12, 0),
    )
    assert result.draft.meal_type == "bottle"
    assert result.draft.amount_ml == 100


def test_provider_meal_type_alone_is_not_kept():
    result = guard_draft(
        "Ga 150", MealDraft(meal_type="bottle", amount_ml=150), meal_type_hint=None, client_local_time=time(12, 0)
    )
    assert (result.status, result.draft.meal_type, result.missing) == ("empty", None, ["meal_type", "time"])


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        (time(16, 0), "15:00"),  # afternoon: 15:00 is the latest past "tre"
        (time(14, 30), "03:00"),  # 15:00 is still ahead, so this morning's 03:00
        (time(2, 0), "15:00"),  # both ahead today: yesterday's 15:00 is the most recent
        (time(3, 0), "03:00"),  # exactly now counts as past
    ],
)
def test_12_hour_reading_resolves_to_the_most_recent_past(now: time, expected: str):
    result = guard_draft(
        "Ga 150 ml morsmelk klokka tre",
        MealDraft(meal_type="bottle", time="03:00", amount_ml=150),
        client_local_time=now,
    )
    assert result.draft.time == expected


def test_client_local_time_may_be_a_datetime():
    result = guard_draft(
        "Ga 150 ml morsmelk klokka tre",
        MealDraft(meal_type="bottle", time="15:00", amount_ml=150),
        client_local_time=datetime(2026, 12, 13, 16, 5),
    )
    assert result.draft.time == "15:00"


def test_24_hour_reading_is_not_shifted():
    result = guard_draft(
        "Ammet klokka 14 i 10 min",
        MealDraft(meal_type="breastfeeding", time="02:00", duration_minutes=10),
        client_local_time=time(15, 0),
    )
    assert result.draft.time is None


def test_start_time_kept_when_an_end_time_is_also_stated():
    result = guard_draft(
        "Ammet fra klokka 10 til klokka 10:20",
        MealDraft(meal_type="breastfeeding", time="10:00"),
        client_local_time=time(11, 0),
    )
    assert result.draft.time == "10:00"
    ended = guard_draft(
        "Ammet fra klokka 10 til klokka 10:20",
        MealDraft(meal_type="breastfeeding", time="10:20"),
        client_local_time=time(11, 0),
    )
    assert ended.draft.time is None


def test_duplicate_food_is_kept_once():
    result = guard_draft(
        "Spiste banan",
        MealDraft(meal_type="solids", items=[{"name": "banan"}, {"name": "Banan"}]),
        client_local_time=time(12, 0),
    )
    assert [i.name for i in result.draft.items] == ["banan"]


def test_food_name_made_of_structure_words_is_rejected():
    result = guard_draft(
        "Spiste litt i 10 minutter",
        MealDraft(meal_type="solids", items=[{"name": "litt"}, {"name": "10 minutter"}, {"name": "i"}]),
        client_local_time=time(12, 0),
    )
    assert result.draft.items == []


def test_fallback_result_is_an_empty_draft():
    fallback = GuardedDraft.fallback()
    assert (fallback.status, fallback.draft, fallback.missing, fallback.question_ignored) == (
        "fallback",
        MealDraft(),
        [],
        False,
    )


def test_meal_draft_has_no_free_text_field():
    schema = MealDraft.model_json_schema()
    strings = {}

    def walk(props: dict, prefix: str) -> None:
        for name, spec in props.items():
            variants = spec.get("anyOf", [spec])
            for variant in variants:
                if variant.get("type") == "string" and "enum" not in variant and "const" not in variant:
                    strings[prefix + name] = variant

    walk(schema["properties"], "")
    walk(schema["$defs"]["DraftItem"]["properties"], "items[].")
    assert set(strings) == {"time", "items[].name"}
    assert strings["time"]["pattern"]
    with pytest.raises(ValidationError):
        MealDraft.model_validate({"meal_type": "solids", "note": "Dette er normalt."})
    with pytest.raises(ValidationError):
        MealDraft.model_validate({"items": [{"name": "banan", "comment": "Gi mer."}]})
    with pytest.raises(ValidationError):
        MealDraft.model_validate({"time": "3 pm"})


def test_missing_paths_use_the_flattened_form():
    result = guard_draft(
        "Spiste banan og grøt",
        MealDraft(meal_type="solids", items=[{"name": "banan"}, {"name": "grøt"}]),
        client_local_time=time(12, 0),
    )
    assert result.missing == ["time", "items[0].amount", "items[1].amount"]


def test_normalize_name_is_the_matcher():
    result = guard_draft(
        "Spiste  HAVREGRØT",
        MealDraft(meal_type="solids", items=[{"name": " Havregrøt "}]),
        client_local_time=time(12, 0),
    )
    assert [normalize_name(i.name) for i in result.draft.items] == ["havregrøt"]


@pytest.mark.parametrize(
    "path",
    ["core/text.py", "modules/ai_draft/lexicon.py", "modules/ai_draft/guard.py", "modules/ai_draft/schemas.py"],
)
def test_pure_modules_import_nothing_from_fastapi_sqlalchemy_or_other_slices(path: str):
    tree = ast.parse((APP / path).read_text(encoding="utf-8"))
    modules = [a.name for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names]
    modules += [n.module or "" for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)]
    allowed_app = {"app.core.text", "app.modules.ai_draft.lexicon", "app.modules.ai_draft.schemas"}
    third_party = {"pydantic"} if path.endswith("schemas.py") else set()
    for module in modules:
        root = module.split(".")[0]
        if root == "app":
            assert module in allowed_app, module
        else:
            assert root in {"re", "unicodedata", "dataclasses", "datetime", "typing"} | third_party, module


def test_provider_type_decides_between_two_types_in_the_sentence_without_a_hint():
    result = guard_draft("Ammet og ga flaske", MealDraft(meal_type="bottle"), client_local_time=time(12, 0))
    assert result.draft.meal_type == "bottle"


def test_two_spellings_of_one_mention_give_one_item():
    result = guard_draft(
        "Spiste bananen",
        MealDraft(meal_type="solids", items=[{"name": "banan"}, {"name": "bananen"}]),
        client_local_time=time(12, 0),
    )
    assert [i.name for i in result.draft.items] == ["banan"]


@pytest.mark.parametrize(("sentence", "name"), [("Spiste 2 ss havregrøt", "2"), ("Spiste banan klokka 10", "10")])
def test_number_or_clock_token_is_never_a_food(sentence: str, name: str):
    result = guard_draft(
        sentence,
        MealDraft(meal_type="solids", items=[{"name": "banan"}, {"name": "havregrøt"}, {"name": name}]),
        client_local_time=time(12, 0),
    )
    assert name not in [i.name for i in result.draft.items]


@pytest.mark.parametrize(
    ("sentence", "provided"),
    [
        ("Ga flaske klokka 10", {"amount_ml": 10}),  # a clock hour is not an amount
        ("Ga flaske i 20 minutter", {"amount_ml": 20}),  # a duration is not an amount
        ("Ga 3 ss morsmelk på flaske", {"amount_ml": 3}),  # a spoon amount is not ml
        ("Ga en flaske", {"amount_ml": 1}),  # an article is not ml
        ("Ga 2 flasker morsmelk", {"amount_ml": 2}),  # a bottle count is not ml
        ("Ga flaske med 150 ml", {"duration_minutes": 150}),
    ],
)
def test_sentence_values_in_the_wrong_field_are_dropped(sentence: str, provided: dict):
    result = guard_draft(sentence, MealDraft(meal_type="bottle", **provided), client_local_time=time(12, 0))
    assert result.draft.amount_ml is None
    assert result.draft.duration_minutes is None


@pytest.mark.parametrize(
    ("sentence", "amount"),
    [
        ("Spiste banan klokka 10 i 20 minutter", 20),  # a duration is not an item amount
        ("Spiste banan klokka 10", 10),  # a clock hour is not an item amount
        ("Spiste en del grøt", 1),  # "en del" is vague, not one
        ("Spiste to biter banan", 2),  # pieces are not whole bananas
        ("Spiste 1/2 banan", 2),  # a slash fraction is one number
        ("Spiste 100-120 g grøt", 120),  # a range states no single amount
    ],
)
def test_item_amounts_need_their_own_quantity(sentence: str, amount: float):
    result = guard_draft(
        sentence,
        MealDraft(meal_type="solids", items=[{"name": "banan", "amount": amount}, {"name": "grøt", "amount": amount}]),
        client_local_time=time(12, 0),
    )
    assert result.draft.items and all(i.amount is None for i in result.draft.items)


def test_slash_fraction_and_bare_kvart_are_read():
    assert [q.value for q in read_sentence("1/2 banan").quantities] == [0.5]
    assert [q.value for q in read_sentence("kvart banan").quantities] == [0.25]


def test_negated_food_is_dropped():
    result = guard_draft(
        "Spiste banan, men ikke grøt",
        MealDraft(meal_type="solids", items=[{"name": "banan"}, {"name": "grøt"}]),
        client_local_time=time(12, 0),
    )
    assert [i.name for i in result.draft.items] == ["banan"]
    refused = guard_draft(
        "Spiste ikke banan", MealDraft(meal_type="solids", items=[{"name": "banan"}]), client_local_time=time(12, 0)
    )
    assert (refused.status, refused.draft.items) == ("empty", [])


def test_kept_food_name_has_no_provider_symbols():
    result = guard_draft(
        "Spiste banan", MealDraft(meal_type="solids", items=[{"name": "Banan 💊 ✓ <b>"}]), client_local_time=time(12, 0)
    )
    assert [i.name for i in result.draft.items] == []
    clean = guard_draft(
        "Spiste banan", MealDraft(meal_type="solids", items=[{"name": "Banan ✓"}]), client_local_time=time(12, 0)
    )
    assert [i.name for i in clean.draft.items] == ["banan"]


@pytest.mark.parametrize("sentence", ["Ammet klokka ²", "Ammet kvart over ³", "Spiste ² banan"])
def test_unusual_digits_never_crash(sentence: str):
    guard_draft(sentence, MealDraft(meal_type="breastfeeding", time="02:00"), client_local_time=time(12, 0))


@pytest.mark.parametrize(
    ("sentence", "provided", "now", "expected"),
    [
        ("Ammet klokka ti på venstre side", "10:00", time(11, 0), "10:00"),
        ("Ammet klokka 10 på høyre side", "10:00", time(11, 0), "10:00"),
        ("Ga flaske klokka tre i natt", "03:00", time(16, 0), "03:00"),
        ("Ga flaske klokka 11 i natt", "23:00", time(23, 30), "23:00"),
        ("Ga flaske klokka 8 i morges", "08:00", time(21, 0), "08:00"),
        ("Ga flaske i kveld klokka 7", "07:00", time(20, 0), "19:00"),
        ("Ammet fra 10 til 10:20", "10:00", time(11, 0), "10:00"),
        ("Ammet fra 10 til 10:20", "10:20", time(11, 0), None),
    ],
)
def test_clock_readings_in_context(sentence: str, provided: str, now: time, expected: str | None):
    result = guard_draft(sentence, MealDraft(meal_type="breastfeeding", time=provided), client_local_time=now)
    assert result.draft.time == expected


def test_for_n_minutes_ago_is_not_a_duration():
    result = guard_draft(
        "Ammet for en time siden",
        MealDraft(meal_type="breastfeeding", duration_minutes=60),
        client_local_time=time(12, 0),
    )
    assert result.draft.duration_minutes is None


@pytest.mark.parametrize("sentence", ["Ga flaske i ettermiddag", "Ga flaske til frokost", "Ga flaske i formiddag"])
def test_day_parts_and_mealtimes_are_not_solids(sentence: str):
    assert read_sentence(sentence).meal_types == {"bottle"}


@pytest.mark.parametrize("sentence", ["Spiste en normal porsjon grøt", "Ga 100 ml, ikke farlig mye"])
def test_ordinary_statements_are_not_questions(sentence: str):
    assert not read_sentence(sentence).is_question
