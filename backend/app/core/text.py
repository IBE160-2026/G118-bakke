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


# Norwegian definite/plural endings on a food's last word ("bananen", "bananer", "bananene",
# "brødet", "melka"). Stems shorter than this are never offered as a base.
_ENDINGS = ("ene", "en", "et", "er", "a")
# e-stems take a shorter ending: "eple" → "epler", "eplet", "eplene".
_E_STEM_ENDINGS = ("ne", "r", "t")
_MIN_STEM = 2


def inflection_bases(name: str) -> frozenset[str]:
    """Possible base forms of a normalized food name, read as an inflected form (AD-11).

    Only the last word is changed: a definite or plural ending (``-en/-et/-a/-ene/-er``) is
    removed, an e-stem ending (``-r/-t/-ne`` after an ``e``) is removed, and a final ``-a``
    is also read as the definite form of an ``-e`` word ("suppa" → "suppe"). The set
    over-generates on purpose: a base only counts when the user already has that food, so
    "bananer" merges with an existing "banan" (and the other way round) but invents nothing.
    Pure; ``normalize_name()`` stays the only normalizer and does no stemming.
    """
    head, sep, word = name.rpartition(" ")
    stems: set[str] = set()
    for ending in _ENDINGS:
        if word.endswith(ending):
            stems.add(word[: -len(ending)])
    for ending in _E_STEM_ENDINGS:
        stem = word[: -len(ending)]
        if word.endswith(ending) and stem.endswith("e"):
            stems.add(stem)
    if word.endswith("a"):
        stems.add(word[:-1] + "e")
    return frozenset(head + sep + stem for stem in stems if len(stem) >= _MIN_STEM and stem != word)
