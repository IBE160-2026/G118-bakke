"""The shared overview read: GET /api/children/{child_id}/overview?from=&to= (Story 2.2, AD-25)."""

import ast
import uuid
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import bcrypt
import pytest
from sqlalchemy import event

from app.modules.children import service as children_service
from app.modules.children.schemas import ChildCreate
from app.modules.diapers import service as diapers_service
from app.modules.diapers.schemas import DiaperCreate
from app.modules.identity import service as identity_service
from app.modules.meals import service as meals_service
from app.modules.meals.schemas import BottleCreate, BreastfeedingCreate, SolidsCreate
from app.modules.overview import service as overview_service
from app.modules.sleep.models import SleepEntry

PASSWORD = "riktig-passord"
# The week Monday 7 – Sunday 13 December 2026 in Europe/Oslo (+01:00), as the client sends it.
FROM = datetime(2026, 12, 6, 23, 0, tzinfo=UTC)
TO = datetime(2026, 12, 13, 23, 0, tzinfo=UTC)
WEEK = {"from": "2026-12-07T00:00:00+01:00", "to": "2026-12-14T00:00:00+01:00"}


def iso(value: datetime) -> str:
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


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
async def signed_in(client, real_user):
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    return client


@pytest.fixture
def url(child):
    return f"/api/children/{child.id}/overview"


@pytest.fixture
def add(session, child):
    async def _add(started_at: datetime, ended_at: datetime | None = None, quality: str = "not_rated", child_id=None):
        entry = SleepEntry(
            id=uuid.uuid4(), child_id=child_id or child.id, started_at=started_at, ended_at=ended_at, quality=quality
        )
        session.add(entry)
        await session.commit()
        return entry

    return _add


async def get(c, url, **params):
    return await c.get(url, params=params or WEEK)


# --- happy paths ------------------------------------------------------------------------


async def test_empty_child(signed_in, url):
    res = await get(signed_in, url)
    assert res.status_code == 200, res.text
    assert res.json() == {
        "open_sleep": None,
        "last_sleep_ended_at": None,
        "last_meal_started_at": None,
        "last_diaper_changed_at": None,
        "sleeps": [],
        "meals": [],
        "diapers": [],
    }


async def test_window_is_from_inclusive_to_exclusive(signed_in, url, add):
    await add(FROM - timedelta(hours=3), FROM - timedelta(hours=2))  # before from
    at_from = await add(FROM, FROM + timedelta(hours=1))
    inside = await add(FROM + timedelta(days=2), FROM + timedelta(days=2, minutes=45), quality="calm")
    last = await add(TO - timedelta(minutes=1), TO + timedelta(hours=1))  # starts inside, ends after to
    await add(TO + timedelta(hours=2), TO + timedelta(hours=3))  # after to (exactly at to: next test)

    body = (await get(signed_in, url)).json()
    assert [s["id"] for s in body["sleeps"]] == [str(at_from.id), str(inside.id), str(last.id)]
    assert body["sleeps"][1] == {
        "id": str(inside.id),
        "started_at": iso(inside.started_at),
        "ended_at": iso(inside.ended_at),
        "quality": "calm",
        "duration_minutes": 45,
    }
    # last_sleep_ended_at ignores the window: the sleep after `to` ended latest.
    assert body["last_sleep_ended_at"] == iso(TO + timedelta(hours=3))


async def test_a_sleep_starting_exactly_at_to_is_excluded(signed_in, url, add):
    await add(TO, TO + timedelta(hours=1))
    body = (await get(signed_in, url)).json()
    assert body["sleeps"] == []
    assert body["last_sleep_ended_at"] == iso(TO + timedelta(hours=1))


