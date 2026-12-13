"""POST /api/children/{child_id}/ai/meal-draft in Mock Mode (Story 4.2; AD-12, AD-14, AD-15, AD-20)."""

import asyncio
import logging
import uuid
from datetime import date

import httpx
import pytest

from app.core.config import Settings, get_settings
from app.core.ratelimit import ai_drafts_per_user
from app.modules.ai_draft.providers.mock import mock_draft
from app.modules.ai_draft.router import get_provider
from app.modules.ai_draft.schemas import GuardedDraft, MealDraft, ProviderInput
from app.modules.children import service as children_service
from app.modules.children.schemas import ChildCreate
from app.modules.identity import service as identity_service
from tests.unit.test_ai_guard import SENTENCES, _as_fixture

PASSWORD = "riktig-passord"
DESIGN_IDS = ("solids-design-08", "breastfeeding-design-14", "bottle-design-15")
DESIGN = [c for c in SENTENCES if c["id"] in DESIGN_IDS]


@pytest.fixture
def app(app):
    # Mock Mode regardless of a developer .env holding a real key.
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, openrouter_api_key=None)
    return app


async def _demo_child(client: httpx.AsyncClient) -> str:
    assert (await client.post("/api/auth/demo")).status_code == 200
    children = (await client.get("/api/children")).json()
    assert children[0]["name"] == "Emma"
    return children[0]["id"]


def _url(child_id: str) -> str:
    return f"/api/children/{child_id}/ai/meal-draft"


def _body(sentence: str, client_local_time: str = "12:00", meal_type: str | None = None) -> dict:
    return {"sentence": sentence, "meal_type": meal_type, "client_local_time": client_local_time}


async def test_health_reports_mock_mode(client):
    assert (await client.get("/api/health")).json()["ai_mode"] == "mock"


@pytest.mark.parametrize("case", DESIGN, ids=[c["id"] for c in DESIGN])
async def test_design_sentences_for_the_demo_child(client, case):
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=_body(case["sentence"], case["client_local_time"], case["meal_type_hint"]))
    assert res.status_code == 200, res.text
    body = res.json()
    assert set(body) == {"status", "draft", "missing", "question_ignored"}
    assert _as_fixture(GuardedDraft.model_validate(body)) == case["expected"]


async def test_question_is_declined(client):
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=_body("Bør jeg gi mer morsmelkerstatning?", meal_type="bottle"))
    assert res.status_code == 200
    assert GuardedDraft.model_validate(res.json()) == GuardedDraft(status="declined")


async def test_provider_sees_the_redacted_sentence_only(app, client):
    seen: list[ProviderInput] = []

    class Spy:
        async def draft(self, request: ProviderInput) -> MealDraft | None:
            seen.append(request)
            return mock_draft(request.sentence, request.meal_type_hint)

    app.dependency_overrides[get_provider] = lambda: Spy()
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=_body("Emmas flaske: 120 ml morsmelk", "08:00"))
    assert res.status_code == 200 and res.json()["draft"]["amount_ml"] == 120
    (request,) = seen
    assert request.model_dump() == {
        "sentence": "barnet flaske: 120 ml morsmelk",
        "meal_type_hint": None,
        "client_local_time": "08:00",
    }
    assert child_id not in request.model_dump_json()


async def test_failing_provider_falls_back_with_200(app, client):
    class Failing:
        async def draft(self, request: ProviderInput) -> MealDraft | None:
            raise ConnectionError("down")

    app.dependency_overrides[get_provider] = lambda: Failing()
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=_body("Ga 150 ml morsmelk"))
    assert res.status_code == 200
    assert GuardedDraft.model_validate(res.json()) == GuardedDraft.fallback()


async def test_nothing_about_the_sentence_is_logged(client, caplog):
    caplog.set_level(logging.DEBUG)
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=_body("Emma spiste 77 g sjokoladepudding og havregrøt"))
    assert res.status_code == 200
    logged = " ".join(r.getMessage() for r in caplog.records)
    assert "sjokoladepudding" not in logged and "havregrøt" not in logged and "Emma" not in logged
    assert "/api/children/{child_id}/ai/meal-draft" in logged


async def test_requires_sign_in(client):
    res = await client.post(_url(str(uuid.uuid4())), json=_body("Ammet"))
    assert res.status_code == 401 and res.json()["error"]["code"] == "unauthorized"


async def test_other_accounts_child_and_unknown_id_are_not_found(client, session):
    other = await identity_service.create_user(session, "kari@eksempel.no", PASSWORD)
    child = await children_service.create_child(session, other.id, ChildCreate(name="Annen", birth_date=date(2026, 1, 1)))
    await session.commit()
    await _demo_child(client)
    for child_id in (str(child.id), str(uuid.uuid4())):
        res = await client.post(_url(child_id), json=_body("Ammet i ti minutter"))
        assert res.status_code == 404 and res.json()["error"]["code"] == "not_found"


