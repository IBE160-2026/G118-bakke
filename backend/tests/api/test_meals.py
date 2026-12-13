"""Meal create and delete with one create contract and the food catalog upsert (Story 3.1, AD-10/11/26)."""

import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

import bcrypt
import pytest
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.errors import ApiError
from app.modules.children import service as children_service
from app.modules.children.models import Child
from app.modules.children.schemas import ChildCreate
from app.modules.identity import service as identity_service
from app.modules.identity.models import User
from app.modules.meals import service as meals_service
from app.modules.meals.models import Food, MealEntry, MealItem
from app.modules.meals.schemas import SolidsCreate

PASSWORD = "riktig-passord"
NOW = datetime(2026, 12, 13, 12, 0, tzinfo=UTC)
MEAL_KEYS = {"id", "meal_type", "started_at", "ended_at", "duration_minutes", "side", "amount_ml", "bottle_subtype", "items"}


def iso(value: datetime) -> str:
    return value.isoformat().replace("+00:00", "Z")


def at(**delta) -> str:
    return iso(NOW + timedelta(**delta))


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setattr(meals_service, "now", lambda: NOW)


@pytest.fixture(autouse=True)
def cheap_bcrypt(monkeypatch):
    real = bcrypt.gensalt
    monkeypatch.setattr(bcrypt, "gensalt", lambda rounds=4, prefix=b"2b": real(4, prefix))


@pytest.fixture
async def real_user(session):
    user = await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)
    await session.commit()
    return user


@pytest.fixture
async def child(session, real_user):
    c = await children_service.create_child(session, real_user.id, ChildCreate(name="Emma", birth_date=date(2026, 3, 12)))
    await session.commit()
    return c


@pytest.fixture
async def sibling(session, real_user):
    c = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    return c


@pytest.fixture
async def signed_in(client, real_user):
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    return client


@pytest.fixture
def meals(child):
    return f"/api/children/{child.id}/meals"


async def count(session, model, *where) -> int:
    return (await session.execute(select(func.count()).select_from(model).where(*where))).scalar_one()


async def count_meals(session, child_id) -> int:
    return await count(session, MealEntry, MealEntry.child_id == child_id)


async def foods_of(session, user_id) -> list[tuple[str, str]]:
    stmt = select(Food.name, Food.normalized_name).where(Food.user_id == user_id).order_by(Food.normalized_name)
    return [tuple(r) for r in (await session.execute(stmt)).all()]


def breastfeeding(**kw):
    return {"meal_type": "breastfeeding", "started_at": at(hours=-2)} | kw


def bottle(**kw):
    return {"meal_type": "bottle", "started_at": at(hours=-1), "amount_ml": 120, "bottle_subtype": "formula"} | kw


def solids(*names, **kw):
    return {"meal_type": "solids", "started_at": at(hours=-1), "items": [{"name": n} for n in names]} | kw


async def post(c, url, body):
    return await c.post(url, json=body)


def assert_422(res, code: str, fields: set[str]):
    assert res.status_code == 422, res.text
    error = res.json()["error"]
    assert error["code"] == code, error
    assert set(error["fields"]) == fields, error


# --- breastfeeding -------------------------------------------------------------------------


async def test_breastfeeding_by_duration(signed_in, meals, session, child):
    res = await post(signed_in, meals, breastfeeding(started_at="2026-12-13T10:00:00+01:00", duration_minutes=15, side="left"))
    assert res.status_code == 201, res.text
    body = res.json()
    assert set(body) == MEAL_KEYS
    assert body["started_at"] == "2026-12-13T09:00:00Z" and body["ended_at"] == "2026-12-13T09:15:00Z"
    assert body["duration_minutes"] == 15 and body["side"] == "left" and body["meal_type"] == "breastfeeding"
    assert body["amount_ml"] is None and body["bottle_subtype"] is None and body["items"] == []
    assert await count_meals(session, child.id) == 1


async def test_breastfeeding_by_end_without_side(signed_in, meals):
    res = await post(signed_in, meals, breastfeeding(started_at=at(hours=-1), ended_at=at(minutes=-40, seconds=-30)))
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["side"] is None and body["ended_at"] == at(minutes=-40, seconds=-30) and body["duration_minutes"] == 19


