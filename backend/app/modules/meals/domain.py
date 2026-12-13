"""Meal and food-catalog rules (AD-10, AD-11). Pure: no FastAPI, SQLAlchemy or other-slice imports.

A food is keyed by ``normalize_name()`` per user. Before a new key is stored, it is merged into
an existing food of the user when the two differ only by a Norwegian definite/plural ending
(``core.text.inflection_bases``). The display name is the first spelling, trimmed and
whitespace-collapsed, case kept.
"""

import unicodedata
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal, get_args

from app.core.text import inflection_bases, normalize_name

MealType = Literal["breastfeeding", "bottle", "solids"]
Side = Literal["left", "right", "both"]
BottleSubtype = Literal["expressed_breast_milk", "formula"]
Unit = Literal["ml", "g", "dl", "ss", "ts", "stk"]

MEAL_TYPES: tuple[str, ...] = get_args(MealType)
SIDES: tuple[str, ...] = get_args(Side)
BOTTLE_SUBTYPES: tuple[str, ...] = get_args(BottleSubtype)
UNITS: tuple[str, ...] = get_args(Unit)

NAME_MAX = 80
ITEMS_MAX = 20
DURATION_MAX = 600
AMOUNT_ML_MAX = 2_000
AMOUNT_MAX = 10_000


def display_name(raw: str) -> str:
    """The stored spelling: NFC, trimmed, every run of whitespace collapsed; case kept."""
    return " ".join(unicodedata.normalize("NFC", raw).split())


def duration_minutes(started_at: datetime, ended_at: datetime | None) -> int | None:
    """Whole minutes, floored; None for a meal without an end (bottle, solids)."""
    if ended_at is None:
        return None
    return (ended_at - started_at) // timedelta(minutes=1)


def resolve_food_key(key: str, existing: Iterable[str]) -> str:
    """The food key a normalized name is stored under.

    In order: the exact key; else a base form of the key that exists ("bananene" → "banan");
    else an existing key whose base forms contain the key ("banan" → "bananer"); else the key
    itself (a new food). Ties are broken by sorting, so the answer never depends on set order.
    """
    known = set(existing)
    if key in known:
        return key
    bases = sorted(b for b in inflection_bases(key) if b in known)
    if bases:
        return bases[0]
    inflected = sorted(k for k in known if key in inflection_bases(k))
    if inflected:
        return inflected[0]
    return key


@dataclass(frozen=True)
class FoodPlan:
    """Per item, the resolved food key; per distinct key, the spelling to store if it is new."""

    keys: list[str]
    names: dict[str, str]


def plan_foods(names: Sequence[str], existing: Iterable[str]) -> FoodPlan:
    """Resolve the item names of one meal against the user's existing food keys.

    Items are resolved in order, and each resolved key counts as existing for the items after
    it, so "Banan" and "bananer" in one meal share one food. ``names`` maps each distinct key
    to the first spelling that resolved to it; for a key that already exists the database keeps
    its stored spelling.
    """
    known = set(existing)
    keys: list[str] = []
    spellings: dict[str, str] = {}
    for raw in names:
        key = resolve_food_key(normalize_name(raw), known)
        known.add(key)
        keys.append(key)
        spellings.setdefault(key, display_name(raw))
    return FoodPlan(keys=keys, names=spellings)