async def test_cross_site_request_is_refused(client):
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=_body("Ammet"), headers={"Sec-Fetch-Site": "cross-site"})
    assert res.status_code == 403 and res.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"sentence": "  ", "client_local_time": "12:00"}, "sentence"),
        ({"sentence": "x" * 501, "client_local_time": "12:00"}, "sentence"),
        ({"sentence": "Ammet", "client_local_time": "25:00"}, "client_local_time"),
        ({"sentence": "Ammet"}, "client_local_time"),
        ({"sentence": "Ammet", "client_local_time": "12:00", "meal_type": "snack"}, "meal_type"),
        ({"sentence": "Ammet", "client_local_time": "12:00", "child_id": "x"}, "child_id"),
    ],
)
async def test_invalid_body_is_422(client, payload, field):
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=payload)
    assert res.status_code == 422
    error = res.json()["error"]
    assert error["code"] == "validation_error" and field in error["fields"]


async def test_demo_visitors_share_one_ai_bucket(app, client, session):
    child_id = await _demo_child(client)
    for _ in range(ai_drafts_per_user.limit):
        assert (await client.post(_url(child_id), json=_body("Ammet i ti minutter"))).status_code == 200

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as visitor:
        other_child_id = await _demo_child(visitor)
        res = await visitor.post(_url(other_child_id), json=_body("Ammet i ti minutter"))
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "rate_limited" and int(res.headers["Retry-After"]) > 0

    # A real account has its own bucket.
    await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)
    await session.commit()
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as parent:
        assert (await parent.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})).status_code == 200
        created = await parent.post("/api/children", json={"name": "Ola", "birth_date": "2026-01-01"})
        res = await parent.post(_url(created.json()["id"]), json=_body("Ammet i ti minutter"))
    assert res.status_code == 200


@pytest.fixture
async def parent(client, session):
    """A real account signed in on `client`."""
    await identity_service.create_user(session, "ola@eksempel.no", PASSWORD)
    await session.commit()
    res = await client.post("/api/auth/login", json={"email": "ola@eksempel.no", "password": PASSWORD})
    assert res.status_code == 200
    return client


async def _create_child(client: httpx.AsyncClient, **fields) -> str:
    res = await client.post("/api/children", json={"birth_date": "2026-01-01", **fields})
    assert res.status_code == 201, res.text
    return res.json()["id"]


async def test_the_limit_is_per_user_across_children(parent):
    first = await _create_child(parent, name="Ola")
    second = await _create_child(parent, name="Kari")
    for _ in range(ai_drafts_per_user.limit):
        assert (await parent.post(_url(first), json=_body("Ammet i ti minutter"))).status_code == 200
    res = await parent.post(_url(second), json=_body("Ammet i ti minutter"))
    assert res.status_code == 429 and res.json()["error"]["code"] == "rate_limited"


async def test_name_and_nickname_are_redacted_at_the_endpoint(app, parent):
    seen: list[ProviderInput] = []

    class Spy:
        async def draft(self, request: ProviderInput) -> MealDraft | None:
            seen.append(request)
            return None

    app.dependency_overrides[get_provider] = lambda: Spy()
    child_id = await _create_child(parent, name="Anne-Marie", nickname="Pusen")
    res = await parent.post(_url(child_id), json=_body("Pusen og Anne Marie fikk 90 ml, pusens flaske"))
    assert res.status_code == 200
    (request,) = seen
    assert request.sentence == "barnet og barnet fikk 90 ml, barnet flaske"


async def test_the_router_applies_the_configured_timeout(app, client):
    class Slow:
        async def draft(self, request: ProviderInput) -> MealDraft | None:
            await asyncio.sleep(5)
            return MealDraft(meal_type="bottle", amount_ml=150)

    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, openrouter_api_key=None, ai_timeout_seconds=0.05
    )
    app.dependency_overrides[get_provider] = lambda: Slow()
    child_id = await _demo_child(client)
    res = await client.post(_url(child_id), json=_body("Ga 150 ml morsmelk"))
    assert res.status_code == 200
    assert GuardedDraft.model_validate(res.json()) == GuardedDraft.fallback()


def test_the_published_draft_schema_marks_every_response_field_required(app):
    schemas = app.openapi()["components"]["schemas"]
    for name in ("GuardedDraft", "MealDraft", "DraftItem"):
        assert set(schemas[name]["required"]) == set(schemas[name]["properties"]), name


async def test_with_a_key_the_openrouter_provider_drafts_through_the_guard(app, client):
    from tests.unit.test_ai_openrouter import FakeOpenRouter

    fake = FakeOpenRouter({"meal_type": "bottle", "time": "15:00", "amount_ml": 150, "side": "left"})
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, openrouter_api_key="sk-test")
    app.dependency_overrides[get_provider] = lambda: fake.provider()
    child_id = await _demo_child(client)
    assert (await client.get("/api/health")).json()["ai_mode"] == "openrouter"
    res = await client.post(_url(child_id), json=_body("Ga Emma 150 ml morsmelk klokka tre", "16:00"))
    assert res.status_code == 200
    data = res.json()
    # The invented side is dropped; the stated subtype stays missing because the model left it out.
    assert data["status"] == "ok"
    assert data["draft"] == {
        "meal_type": "bottle", "time": "15:00", "duration_minutes": None, "side": None,
        "amount_ml": 150, "bottle_subtype": None, "items": [],
    }
    assert "bottle_subtype" in data["missing"]
    (body,) = fake.bodies
    assert "Emma" not in str(body) and "barnet" in body["messages"][1]["content"]