@pytest.mark.parametrize(
    "extra", [{"ended_at": at(hours=-1), "duration_minutes": 15}, {}, {"ended_at": None, "duration_minutes": None}]
)
async def test_breastfeeding_needs_exactly_one_of_end_and_duration(signed_in, meals, session, child, extra):
    res = await post(signed_in, meals, breastfeeding(**extra))
    assert_422(res, "validation_error", {"duration_minutes"})
    assert await count_meals(session, child.id) == 0


@pytest.mark.parametrize("end", [{"hours": -2}, {"hours": -3}])
async def test_breastfeeding_end_not_after_start_is_422(signed_in, meals, session, child, end):
    res = await post(signed_in, meals, breastfeeding(ended_at=at(**end)))
    assert_422(res, "validation_error", {"ended_at"})
    assert await count_meals(session, child.id) == 0


@pytest.mark.parametrize("end", [{"hours": -12, "seconds": 30}, {"hours": -12, "minutes": 601}], ids=["30-seconds", "601-minutes"])
async def test_breastfeeding_end_outside_duration_limits_is_422(signed_in, meals, session, child, end):
    res = await post(signed_in, meals, breastfeeding(started_at=at(hours=-12), ended_at=at(**end)))
    assert_422(res, "validation_error", {"ended_at"})
    assert await count_meals(session, child.id) == 0


async def test_breastfeeding_end_600_minutes_after_start_is_allowed(signed_in, meals):
    res = await post(signed_in, meals, breastfeeding(started_at=at(hours=-12), ended_at=at(hours=-2)))
    assert res.status_code == 201, res.text
    assert res.json()["duration_minutes"] == 600


@pytest.mark.parametrize(
    ("body", "fields"),
    [
        ({"duration_minutes": 0}, {"duration_minutes"}),
        ({"duration_minutes": 601}, {"duration_minutes"}),
        ({"duration_minutes": 15, "side": "middle"}, {"side"}),
        ({"ended_at": "2026-12-13T11:00:00"}, {"ended_at"}),
        ({"ended_at": 1765620000}, {"ended_at"}),
    ],
)
async def test_breastfeeding_field_rules(signed_in, meals, body, fields):
    assert_422(await post(signed_in, meals, breastfeeding(**body)), "validation_error", fields)


async def test_breastfeeding_duration_limits_are_inclusive(signed_in, meals):
    assert (await post(signed_in, meals, breastfeeding(started_at=at(hours=-11), duration_minutes=600))).status_code == 201
    assert (await post(signed_in, meals, breastfeeding(started_at=at(hours=-12), duration_minutes=1))).status_code == 201


# --- bottle ---------------------------------------------------------------------------------


async def test_bottle(signed_in, meals):
    res = await post(signed_in, meals, bottle(bottle_subtype="expressed_breast_milk"))
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["amount_ml"] == 120 and body["bottle_subtype"] == "expressed_breast_milk"
    assert body["ended_at"] is None and body["duration_minutes"] is None and body["side"] is None and body["items"] == []


@pytest.mark.parametrize(
    ("body", "fields"),
    [
        ({"bottle_subtype": None}, {"bottle_subtype"}),
        ({"amount_ml": None}, {"amount_ml"}),
        ({"amount_ml": 0}, {"amount_ml"}),
        ({"amount_ml": 2001}, {"amount_ml"}),
        ({"bottle_subtype": "juice"}, {"bottle_subtype"}),
    ],
)
async def test_bottle_field_rules(signed_in, meals, session, child, body, fields):
    payload = {k: v for k, v in bottle(**body).items() if v is not None}
    assert_422(await post(signed_in, meals, payload), "validation_error", fields)
    assert await count_meals(session, child.id) == 0


async def test_bottle_amount_limit_is_inclusive(signed_in, meals):
    res = await post(signed_in, meals, bottle(amount_ml=2000))
    assert res.status_code == 201 and res.json()["amount_ml"] == 2000


async def test_bottle_ignores_fields_of_other_types(signed_in, meals):
    res = await post(signed_in, meals, bottle(side="left", ended_at=at(hours=-1), items=[{"name": "Banan"}], child_id="x"))
    assert res.status_code == 201, res.text
    assert res.json()["side"] is None and res.json()["ended_at"] is None and res.json()["items"] == []


