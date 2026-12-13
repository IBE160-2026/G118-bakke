"""`normalize_name()` is the one food normalizer (AD-11): pure, no DB."""

import unicodedata

import pytest

from app.core.text import normalize_name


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
