"""`normalize_name()` is the one food normalizer and `inflection_bases()` its merge rule (AD-11): pure, no DB."""

import unicodedata

import pytest

from app.core.text import inflection_bases, normalize_name


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Banan", "banan"),
        (" banan ", "banan"),
        ("BANAN", "banan"),
        ("Havre  grøt", "havre grøt"),
        ("\tSøt potet\n", "søt potet"),
        ("ÆBLEGRØD", "æblegrød"),
        ("Straße", "strasse"),
        ("", ""),
        ("   ", ""),
    ],
)
def test_normalize_name(raw: str, expected: str):
    assert normalize_name(raw) == expected


def test_decomposed_and_composed_spellings_are_one_name():
    composed = "Blåbær"
    decomposed = unicodedata.normalize("NFD", composed)
    assert decomposed != composed
    assert normalize_name(decomposed) == normalize_name(composed) == "blåbær"
    assert unicodedata.is_normalized("NFC", normalize_name(decomposed))


def test_normalize_name_is_idempotent():
    for raw in ("  Eple MOS ", "Kylling middag", "ØRRET"):
        once = normalize_name(raw)
        assert normalize_name(once) == once


@pytest.mark.parametrize(
    ("inflected", "base"),
    [
        ("bananen", "banan"),
        ("bananer", "banan"),
        ("bananene", "banan"),
        ("brødet", "brød"),
        ("melka", "melk"),
        ("epler", "eple"),
        ("eplet", "eple"),
        ("eplene", "eple"),
        ("suppa", "suppe"),
        ("blåbærene", "blåbær"),
        ("søt poteter", "søt potet"),
        ("havre grøten", "havre grøt"),
    ],
)
def test_inflected_forms_offer_their_base(inflected: str, base: str):
    assert base in inflection_bases(inflected)


@pytest.mark.parametrize("name", ["banan", "brød", "melk", "eple", "grøt", "ris", "egg", "søt potet", ""])
def test_base_forms_offer_no_shorter_food_they_are_not(name: str):
    # A base form may still yield candidates ("potet" → "pote"), but never the name itself,
    # and only the last word changes.
    bases = inflection_bases(name)
    assert name not in bases
    head = name.rpartition(" ")[0]
    assert all(b.rpartition(" ")[0] == head for b in bases)


def test_only_the_last_word_is_changed():
    assert inflection_bases("bananer med eple") == frozenset()
    assert "banan med eple" not in inflection_bases("bananer med eple")
    assert inflection_bases("bananer med epler") >= {"bananer med eple", "bananer med epl"}


def test_stems_shorter_than_two_letters_are_not_offered():
    # "is" (ice cream) → "isen" keeps "is"; "en"/"et"/"a" alone are no food.
    assert "is" in inflection_bases("isen")
    assert inflection_bases("en") == frozenset()
    assert inflection_bases("a") == frozenset()
    assert "" not in inflection_bases("et")


def test_inflection_bases_does_not_normalize():
    # Callers pass normalize_name() output; the helper does no case folding of its own.
    assert "banan" not in inflection_bases("BANANER")
    assert "banan" in inflection_bases(normalize_name(" BANANER "))