# --- solids and the food catalog ----------------------------------------------------------


async def test_solids_spellings_share_one_food(signed_in, meals, session, real_user):
    ids = []
    for i, name in enumerate(["Banan", " banan ", "BANAN"]):
        res = await post(signed_in, meals, solids(name, started_at=at(hours=-3 + i)))
        assert res.status_code == 201, res.text
        ids.append(res.json()["items"][0]["food_id"])
    assert len(set(ids)) == 1
    assert await foods_of(session, real_user.id) == [("Banan", "banan")]
    assert await count(session, MealItem, MealItem.food_id == uuid.UUID(ids[0])) == 3


async def test_solids_items_keep_their_order_amount_and_unit(signed_in, meals):
    items = [
        {"name": "Havregrøt", "amount": 0.5, "unit": "dl"},
        {"name": "Banan", "amount": 3, "unit": "stk"},
        {"name": "Søt  potet"},
        {"name": "Eple", "amount": 2},
        {"name": "Havregrøt", "amount": 1, "unit": "ss"},
    ]
    res = await post(signed_in, meals, {"meal_type": "solids", "started_at": at(hours=-1), "items": items})
    assert res.status_code == 201, res.text
    got = res.json()["items"]
    assert [(i["name"], i["amount"], i["unit"]) for i in got] == [
        ("Havregrøt", 0.5, "dl"),
        ("Banan", 3.0, "stk"),
        ("Søt potet", None, None),
        ("Eple", 2.0, None),
        ("Havregrøt", 1.0, "ss"),
    ]
    # Two items of one food stay two items; only the first is the child's first.
    assert got[0]["food_id"] == got[4]["food_id"] and got[0]["id"] != got[4]["id"]
    assert [i["first_for_child"] for i in got] == [True, True, True, True, False]


@pytest.mark.parametrize(
    ("first", "second", "kept"),
    [("banan", "bananene", "banan"), ("Bananer", "banan", "Bananer"), ("Eple", "eplet", "Eple"), ("Suppa", "suppe", "Suppa")],
)
async def test_inflected_forms_share_one_food(signed_in, meals, session, real_user, first, second, kept):
    a = (await post(signed_in, meals, solids(first, started_at=at(hours=-2)))).json()
    b = await post(signed_in, meals, solids(second))
    assert b.status_code == 201, b.text
    item = b.json()["items"][0]
    assert item["food_id"] == a["items"][0]["food_id"] and item["name"] == kept
    assert item["first_for_child"] is False
    assert [name for name, _ in await foods_of(session, real_user.id)] == [kept]


async def test_a_different_food_is_a_new_food(signed_in, meals, session, real_user):
    await post(signed_in, meals, solids("Banan", started_at=at(hours=-2)))
    res = await post(signed_in, meals, solids("Eple"))
    assert res.json()["items"][0]["first_for_child"] is True
    assert await foods_of(session, real_user.id) == [("Banan", "banan"), ("Eple", "eple")]


async def test_foods_are_per_user(signed_in, meals, session, real_user):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    await meals_service.create_meal(session, other.id, theirs.id, SolidsCreate(meal_type="solids", started_at=NOW, items=[{"name": "banan"}]))
    await session.commit()
    res = await post(signed_in, meals, solids("Banan"))
    assert res.status_code == 201 and res.json()["items"][0]["name"] == "Banan"
    assert await foods_of(session, real_user.id) == [("Banan", "banan")]
    assert await foods_of(session, other.id) == [("banan", "banan")]