async def test_cross_midnight_sleep_is_listed_once_with_its_full_duration(signed_in, url, add):
    s = await add(datetime(2026, 12, 12, 21, 40, tzinfo=UTC), datetime(2026, 12, 13, 2, 15, tzinfo=UTC))
    body = (await get(signed_in, url)).json()
    assert [x["id"] for x in body["sleeps"]] == [str(s.id)]
    assert body["sleeps"][0]["duration_minutes"] == 275
    assert body["sleeps"][0]["started_at"] == "2026-12-12T21:40:00Z"


@pytest.mark.parametrize("offset", [timedelta(days=-3), timedelta(days=3)], ids=["outside", "inside"])
async def test_open_sleep_is_only_in_open_sleep(signed_in, url, add, offset):
    done = await add(FROM + offset - timedelta(hours=3), FROM + offset - timedelta(hours=2))
    running = await add(FROM + offset)
    body = (await get(signed_in, url)).json()
    assert body["open_sleep"]["id"] == str(running.id)
    assert body["open_sleep"]["ended_at"] is None and body["open_sleep"]["duration_minutes"] is None
    assert str(running.id) not in [s["id"] for s in body["sleeps"]]
    assert body["last_sleep_ended_at"] == iso(done.ended_at)


async def test_last_ended_is_set_when_the_latest_sleep_is_before_the_window(signed_in, url, add):
    await add(FROM - timedelta(days=10), FROM - timedelta(days=10) + timedelta(hours=1))
    latest = await add(FROM - timedelta(days=2), FROM - timedelta(days=2) + timedelta(hours=2))
    body = (await get(signed_in, url)).json()
    assert body["sleeps"] == [] and body["open_sleep"] is None
    assert body["last_sleep_ended_at"] == iso(latest.ended_at)


async def test_sleeps_are_ordered_by_start_then_id(signed_in, url, add):
    b = await add(FROM + timedelta(hours=5), FROM + timedelta(hours=6))
    a = await add(FROM + timedelta(hours=1), FROM + timedelta(hours=2))
    body = (await get(signed_in, url)).json()
    assert [s["id"] for s in body["sleeps"]] == [str(a.id), str(b.id)]


async def test_other_children_are_not_mixed_in(signed_in, url, add, session, real_user):
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    await add(FROM + timedelta(hours=1), FROM + timedelta(hours=2), child_id=sibling.id)
    await add(FROM + timedelta(hours=3), child_id=sibling.id)
    body = (await get(signed_in, url)).json()
    assert body["sleeps"] == [] and body["open_sleep"] is None and body["last_sleep_ended_at"] is None


async def test_dst_weeks_are_accepted_as_sent(signed_in, url, add):
    # Week containing 29 March 2026 (167 h) and 25 October 2026 (169 h), local midnights in Oslo.
    spring = {"from": "2026-03-23T00:00:00+01:00", "to": "2026-03-30T00:00:00+02:00"}
    autumn = {"from": "2026-10-19T00:00:00+02:00", "to": "2026-10-26T00:00:00+01:00"}
    # Spring: `to` is 22:00Z; a sleep starting exactly then is out only because `to` is honoured as sent.
    edge = await add(datetime(2026, 3, 29, 21, 59, tzinfo=UTC), datetime(2026, 3, 29, 22, 0, tzinfo=UTC))
    await add(datetime(2026, 3, 29, 22, 0, tzinfo=UTC), datetime(2026, 3, 29, 23, 0, tzinfo=UTC))
    res = await signed_in.get(url, params=spring)
    assert res.status_code == 200, res.text
    assert [s["id"] for s in res.json()["sleeps"]] == [str(edge.id)]
    # Autumn: `to` is 23:00Z; a sleep at 22:30Z (local 23:30) is inside the 169 h window.
    late = await add(datetime(2026, 10, 25, 22, 30, tzinfo=UTC), datetime(2026, 10, 25, 22, 50, tzinfo=UTC))
    res = await signed_in.get(url, params=autumn)
    assert res.status_code == 200, res.text
    assert [s["id"] for s in res.json()["sleeps"]] == [str(late.id)]


