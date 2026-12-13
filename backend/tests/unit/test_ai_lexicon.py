"""The bokmål lexicon (AD-13): numbers, clock and duration phrases, enum and question words."""

import pytest

from app.modules.ai_draft.lexicon import definite_forms, read_sentence


def _hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


@pytest.mark.parametrize(
    ("sentence", "values"),
    [
        ("150 ml", [150]),
        ("1,5 dl", [1.5]),
        ("en halv banan", [0.5]),
        ("halv banan", [0.5]),
        ("½ banan", [0.5]),
        ("1½ banan", [1.5]),
        ("en kvart avokado", [0.25]),
        ("halvannen dl", [1.5]),
        ("to og en halv ss", [2.5]),
        ("tre jordbær", [3]),
        ("tjuefem g", [25]),
        ("tjue fem g", [25]),
        ("hundre og femti ml", [150]),
        ("to hundre ml", [200]),
        ("hundreogfemti ml", [150]),
        ("et eple", [1]),
    ],
)
def test_numbers(sentence: str, values: list[float]):
    assert [q.value for q in read_sentence(sentence).quantities] == values


def test_units_attach_to_their_number():
    reading = read_sentence("2 ss grøt og 50 gram kylling og 3 stykker")
    assert [(q.value, q.unit) for q in reading.quantities] == [(2, "ss"), (50, "g"), (3, "stk")]


@pytest.mark.parametrize(
    ("sentence", "hhmm", "ambiguous"),
    [
        ("klokka 10", "10:00", True),
        ("klokken 10", "10:00", True),
        ("kl. 6", "06:00", True),
        ("kl 14", "14:00", False),
        ("klokka tre", "03:00", True),
        ("klokka 10:30", "10:30", True),
        ("klokka 08:15", "08:15", False),
        ("19:30", "19:30", False),
        ("halv tre", "02:30", True),
        ("klokka halv tolv", "11:30", True),
        ("kvart over fire", "04:15", True),
        ("kvart på åtte", "07:45", True),
        ("ti over halv tre", "02:40", True),
        ("fem på halv ni", "08:25", True),
        ("ti på tolv", "11:50", True),
        ("kvart på ett", "00:45", True),
    ],
)
def test_clock_phrases(sentence: str, hhmm: str, ambiguous: bool):
    (clock,) = read_sentence(sentence).clocks
    assert (_hhmm(clock.minutes), clock.ambiguous, clock.is_end) == (hhmm, ambiguous, False)


@pytest.mark.parametrize(
    ("sentence", "hhmm"),
    [("klokka tre i natt", "03:00"), ("klokka 11 i natt", "23:00"), ("klokka 8 i morges", "08:00"),
     ("i kveld klokka 7", "19:00"), ("halv fire på ettermiddagen", "15:30")],
)  # fmt: skip
def test_day_parts_settle_12_hour_readings(sentence: str, hhmm: str):
    (clock,) = read_sentence(sentence).clocks
    assert (_hhmm(clock.minutes), clock.ambiguous) == (hhmm, False)


def test_halv_before_a_food_is_a_quantity_not_a_clock():
    reading = read_sentence("spiste en halv banan")
    assert reading.clocks == ()
    assert [q.value for q in reading.quantities] == [0.5]


@pytest.mark.parametrize(
    "sentence",
    ["ferdig klokka 10", "ammet til klokka 10", "sluttet rundt klokka 10", "stoppet kvart over ti"],
)
def test_end_times_are_marked(sentence: str):
    (clock,) = read_sentence(sentence).clocks
    assert clock.is_end


def test_til_middag_does_not_mark_the_next_clock_as_end():
    (clock,) = read_sentence("fiskegrateng til middag klokka 5").clocks
    assert not clock.is_end


@pytest.mark.parametrize(
    ("sentence", "minutes"),
    [
        ("et kvarter", 15),
        ("kvarter", 15),
        ("tre kvarter", 45),
        ("ti minutter", 10),
        ("20 min", 20),
        ("en halvtime", 30),
        ("en halv time", 30),
        ("en time", 60),
        ("halvannen time", 90),
        ("2 timer", 120),
    ],
)
def test_durations(sentence: str, minutes: int):
    reading = read_sentence(sentence)
    assert [d.minutes for d in reading.durations] == [minutes]
    assert reading.quantities == ()


def test_clock_and_duration_numbers_are_not_quantities():
    reading = read_sentence("ammet klokka 10 i 20 minutter")
    assert reading.quantities == ()


def test_enum_words():
    assert read_sentence("venstre side").sides == {"left"}
    assert read_sentence("Høyre bryst").sides == {"right"}
    assert read_sentence("begge sider").sides == {"both"}
    assert read_sentence("150 ml morsmelk").bottle_subtypes == {"expressed_breast_milk"}
    assert read_sentence("morsmelkerstatning").bottle_subtypes == {"formula"}
    assert read_sentence("MME").bottle_subtypes == {"formula"}


@pytest.mark.parametrize(
    ("sentence", "types"),
    [
        ("Ammet på venstre side", {"breastfeeding"}),
        ("Amming i et kvarter", {"breastfeeding"}),
        ("Ga flaske", {"bottle"}),
        ("Ga 150 ml morsmelk", {"bottle"}),
        ("Spiste grøt", {"solids"}),
        ("En halv banan", {"solids"}),
        ("Eplemos", {"solids"}),
        ("Ammet og ga flaske", {"breastfeeding", "bottle"}),
        ("Ga 150", set()),
    ],
)
def test_meal_type_words(sentence: str, types: set[str]):
    assert read_sentence(sentence).meal_types == types


@pytest.mark.parametrize(
    ("sentence", "is_question"),
    [
        ("Er det normalt at hun spiser lite", True),
        ("Bør jeg gi mer", True),
        ("skal jeg vekke henne", True),
        ("Spiste banan?", True),
        ("Hvor mye grøt", True),
        ("Spiste 2 ss havregrøt", False),
        ("Ammet på venstre side i et kvarter", False),
    ],
)
def test_question_markers(sentence: str, is_question: bool):
    assert read_sentence(sentence).is_question is is_question


def test_vague_words_are_recorded():
    reading = read_sentence("litt havregrøt og noe banan")
    assert [reading.tokens[p] for p in reading.vague_positions] == ["litt", "noe"]


@pytest.mark.parametrize(
    ("token", "form"),
    [("bananen", "banan"), ("eplet", "eple"), ("eplene", "eple"), ("bananer", "banan"), ("epler", "eple"),
     ("grøten", "grøt"), ("banan", "banan")],
)  # fmt: skip
def test_definite_forms(token: str, form: str):
    assert form in definite_forms(token)