@pytest.mark.parametrize(
    ("items", "fields"),
    [
        ([], {"items"}),
        ([{"name": "Banan", "amount": -1}], {"items[0].amount"}),
        ([{"name": "Banan", "amount": 0}], {"items[0].amount"}),
        ([{"name": "Banan", "amount": 10_001}], {"items[0].amount"}),
        ([{"name": "Banan", "amount": 1, "unit": "kg"}], {"items[0].unit"}),
        ([{"name": "   "}], {"items[0].name"}),
        ([{"name": ""}], {"items[0].name"}),
        ([{"name": "x" * 81}], {"items[0].name"}),
        # U+0958 has no NFC form of its own: it becomes two code points, 160 in all.
        ([{"name": "\u0958" * 80}], {"items[0].name"}),
        ([{"name": "Banan"}, {"name": "Eple\u0000"}], {"items[1].name"}),
        ([{"amount": 1}], {"items[0].name"}),
        ([{"name": "Banan"}] * 21, {"items"}),
        ("Banan", {"items"}),
    ],
)
async def test_solids_bad_items(signed_in, meals, session, child, real_user, items, fields):
    res = await post(signed_in, meals, {"meal_type": "solids", "started_at": at(hours=-1), "items": items})
    assert_422(res, "validation_error", fields)
    assert await count_meals(session, child.id) == 0 and await foods_of(session, real_user.id) == []


async def test_solids_name_limits(signed_in, meals):
    res = await post(signed_in, meals, solids("  " + "x" * 80 + "  ", "a", *["Eple"] * 18))
    assert res.status_code == 201, res.text
    assert res.json()["items"][0]["name"] == "x" * 80 and len(res.json()["items"]) == 20


async def test_item_amount_limit_is_inclusive(signed_in, meals):
    res = await post(signed_in, meals, {"meal_type": "solids", "started_at": at(hours=-1), "items": [{"name": "Vann", "amount": 10_000, "unit": "ml"}]})
    assert res.status_code == 201 and res.json()["items"][0]["amount"] == 10_000


@pytest.mark.parametrize("index", [0, 1])
async def test_unit_without_amount_is_422(signed_in, meals, session, child, real_user, index):
    items = [{"name": "Banan", "amount": 1, "unit": "stk"}, {"name": "Eple"}]
    items[index] = {"name": "Grøt", "unit": "g"}
    res = await post(signed_in, meals, {"meal_type": "solids", "started_at": at(hours=-1), "items": items})
    assert_422(res, "validation_error", {f"items[{index}].amount"})
    assert await count_meals(session, child.id) == 0 and await foods_of(session, real_user.id) == []


# --- shared rules -------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("body", "fields"),
    [
        ({"started_at": at(hours=-1)}, {"meal_type"}),
        ({"meal_type": "snack", "started_at": at(hours=-1)}, {"meal_type"}),
        ({"meal_type": None, "started_at": at(hours=-1)}, {"meal_type"}),
        (bottle(started_at=None), {"started_at"}),
        (bottle(started_at="2026-12-13T10:00:00"), {"started_at"}),
        (bottle(started_at=1765620000), {"started_at"}),
        (bottle(started_at="1765620000"), {"started_at"}),
        (bottle(started_at=".5"), {"started_at"}),
        (bottle(started_at=" -12.5 "), {"started_at"}),
        (breastfeeding(ended_at="1765620000"), {"ended_at"}),
        (breastfeeding(ended_at=".5"), {"ended_at"}),
        (bottle(started_at="i går"), {"started_at"}),
        (bottle(started_at="0001-01-01T00:30:00+01:00"), {"started_at"}),
        (bottle(started_at="9999-12-31T23:30:00-01:00"), {"started_at"}),
        (bottle(id="not-a-uuid"), {"id"}),
    ],
)
async def test_invalid_create_is_422_validation_error(signed_in, meals, body, fields):
    payload = {k: v for k, v in body.items() if v is not None or k == "meal_type"}
    assert_422(await post(signed_in, meals, payload), "validation_error", fields)


@pytest.mark.parametrize("body", [[], "x", None])
async def test_non_object_body_is_422_on_body(signed_in, meals, body):
    assert_422(await signed_in.post(meals, json=body), "validation_error", {"body"})


async def test_broken_json_is_422_on_body(signed_in, meals):
    res = await signed_in.post(meals, content=b'{"meal_type": "bottle",', headers={"content-type": "application/json"})
    assert_422(res, "validation_error", {"body"})