async def test_overview_reads_each_slice_in_one_statement(session, child, add):
    await add(FROM + timedelta(hours=1), FROM + timedelta(hours=2))
    await add(FROM + timedelta(hours=3))
    meal, _ = await meals_service.create_meal(
        session, child.user_id, child.id,
        SolidsCreate(meal_type="solids", started_at=FROM + timedelta(hours=4), items=[{"name": "Banan"}, {"name": "Eple"}]),
    )
    diaper, _ = await diapers_service.create_diaper(
        session, child.id, DiaperCreate(changed_at=FROM + timedelta(hours=5), kind="wet")
    )
    statements: list[str] = []

    def record(conn, cursor, statement, *args):
        statements.append(statement)

    sync_engine = (await session.connection()).sync_engine
    event.listen(sync_engine, "before_cursor_execute", record)
    try:
        result = await overview_service.get_overview(session, child.id, FROM, TO)
    finally:
        event.remove(sync_engine, "before_cursor_execute", record)
    selects = [s for s in statements if s.lstrip().upper().startswith("SELECT")]
    assert len(selects) == 3, statements
    # One statement per slice: one snapshot each (AD-25).
    assert len([s for s in selects if "sleep_entries" in s]) == 1
    assert len([s for s in selects if "meal_entries" in s]) == 1
    assert len([s for s in selects if "diaper_entries" in s]) == 1
    assert [d.id for d in result.diapers] == [diaper.id]
    assert result.open_sleep is not None and len(result.sleeps) == 1
    assert [m.id for m in result.meals] == [meal.id] and len(result.meals[0].items) == 2


# --- meals -----------------------------------------------------------------------------------


@pytest.fixture
def add_meal(session, child):
    async def _add(data, child_id=None):
        meal, created = await meals_service.create_meal(session, child.user_id, child_id or child.id, data)
        assert created
        await session.commit()
        return meal

    return _add


def solids(started_at: datetime, *names: str) -> SolidsCreate:
    return SolidsCreate(meal_type="solids", started_at=started_at, items=[{"name": n} for n in names])


async def test_meals_in_the_window_and_the_latest_start(signed_in, url, add_meal, monkeypatch):
    monkeypatch.setattr(meals_service, "now", lambda: TO + timedelta(days=30))
    before = await add_meal(solids(FROM - timedelta(days=2), "Banan"))
    at_from = await add_meal(
        BreastfeedingCreate(meal_type="breastfeeding", started_at=FROM, duration_minutes=15, side="left")
    )
    inside = await add_meal(solids(FROM + timedelta(days=1), "banan", "Eple", "eple"))
    bottle = await add_meal(
        BottleCreate(meal_type="bottle", started_at=TO - timedelta(minutes=1), amount_ml=120, bottle_subtype="formula")
    )
    after = await add_meal(solids(TO, "Gulrot"))  # exactly at `to`: excluded

    body = (await get(signed_in, url)).json()
    assert [m["id"] for m in body["meals"]] == [str(at_from.id), str(inside.id), str(bottle.id)]
    assert body["last_meal_started_at"] == iso(after.started_at)
    assert body["meals"][0] == {
        "id": str(at_from.id),
        "meal_type": "breastfeeding",
        "started_at": iso(FROM),
        "ended_at": iso(FROM + timedelta(minutes=15)),
        "duration_minutes": 15,
        "side": "left",
        "amount_ml": None,
        "bottle_subtype": None,
        "items": [],
    }
    assert body["meals"][2]["amount_ml"] == 120 and body["meals"][2]["bottle_subtype"] == "formula"
    assert body["meals"][2]["ended_at"] is None and body["meals"][2]["duration_minutes"] is None
    items = body["meals"][1]["items"]
    # "banan" is the same food as the earlier "Banan", which was first; "Eple" is new here, the second "eple" is not.
    assert [(i["name"], i["first_for_child"]) for i in items] == [("Banan", False), ("Eple", True), ("Eple", False)]
    assert items[0]["food_id"] == str(before.items[0].food_id)
    assert items[1]["food_id"] == items[2]["food_id"]
    assert set(items[0]) == {"id", "food_id", "name", "amount", "unit", "first_for_child"}


