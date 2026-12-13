"""The Food Catalog read: per-child stats derived at read time, nothing stored (Story 3.3, AD-11)."""

import uuid
from datetime import UTC, date, datetime, timedelta

import bcrypt
import pytest
from sqlalchemy import func, select

from app.modules.children import service as children_service
from app.modules.children.schemas import ChildCreate
from app.modules.identity import service as identity_service
from app.modules.meals import service as meals_service
from app.modules.meals.models import Food
from app.modules.meals.schemas import SolidsCreate

PASSWORD = "riktig-passord"
NOW = datetime(2026, 12, 13, 12, 0, tzinfo=UTC)
D1 = datetime(2026, 12, 1, tzinfo=UTC)
FOOD_KEYS = {"id", "name", "first_logged_at", "times_logged"}


def iso(value: datetime) -> str:
    return value.isoformat().replace("+00:00", "Z")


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


def foods_url(child_id) -> str:
    return f"/api/children/{child_id}/foods"


def solids(started_at: datetime, *names: str) -> dict:
    return {"meal_type": "solids", "started_at": iso(started_at), "items": [{"name": n} for n in names]}


async def log(c, child_id, body) -> dict:
    res = await c.post(f"/api/children/{child_id}/meals", json=body)
    assert res.status_code == 201, res.text
    return res.json()


async def catalog(c, child_id) -> list[dict]:
    res = await c.get(foods_url(child_id))
    assert res.status_code == 200, res.text
    return res.json()


def summary(foods: list[dict]) -> list[tuple[str, str, int]]:
    return [(f["name"], f["first_logged_at"], f["times_logged"]) for f in foods]


async def test_stats_are_derived_per_food_newest_first(signed_in, child):
    await log(signed_in, child.id, solids(D1 + timedelta(hours=8), "Banan"))
    await log(signed_in, child.id, solids(D1 + timedelta(days=2, hours=12), "banan"))
    await log(signed_in, child.id, solids(D1 + timedelta(days=1, hours=9), "Pære"))
    foods = await catalog(signed_in, child.id)
    assert all(set(f) == FOOD_KEYS for f in foods)
    assert summary(foods) == [
        ("Pære", "2026-12-02T09:00:00Z", 1),
        ("Banan", "2026-12-01T08:00:00Z", 2),
    ]


async def test_same_food_twice_in_one_meal_counts_twice(signed_in, child):
    meal = await log(signed_in, child.id, solids(D1, "Banan", "banan"))
    foods = await catalog(signed_in, child.id)
    assert summary(foods) == [("Banan", "2026-12-01T00:00:00Z", 2)]
    assert foods[0]["id"] == meal["items"][0]["food_id"]


async def test_equal_first_times_are_ordered_by_name_then_id(signed_in, child):
    await log(signed_in, child.id, solids(D1, "Pære", "eple", "Banan"))
    assert [f["name"] for f in await catalog(signed_in, child.id)] == ["Banan", "eple", "Pære"]


async def test_foods_are_per_child(signed_in, child, sibling):
    await log(signed_in, sibling.id, solids(D1, "Avokado"))
    await log(signed_in, child.id, solids(D1, "Banan"))
    assert [f["name"] for f in await catalog(signed_in, child.id)] == ["Banan"]
    assert [f["name"] for f in await catalog(signed_in, sibling.id)] == ["Avokado"]


async def test_sibling_items_do_not_change_the_stats(signed_in, child, sibling):
    await log(signed_in, sibling.id, solids(D1 - timedelta(days=5), "Banan", "Banan"))
    await log(signed_in, child.id, solids(D1, "Banan"))
    assert summary(await catalog(signed_in, child.id)) == [("Banan", "2026-12-01T00:00:00Z", 1)]


async def test_deleting_the_only_meal_of_a_food_hides_it_but_keeps_the_row(signed_in, child, session, real_user):
    await log(signed_in, child.id, solids(D1, "Banan"))
    await log(signed_in, child.id, solids(D1 + timedelta(days=1), "Banan", "Eple"))
    only = await log(signed_in, child.id, solids(D1 + timedelta(days=2), "Pære"))
    before = summary(await catalog(signed_in, child.id))
    res = await signed_in.delete(f"/api/children/{child.id}/meals/{only['id']}")
    assert res.status_code == 204
    after = summary(await catalog(signed_in, child.id))
    assert after == [row for row in before if row[0] != "Pære"]
    assert after == [("Eple", "2026-12-02T00:00:00Z", 1), ("Banan", "2026-12-01T00:00:00Z", 2)]
    kept = select(func.count()).select_from(Food).where(Food.user_id == real_user.id, Food.normalized_name == "pære")
    assert (await session.execute(kept)).scalar_one() == 1


async def test_bottles_and_breastfeeding_only_give_an_empty_catalog(signed_in, child):
    await log(signed_in, child.id, {"meal_type": "bottle", "started_at": iso(D1), "amount_ml": 120, "bottle_subtype": "formula"})
    await log(
        signed_in, child.id, {"meal_type": "breastfeeding", "started_at": iso(D1 + timedelta(hours=3)), "duration_minutes": 15}
    )
    assert await catalog(signed_in, child.id) == []


async def test_no_meals_is_an_empty_catalog(signed_in, child):
    assert await catalog(signed_in, child.id) == []


async def test_other_accounts_child_is_404(signed_in, session):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    theirs = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    await meals_service.create_meal(
        session, other.id, theirs.id, SolidsCreate(meal_type="solids", started_at=D1, items=[{"name": "Banan"}])
    )
    await session.commit()
    res = await signed_in.get(foods_url(theirs.id))
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"


async def test_unknown_child_is_404(signed_in):
    res = await signed_in.get(foods_url(uuid.uuid4()))
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"


async def test_no_session_is_401(client, child):
    res = await client.get(foods_url(child.id))
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


async def test_a_cross_site_read_is_not_refused(signed_in, child):
    res = await signed_in.get(foods_url(child.id), headers={"sec-fetch-site": "cross-site"})
    assert res.status_code == 200 and res.json() == []


async def test_the_route_is_documented_under_meals(client):
    spec = (await client.get("/api/openapi.json")).json()
    get = spec["paths"]["/api/children/{child_id}/foods"]["get"]
    assert get["tags"] == ["meals"]
    assert set(spec["components"]["schemas"]["FoodResponse"]["properties"]) == FOOD_KEYS
