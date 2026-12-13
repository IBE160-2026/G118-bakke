"""Pure text helpers shared across slices (AD-11). Standard library only."""

import unicodedata


def normalize_name(value: str) -> str:
    """The one normalizer for food names and sentence matching.

    NFC, casefold, trim and collapse every run of whitespace to one space, so
    "Banan", " banan " and "BANAN" normalize to the same string.
    """
    folded = unicodedata.normalize("NFC", value).casefold()
    # casefold() can leave a decomposed sequence behind; recompose before splitting.
    return " ".join(unicodedata.normalize("NFC", folded).split())