async def test_latest_meal_before_the_window(signed_in, url, add_meal):
    latest = await add_meal(solids(FROM - timedelta(days=1), "Banan"))
    await add_meal(solids(FROM - timedelta(days=3), "Eple"))
    body = (await get(signed_in, url)).json()
    assert body["meals"] == [] and body["last_meal_started_at"] == iso(latest.started_at)


async def test_first_for_child_is_per_child(signed_in, url, add_meal, session, real_user):
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    await add_meal(solids(FROM - timedelta(days=5), "Banan"), child_id=sibling.id)
    await add_meal(solids(FROM + timedelta(hours=1), "Banan"))
    body = (await get(signed_in, url)).json()
    # One catalog per user, but the sibling's earlier banana does not count for this child.
    assert [i["first_for_child"] for i in body["meals"][0]["items"]] == [True]
    assert body["last_meal_started_at"] == iso(FROM + timedelta(hours=1))


async def test_meals_of_other_children_are_not_mixed_in(signed_in, url, add_meal, session, real_user):
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    await add_meal(solids(FROM + timedelta(hours=1), "Banan"), child_id=sibling.id)
    body = (await get(signed_in, url)).json()
    assert body["meals"] == [] and body["last_meal_started_at"] is None


async def test_meals_are_ordered_by_start_then_id(signed_in, url, add_meal):
    b = await add_meal(solids(FROM + timedelta(hours=5), "Banan"))
    a = await add_meal(solids(FROM + timedelta(hours=1), "Eple"))
    body = (await get(signed_in, url)).json()
    assert [m["id"] for m in body["meals"]] == [str(a.id), str(b.id)]


async def test_meals_with_the_same_start_tie_break_on_id(signed_in, url, add_meal, session, child):
    started = FROM + timedelta(hours=2)
    ids = sorted([uuid.uuid4(), uuid.uuid4()])
    # Eple and Gulrot were tasted before the window, so only the shared food can be first here.
    await add_meal(solids(FROM - timedelta(days=1), "Eple", "Gulrot"))
    # Insert the higher id first, so neither insert order nor item ids decide the answer.
    high = await add_meal(SolidsCreate(id=ids[1], meal_type="solids", started_at=started, items=[{"name": "Banan"}, {"name": "Gulrot"}]))
    low = await add_meal(SolidsCreate(id=ids[0], meal_type="solids", started_at=started, items=[{"name": "Eple"}, {"name": "banan"}]))

    body = (await get(signed_in, url)).json()
    assert [m["id"] for m in body["meals"]] == [str(low.id), str(high.id)]
    low_items, high_items = body["meals"][0]["items"], body["meals"][1]["items"]
    assert [i["id"] for i in low_items] == [str(i.id) for i in low.items]
    assert [i["id"] for i in high_items] == [str(i.id) for i in high.items]
    assert [i["name"] for i in low_items] == ["Eple", "Banan"] and [i["name"] for i in high_items] == ["Banan", "Gulrot"]
    # The shared food (Banan) is first in the lower-id meal, though it was logged later.
    assert low_items[1]["food_id"] == high_items[0]["food_id"]
    assert [i["first_for_child"] for i in low_items] == [False, True]
    assert [i["first_for_child"] for i in high_items] == [False, False]


# --- diapers ---------------------------------------------------------------------------------


@pytest.fixture
def add_diaper(session, child, monkeypatch):
    monkeypatch.setattr(diapers_service, "now", lambda: TO + timedelta(days=30))

    async def _add(changed_at: datetime, kind: str = "wet", child_id=None, **kw):
        entry, created = await diapers_service.create_diaper(
            session, child_id or child.id, DiaperCreate(changed_at=changed_at, kind=kind, **kw)
        )
        assert created
        await session.commit()
        return entry

    return _add