@pytest.mark.parametrize(
    ("body", "fields"),
    [
        (bottle(started_at=at(minutes=5, seconds=1)), {"started_at"}),
        (solids("Banan", started_at=at(minutes=10)), {"started_at"}),
        (breastfeeding(started_at=at(minutes=-10), duration_minutes=20), {"duration_minutes"}),
        (breastfeeding(started_at=at(minutes=-10), ended_at=at(minutes=6)), {"ended_at"}),
        (breastfeeding(started_at=at(minutes=10), duration_minutes=5), {"started_at", "duration_minutes"}),
        (breastfeeding(started_at=at(minutes=10), ended_at=at(minutes=20)), {"started_at", "ended_at"}),
        (breastfeeding(started_at="9999-12-31T23:30:00Z", duration_minutes=60), {"started_at", "duration_minutes"}),
    ],
)
async def test_future_is_422_in_future_on_the_sent_field(signed_in, meals, session, child, real_user, body, fields):
    assert_422(await post(signed_in, meals, body), "in_future", fields)
    assert await count_meals(session, child.id) == 0 and await foods_of(session, real_user.id) == []


async def test_five_minutes_ahead_is_still_allowed(signed_in, meals):
    assert (await post(signed_in, meals, bottle(started_at=at(minutes=5)))).status_code == 201
    assert (await post(signed_in, meals, breastfeeding(started_at=at(minutes=-10), duration_minutes=15))).status_code == 201


async def test_end_before_start_wins_over_future(signed_in, meals):
    res = await post(signed_in, meals, breastfeeding(started_at=at(hours=2), ended_at=at(hours=1)))
    assert_422(res, "validation_error", {"ended_at"})


# --- one contract with the AI draft (AD-10) -----------------------------------------------


