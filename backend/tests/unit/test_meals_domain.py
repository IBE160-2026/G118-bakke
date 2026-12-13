"""Meal and food-catalog rules (AD-10, AD-11): pure, no DB."""

import ast
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.modules.meals import domain
from app.modules.meals.domain import FoodPlan, display_name, duration_minutes, plan_foods, resolve_food_key
from app.modules.meals.router import strip_union_tag

T0 = datetime(2026, 12, 13, 10, 0, tzinfo=UTC)


def test_domain_imports_no_framework_and_no_other_slice():
    tree = ast.parse(Path(domain.__file__).read_text(encoding="utf-8"))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            names.add(node.module)
    for name in names:
        assert not name.startswith(("fastapi", "sqlalchemy", "starlette", "pydantic")), name
        assert not name.startswith("app.modules.") or name.startswith("app.modules.meals"), name


@pytest.mark.parametrize(
    ("raw", "expected"),
    [(" Banan ", "Banan"), ("Søt   potet", "Søt potet"), ("\tHAVREGRØT\n", "HAVREGRØT"), ("eple", "eple")],
)
def test_display_name_trims_and_collapses_but_keeps_case(raw, expected):
    assert display_name(raw) == expected


def test_duration_is_floored_and_none_without_end():
    assert duration_minutes(T0, T0 + timedelta(minutes=15)) == 15
    assert duration_minutes(T0, T0 + timedelta(minutes=14, seconds=59)) == 14
    assert duration_minutes(T0, None) is None


@pytest.mark.parametrize(
    ("key", "existing", "expected"),
    [
        ("banan", {"banan"}, "banan"),  # exact
        ("bananene", {"banan"}, "banan"),  # a base of the key exists
        ("bananen", {"banan", "eple"}, "banan"),
        ("banan", {"bananer"}, "bananer"),  # an existing key's bases contain the key
        ("eple", {"eplene"}, "eplene"),
        ("suppe", {"suppa"}, "suppa"),
        ("bananer", {"bananer", "banan"}, "bananer"),  # exact wins over a base
        ("bananene", {"bananen", "banan"}, "banan"),  # base wins over a sibling form
        ("eple", set(), "eple"),  # new food
        ("pære", {"eple", "banan"}, "pære"),
        ("bananer", {"eplene"}, "bananer"),
        # Two inflected forms are not merged with each other without their base.
        ("eplene", {"epler"}, "eplene"),
    ],
)
def test_resolve_food_key(key, existing, expected):
    assert resolve_food_key(key, existing) == expected


def test_resolve_food_key_is_deterministic_when_several_match():
    # "melka" offers both "melk" and "melke"; the sorted first one wins, whatever the set order.
    assert resolve_food_key("melka", {"melke", "melk"}) == "melk"
    assert resolve_food_key("melka", ["melk", "melke"]) == "melk"
    # Both "bananer" and "bananen" contain "banan" as a base.
    assert resolve_food_key("banan", {"bananer", "bananen"}) == "bananen"


def test_plan_foods_one_food_for_case_and_space_variants():
    plan = plan_foods(["Banan", " banan ", "BANAN"], [])
    assert plan == FoodPlan(keys=["banan", "banan", "banan"], names={"banan": "Banan"})


def test_plan_foods_merges_inflected_forms_within_one_meal():
    plan = plan_foods(["Bananer", "banan", "Eple", "eplet"], [])
    assert plan.keys == ["bananer", "bananer", "eple", "eple"]
    assert plan.names == {"bananer": "Bananer", "eple": "Eple"}


def test_plan_foods_uses_existing_keys():
    plan = plan_foods(["bananene", "Gulrot"], ["banan"])
    assert plan.keys == ["banan", "gulrot"]
    # For an existing key the spelling is only a fallback; the database keeps its stored name.
    assert plan.names == {"banan": "bananene", "gulrot": "Gulrot"}


@pytest.mark.parametrize(
    ("err", "loc"),
    [
        ({"type": "missing", "loc": ("body", "solids", "items", 0, "name")}, ("body", "items", 0, "name")),
        ({"type": "greater_than", "loc": ("body", "bottle", "amount_ml")}, ("body", "amount_ml")),
        ({"type": "union_tag_not_found", "loc": ("body",)}, ("body", "meal_type")),
        ({"type": "union_tag_invalid", "loc": ("body",)}, ("body", "meal_type")),
        ({"type": "model_attributes_type", "loc": ("body",)}, ("body",)),
        ({"type": "json_invalid", "loc": ("body", 12)}, ("body", 12)),
        ({"type": "uuid_parsing", "loc": ("path", "child_id")}, ("path", "child_id")),
    ],
)
def test_strip_union_tag(err, loc):
    assert strip_union_tag([err]) == [{**err, "loc": loc}]