async def test_diapers_in_the_window_and_the_latest_change(signed_in, url, add_diaper):
    await add_diaper(FROM - timedelta(minutes=1))  # before from
    at_from = await add_diaper(FROM, "dirty", colour="brown", consistency="soft", comment="Etter grøt")
    inside = await add_diaper(FROM + timedelta(days=3), "both", colour="yellow", consistency="runny")
    await add_diaper(TO)  # exactly at to: excluded
    await add_diaper(TO + timedelta(days=2))  # after the window, the latest change

    body = (await get(signed_in, url)).json()
    assert [d["id"] for d in body["diapers"]] == [str(at_from.id), str(inside.id)]
    assert body["diapers"][0] == {
        "id": str(at_from.id),
        "child_id": str(at_from.child_id),
        "changed_at": iso(FROM),
        "kind": "dirty",
        "colour": "brown",
        "consistency": "soft",
        "comment": "Etter grøt",
    }
    # last_diaper_changed_at ignores the window.
    assert body["last_diaper_changed_at"] == iso(TO + timedelta(days=2))


async def test_latest_diaper_before_the_window(signed_in, url, add_diaper):
    await add_diaper(FROM - timedelta(days=10))
    body = (await get(signed_in, url)).json()
    assert body["diapers"] == [] and body["last_diaper_changed_at"] == iso(FROM - timedelta(days=10))


async def test_diapers_are_ordered_by_time_then_id(signed_in, url, add_diaper):
    at = FROM + timedelta(hours=8)
    ids = sorted([uuid.uuid4(), uuid.uuid4()])
    later = await add_diaper(at + timedelta(minutes=1))
    high = await add_diaper(at, id=ids[1])
    low = await add_diaper(at, id=ids[0])
    body = (await get(signed_in, url)).json()
    assert [d["id"] for d in body["diapers"]] == [str(low.id), str(high.id), str(later.id)]


async def test_diapers_of_other_children_are_not_mixed_in(signed_in, url, add_diaper, session, real_user):
    sibling = await children_service.create_child(session, real_user.id, ChildCreate(name="Ola", birth_date=date(2025, 1, 1)))
    await session.commit()
    await add_diaper(FROM + timedelta(hours=1), child_id=sibling.id)
    body = (await get(signed_in, url)).json()
    assert body["diapers"] == [] and body["last_diaper_changed_at"] is None


# --- bad windows --------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("params", "field"),
    [
        ({"from": WEEK["from"], "to": WEEK["from"]}, "to"),
        ({"from": WEEK["to"], "to": WEEK["from"]}, "to"),
        ({"from": "2026-12-07T00:00:00Z", "to": "2027-02-07T00:00:01Z"}, "to"),
        ({"from": "2026-12-07T00:00:00", "to": WEEK["to"]}, "from"),
        ({"from": WEEK["from"], "to": "2026-12-14T00:00:00"}, "to"),
        ({"to": WEEK["to"]}, "from"),
        ({"from": WEEK["from"]}, "to"),
        ({"from": "i går", "to": WEEK["to"]}, "from"),
        ({"from": WEEK["from"], "to": "1765062000"}, "to"),
        ({"from": ".5", "to": WEEK["to"]}, "from"),
        ({"from": "2026-12-07", "to": WEEK["to"]}, "from"),
        ({"from": "0001-01-01T00:00:00+01:00", "to": WEEK["to"]}, "from"),
        ({"from": WEEK["from"], "to": "9999-12-31T23:59:59-01:00"}, "to"),
    ],
    ids=[
        "to-equals-from",
        "to-before-from",
        "over-62-days",
        "naive-from",
        "naive-to",
        "missing-from",
        "missing-to",
        "garbage",
        "unix-number",
        "leading-dot-number",
        "date-only",
        "out-of-range-from",
        "out-of-range-to",
    ],
)
async def test_bad_window_is_422(signed_in, url, params, field):
    res = await signed_in.get(url, params=params)
    assert res.status_code == 422, res.text
    error = res.json()["error"]
    assert error["code"] == "validation_error"
    assert field in error["fields"], error


