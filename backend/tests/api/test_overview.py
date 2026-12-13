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
from app.modules.identity import service as identity_service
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
        "sleeps": [],
        "meals": [],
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


async def test_overview_reads_in_one_statement(session, child, add):
    await add(FROM + timedelta(hours=1), FROM + timedelta(hours=2))
    await add(FROM + timedelta(hours=3))
    statements: list[str] = []

    def record(conn, cursor, statement, *args):
        statements.append(statement)

    sync_engine = (await session.connection()).sync_engine
    event.listen(sync_engine, "before_cursor_execute", record)
    try:
        result = await overview_service.get_overview(session, child.id, FROM, TO)
    finally:
        event.remove(sync_engine, "before_cursor_execute", record)
    assert len([s for s in statements if s.lstrip().upper().startswith("SELECT")]) == 1, statements
    assert result.open_sleep is not None and len(result.sleeps) == 1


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
ALLOWED_SLICE_IMPORTS = {"app.modules.sleep.repository", "app.modules.sleep.schemas"}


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


def test_overview_reads_sleep_only_through_its_repository():
    files = sorted(OVERVIEW_DIR.glob("*.py"))
    assert files
    for path in files:
        for name in _imports(path):
            if not name.startswith("app.modules.") or _within(name, "app.modules.overview"):
                continue
            # `from app.modules.sleep import repository` yields both the package and the member.
            if name == "app.modules.sleep" or any(_within(name, a) for a in ALLOWED_SLICE_IMPORTS):
                continue
            pytest.fail(f"{path.name} imports {name}")
    service_imports = _imports(OVERVIEW_DIR / "service.py")
    assert "app.modules.sleep.repository" in service_imports
    # The sleep schemas module is used only for the SleepResponse read model.
    for path in files:
        schema_members = {n for n in _imports(path) if n.startswith("app.modules.sleep.schemas.")}
        assert schema_members <= {"app.modules.sleep.schemas.SleepResponse"}, (path.name, schema_members)