def _resolve(schemas: dict, prop: dict) -> dict:
    """A property schema with `$ref` and a nullable `anyOf` flattened into one dict."""
    if "$ref" in prop:
        prop = schemas[prop["$ref"].rsplit("/", 1)[1]]
    if "anyOf" in prop:
        options = [_resolve(schemas, o) for o in prop["anyOf"] if o.get("type") != "null"]
        assert len(options) == 1, prop
        prop = options[0]
    return {k: v for k, v in prop.items() if k in {"type", "enum", "const", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minLength", "maxLength"}}


@pytest.mark.parametrize(
    ("create", "field", "draft", "draft_field"),
    [
        ("BreastfeedingCreate", "duration_minutes", "MealDraft", "duration_minutes"),
        ("BreastfeedingCreate", "side", "MealDraft", "side"),
        ("BottleCreate", "amount_ml", "MealDraft", "amount_ml"),
        ("BottleCreate", "bottle_subtype", "MealDraft", "bottle_subtype"),
        ("MealItemCreate", "name", "DraftItem", "name"),
        ("MealItemCreate", "amount", "DraftItem", "amount"),
        ("MealItemCreate", "unit", "DraftItem", "unit"),
    ],
)
def test_create_contract_matches_the_ai_draft(create, field, draft, draft_field):
    from app.main import create_app
    from app.modules.ai_draft.schemas import DraftItem, MealDraft

    schemas = create_app().openapi()["components"]["schemas"]
    drafts = {"MealDraft": MealDraft.model_json_schema(), "DraftItem": DraftItem.model_json_schema()}
    draft_schema = drafts[draft]
    draft_defs = {**draft_schema.get("$defs", {}), **schemas}
    ours = _resolve(schemas, schemas[create]["properties"][field])
    theirs = _resolve(draft_defs, draft_schema["properties"][draft_field])
    # Integer bounds may be written as ge=1 or gt=0; compare the accepted range.
    for bounds in (ours, theirs):
        if bounds.get("type") == "integer" and "exclusiveMinimum" in bounds:
            bounds["minimum"] = bounds.pop("exclusiveMinimum") + 1
    assert ours == theirs, (create, field, ours, theirs)
    assert ours, (create, field)


def test_meal_types_match_the_ai_draft():
    from typing import get_args

    from app.modules.ai_draft.schemas import MealType as DraftMealType
    from app.modules.meals.domain import MEAL_TYPES

    assert MEAL_TYPES == get_args(DraftMealType)


# --- idempotent create (AD-26) ----------------------------------------------------------


@pytest.mark.parametrize("make", [lambda: solids("Banan", "Eple"), bottle, lambda: breastfeeding(duration_minutes=15)])
async def test_retry_with_same_id_returns_the_stored_meal(signed_in, meals, session, child, real_user, make):
    client_id = str(uuid.uuid4())
    first = await post(signed_in, meals, make() | {"id": client_id})
    assert first.status_code == 201 and first.json()["id"] == client_id
    again = await post(signed_in, meals, make() | {"id": client_id})
    assert again.status_code == 200 and again.json() == first.json()
    # Any payload is ignored, even an invalid or future one.
    other = await post(signed_in, meals, solids("Gulrot", id=client_id, started_at=at(hours=3)))
    assert other.status_code == 200 and other.json() == first.json()
    assert await count_meals(session, child.id) == 1
    assert "gulrot" not in [key for _, key in await foods_of(session, real_user.id)]


async def test_id_of_another_child_is_409_conflict(signed_in, meals, session, sibling, child):
    client_id = str(uuid.uuid4())
    assert (await post(signed_in, f"/api/children/{sibling.id}/meals", bottle(id=client_id))).status_code == 201
    res = await post(signed_in, meals, bottle(id=client_id))
    assert res.status_code == 409 and res.json()["error"]["code"] == "conflict"
    assert await count_meals(session, child.id) == 0


# --- DELETE -------------------------------------------------------------------------------


async def test_delete_is_204_idempotent_and_keeps_the_food(signed_in, meals, session, child, real_user):
    meal = (await post(signed_in, meals, solids("Banan", "Eple"))).json()
    url = f"{meals}/{meal['id']}"
    first = await signed_in.delete(url)
    assert first.status_code == 204 and first.content == b""
    assert await count_meals(session, child.id) == 0
    assert await count(session, MealItem, MealItem.meal_entry_id == uuid.UUID(meal["id"])) == 0
    assert await foods_of(session, real_user.id) == [("Banan", "banan"), ("Eple", "eple")]
    assert (await signed_in.delete(url)).status_code == 204
    assert (await signed_in.delete(f"{meals}/{uuid.uuid4()}")).status_code == 204
    # The same food is found again, with its first spelling.
    again = (await post(signed_in, meals, solids("BANAN"))).json()
    assert again["items"][0]["food_id"] == meal["items"][0]["food_id"] and again["items"][0]["name"] == "Banan"
    assert again["items"][0]["first_for_child"] is True


async def test_delete_does_not_touch_another_childs_meal(signed_in, meals, session, sibling):
    theirs = (await post(signed_in, f"/api/children/{sibling.id}/meals", bottle())).json()
    assert (await signed_in.delete(f"{meals}/{theirs['id']}")).status_code == 204
    assert await count_meals(session, sibling.id) == 1


async def test_there_is_no_patch(signed_in, meals):
    meal = (await post(signed_in, meals, bottle())).json()
    res = await signed_in.patch(f"{meals}/{meal['id']}", json={"amount_ml": 100})
    assert res.status_code == 405


# --- access ---------------------------------------------------------------------------------


@pytest.mark.parametrize("method", ["POST", "DELETE"])
async def test_cross_site_writes_are_refused(signed_in, meals, session, child, method):
    path = meals if method == "POST" else f"{meals}/{uuid.uuid4()}"
    res = await signed_in.request(method, path, json=bottle(), headers={"sec-fetch-site": "cross-site"})
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"
    assert await count_meals(session, child.id) == 0


@pytest.mark.parametrize("method", ["POST", "DELETE"])
async def test_meal_routes_need_a_session(client, child, method):
    path = f"/api/children/{child.id}/meals" + ("" if method == "POST" else f"/{uuid.uuid4()}")
    res = await client.request(method, path, json=bottle())
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize("body", [bottle(), {}, {"meal_type": "snack"}], ids=["valid", "empty", "bad-tag"])
async def test_other_accounts_child_is_404_whatever_the_body(signed_in, session, body):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    meal, _ = await meals_service.create_meal(
        session, other.id, theirs.id, SolidsCreate(meal_type="solids", started_at=NOW, items=[{"name": "Banan"}])
    )
    await session.commit()
    res = await post(signed_in, f"/api/children/{theirs.id}/meals", body)
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"
    res = await signed_in.delete(f"/api/children/{theirs.id}/meals/{meal.id}")
    assert res.status_code == 404
    assert await count_meals(session, theirs.id) == 1


# --- database -------------------------------------------------------------------------------


async def test_deleting_a_child_deletes_meals_and_items_but_keeps_foods(signed_in, meals, session, child, real_user):
    meal = (await post(signed_in, meals, solids("Banan"))).json()
    await session.execute(delete(Child).where(Child.id == child.id))
    assert await count_meals(session, child.id) == 0
    assert await count(session, MealItem, MealItem.meal_entry_id == uuid.UUID(meal["id"])) == 0
    assert await foods_of(session, real_user.id) == [("Banan", "banan")]


async def test_deleting_a_user_deletes_everything(signed_in, meals, session, child, real_user):
    meal = (await post(signed_in, meals, solids("Banan"))).json()
    await session.execute(delete(User).where(User.id == real_user.id))
    # The food FK is deferred to commit; check it now, as the commit would.
    await session.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
    assert await count(session, Food, Food.user_id == real_user.id) == 0
    assert await count_meals(session, child.id) == 0
    assert await count(session, MealItem, MealItem.meal_entry_id == uuid.UUID(meal["id"])) == 0


async def test_a_food_in_use_cannot_be_deleted(signed_in, meals, session, real_user):
    await post(signed_in, meals, solids("Banan"))
    # The FK is deferred (to commit); check it now, as a commit would.
    with pytest.raises(IntegrityError) as info:
        async with session.begin_nested():
            await session.execute(delete(Food).where(Food.user_id == real_user.id))
            await session.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
    assert "meal_items_food_id_fkey" in str(info.value)


_ENTRY = "INSERT INTO meal_entries (id, child_id, meal_type, started_at, ended_at, side, amount_ml, bottle_subtype)"


@pytest.mark.parametrize(
    ("values", "constraint"),
    [
        ("'snack', now(), NULL, NULL, NULL, NULL", "ck_meal_entries_meal_type"),
        ("'breastfeeding', now(), NULL, NULL, NULL, NULL", "ck_meal_entries_breastfeeding"),
        ("'breastfeeding', now(), now(), NULL, NULL, NULL", "ck_meal_entries_breastfeeding"),
        ("'breastfeeding', now(), now() + interval '1 minute', 'middle', NULL, NULL", "ck_meal_entries_breastfeeding"),
        ("'breastfeeding', now(), now() + interval '1 minute', NULL, 100, NULL", "ck_meal_entries_breastfeeding"),
        ("'breastfeeding', now(), now() + interval '1 minute', NULL, NULL, 'formula'", "ck_meal_entries_breastfeeding"),
        ("'bottle', now(), NULL, NULL, NULL, 'formula'", "ck_meal_entries_bottle"),
        ("'bottle', now(), NULL, NULL, 0, 'formula'", "ck_meal_entries_bottle"),
        ("'bottle', now(), NULL, NULL, 100, NULL", "ck_meal_entries_bottle"),
        ("'bottle', now(), NULL, NULL, 100, 'juice'", "ck_meal_entries_bottle"),
        ("'bottle', now(), now() + interval '1 minute', NULL, 100, 'formula'", "ck_meal_entries_bottle"),
        ("'bottle', now(), NULL, 'left', 100, 'formula'", "ck_meal_entries_bottle"),
        ("'solids', now(), now() + interval '1 minute', NULL, NULL, NULL", "ck_meal_entries_solids"),
        ("'solids', now(), NULL, 'left', NULL, NULL", "ck_meal_entries_solids"),
        ("'solids', now(), NULL, NULL, 100, NULL", "ck_meal_entries_solids"),
        ("'solids', now(), NULL, NULL, NULL, 'formula'", "ck_meal_entries_solids"),
    ],
)
async def test_meal_entry_check_constraints(session, child, values, constraint):
    with pytest.raises(IntegrityError) as info:
        async with session.begin_nested():
            await session.execute(text(f"{_ENTRY} VALUES (:id, :child, {values})"), {"id": uuid.uuid4(), "child": child.id})
    assert constraint in str(info.value)


@pytest.mark.parametrize(
    "values",
    [
        "'breastfeeding', now(), now() + interval '1 minute', NULL, NULL, NULL",
        "'breastfeeding', now(), now() + interval '1 minute', 'both', NULL, NULL",
        "'bottle', now(), NULL, NULL, 1, 'expressed_breast_milk'",
        "'solids', now(), NULL, NULL, NULL, NULL",
    ],
)
async def test_valid_rows_pass_the_check_constraints(session, child, values):
    await session.execute(text(f"{_ENTRY} VALUES (:id, :child, {values})"), {"id": uuid.uuid4(), "child": child.id})


@pytest.mark.parametrize(
    ("amount", "unit", "constraint"),
    [(0, None, "ck_meal_items_amount"), (-1, "g", "ck_meal_items_amount"), (1, "kg", "ck_meal_items_unit")],
)
async def test_meal_item_check_constraints(session, child, real_user, amount, unit, constraint):
    meal, _ = await meals_service.create_meal(
        session, real_user.id, child.id, SolidsCreate(meal_type="solids", started_at=NOW, items=[{"name": "Banan"}])
    )
    with pytest.raises(IntegrityError) as info:
        async with session.begin_nested():
            await session.execute(
                text("INSERT INTO meal_items (id, meal_entry_id, food_id, amount, unit) VALUES (:id, :meal, :food, :amount, :unit)"),
                {"id": uuid.uuid4(), "meal": meal.id, "food": meal.items[0].food_id, "amount": amount, "unit": unit},
            )
    assert constraint in str(info.value)


async def test_food_key_is_unique_per_user(session, real_user):
    session.add(Food(user_id=real_user.id, name="Banan", normalized_name="banan"))
    await session.flush()
    with pytest.raises(IntegrityError) as info:
        async with session.begin_nested():
            session.add(Food(user_id=real_user.id, name="BANAN", normalized_name="banan"))
            await session.flush()
    assert "uq_foods_user_id_normalized_name" in str(info.value)


# --- concurrency (two real connections, committed data) --------------------------------


@pytest.fixture
async def committed_children(engine):
    """A user with two children, committed outside the rollback fixture; removed (cascade) afterwards."""
    maker = async_sessionmaker(engine, expire_on_commit=False)
    async with maker() as s:
        user = await identity_service.create_user(s, f"race-{uuid.uuid4().hex}@eksempel.no", PASSWORD)
        a = await children_service.create_child(s, user.id, ChildCreate(name="Emma", birth_date=date(2026, 3, 12)))
        b = await children_service.create_child(s, user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
        await s.commit()
    try:
        yield maker, user, a, b
    finally:
        async with maker() as s:
            await s.execute(delete(User).where(User.id == user.id))
            await s.commit()


async def _create_and_commit(maker, user_id, child_id, data):
    async with maker() as s:
        try:
            meal, created = await meals_service.create_meal(s, user_id, child_id, data)
            await s.commit()
            return ("created" if created else "replayed", meal)
        except (ApiError, IntegrityError) as exc:
            await s.rollback()
            return ("error", exc)


async def test_concurrent_retries_with_the_same_id_store_one_meal(committed_children):
    maker, user, a, _ = committed_children
    data = SolidsCreate(id=uuid.uuid4(), meal_type="solids", started_at=NOW - timedelta(hours=1), items=[{"name": "Banan"}])
    results = await asyncio.gather(*(_create_and_commit(maker, user.id, a.id, data) for _ in range(2)))
    assert sorted(r[0] for r in results) == ["created", "replayed"], results
    assert {r[1].id for r in results} == {data.id}
    assert results[0][1].items[0].food_id == results[1][1].items[0].food_id
    async with maker() as s:
        assert await count_meals(s, a.id) == 1
        assert await count(s, Food, Food.user_id == user.id) == 1


async def test_concurrent_creates_upsert_one_food(committed_children):
    """Two children of one user, so the child locks do not serialize them; the unique key does."""
    maker, user, a, b = committed_children

    def data(*names):
        return SolidsCreate(meal_type="solids", started_at=NOW - timedelta(hours=1), items=[{"name": n} for n in names])

    results = await asyncio.gather(
        _create_and_commit(maker, user.id, a.id, data("Banan", "Eple")),
        _create_and_commit(maker, user.id, b.id, data("eple", "BANAN")),
    )
    assert [r[0] for r in results] == ["created", "created"], results
    first, second = (r[1] for r in results)
    assert {i.food_id for i in first.items} == {i.food_id for i in second.items}
    async with maker() as s:
        assert await count(s, Food, Food.user_id == user.id) == 2