async def test_no_query_at_all_is_422(signed_in, url):
    res = await signed_in.get(url)
    assert res.status_code == 422
    assert set(res.json()["error"]["fields"]) == {"from", "to"}


async def test_exactly_62_days_is_allowed(signed_in, url):
    res = await signed_in.get(url, params={"from": "2026-12-07T00:00:00Z", "to": "2027-02-07T00:00:00Z"})
    assert res.status_code == 200, res.text


# --- access ---------------------------------------------------------------------------------


@pytest.mark.parametrize("params", [WEEK, {}, {"from": "x", "to": "y"}], ids=["valid", "none", "garbage"])
async def test_other_accounts_child_is_404_whatever_the_query(client, session, child, params):
    await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    await session.commit()
    assert (await client.post("/api/auth/login", json={"email": "kari@eksempel.no", "password": PASSWORD})).status_code == 200
    res = await client.get(f"/api/children/{child.id}/overview", params=params)
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "not_found"


async def test_unknown_child_is_404(signed_in):
    res = await signed_in.get(f"/api/children/{uuid.uuid4()}/overview", params=WEEK)
    assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"


async def test_no_session_is_401(client, url):
    res = await client.get(url, params=WEEK)
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


async def test_a_cross_site_get_is_not_refused(signed_in, url):
    res = await signed_in.get(url, params=WEEK, headers={"sec-fetch-site": "cross-site"})
    assert res.status_code == 200


# --- slice boundary -----------------------------------------------------------------------------

OVERVIEW_DIR = Path(__file__).resolve().parents[2] / "app" / "modules" / "overview"
ALLOWED_SLICE_IMPORTS = {
    "app.modules.sleep.repository",
    "app.modules.sleep.schemas",
    "app.modules.meals.repository",
    "app.modules.meals.schemas",
    "app.modules.diapers.repository",
    "app.modules.diapers.schemas",
}


def _within(name: str, module: str) -> bool:
    return name == module or name.startswith(module + ".")


def _imports(path: Path) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            names.add(node.module)
            names.update(f"{node.module}.{alias.name}" for alias in node.names)
    return names


def test_overview_reads_sleep_and_meals_only_through_their_repositories():
    files = sorted(OVERVIEW_DIR.glob("*.py"))
    assert files
    for path in files:
        for name in _imports(path):
            if not name.startswith("app.modules.") or _within(name, "app.modules.overview"):
                continue
            # `from app.modules.sleep import repository` yields both the package and the member.
            if name in {"app.modules.sleep", "app.modules.meals", "app.modules.diapers"} or any(_within(name, a) for a in ALLOWED_SLICE_IMPORTS):
                continue
            pytest.fail(f"{path.name} imports {name}")
    service_imports = _imports(OVERVIEW_DIR / "service.py")
    assert "app.modules.sleep.repository" in service_imports
    assert "app.modules.meals.repository" in service_imports
    assert "app.modules.diapers.repository" in service_imports
    # The schemas modules are used only for the read models.
    for path in files:
        schema_members = {
            n
            for n in _imports(path)
            if n.startswith(("app.modules.sleep.schemas.", "app.modules.meals.schemas.", "app.modules.diapers.schemas."))
        }
        assert schema_members <= {
            "app.modules.sleep.schemas.SleepResponse",
            "app.modules.meals.schemas.MealResponse",
            "app.modules.diapers.schemas.DiaperResponse",
        }, (
            path.name,
            schema_members,
        )
