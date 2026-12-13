"""The stateless AI Draft service and the MockProvider (AD-12, AD-14, AD-15, AD-22): no DB, no network."""

import ast
import asyncio
import logging
import socket
import subprocess
import sys
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.modules.ai_draft.providers import MockProvider, select_provider
from app.modules.ai_draft.providers.openrouter import OpenRouterProvider
from app.modules.ai_draft.providers.mock import mock_draft
from app.modules.ai_draft.schemas import DraftRequest, GuardedDraft, MealDraft, ProviderInput
from app.modules.ai_draft.service import create_meal_draft, redact_child_names
from tests.unit.test_ai_guard import AMBIGUOUS, GUARDRAIL, SENTENCES, _as_fixture, _ids, assert_traceable

BACKEND = Path(__file__).resolve().parents[2]
SLICE = BACKEND / "app" / "modules" / "ai_draft"


class SpyProvider:
    """Records what a provider is given and answers like the mock."""

    def __init__(self) -> None:
        self.requests: list[ProviderInput] = []

    async def draft(self, request: ProviderInput) -> MealDraft | None:
        self.requests.append(request)
        return mock_draft(request.sentence, request.meal_type_hint)


class FailingProvider:
    async def draft(self, request: ProviderInput) -> MealDraft | None:
        raise RuntimeError(f"upstream echoed {request.sentence}")


class SlowProvider:
    async def draft(self, request: ProviderInput) -> MealDraft | None:
        await asyncio.sleep(5)
        return MealDraft(meal_type="bottle", amount_ml=150)


def _request(sentence: str, meal_type=None, client_local_time="12:00") -> DraftRequest:
    return DraftRequest(sentence=sentence, meal_type=meal_type, client_local_time=client_local_time)


async def _draft(body: DraftRequest, provider=None, *, name="Emma", nickname=None, timeout=10.0) -> GuardedDraft:
    return await create_meal_draft(
        body, child_name=name, child_nickname=nickname, provider=provider or MockProvider(), timeout_seconds=timeout
    )


# --- Redaction (AD-15) -----------------------------------------------------


@pytest.mark.parametrize(
    ("sentence", "names", "expected"),
    [
        ("Emma spiste banan", ["Emma"], "barnet spiste banan"),
        ("emma og EMMA", ["Emma"], "barnet og barnet"),
        ("Emmas grøt", ["Emma"], "barnet grøt"),
        ("Emma's grøt", ["Emma"], "barnet grøt"),
        ("Emma’s grøt", ["Emma"], "barnet grøt"),
        ("Jonas' flaske til Jonas", ["Jonas"], "barnet flaske til barnet"),
        ("Emmaline og Gjemma spiste", ["Emma"], "Emmaline og Gjemma spiste"),
        ("Emmasofie spiste", ["Emma"], "Emmasofie spiste"),
        ("Lille-Emma spiste", ["Emma"], "Lille-barnet spiste"),
        ("Pæra spiste en halv pære", ["Emma", "Pæra"], "barnet spiste en halv pære"),
        ("emma  sofie spiste, Emma sov", ["Emma Sofie", "Emma"], "barnet spiste, barnet sov"),
        ("Emma Sofie spiste", ["Emma   Sofie"], "barnet spiste"),
        ("Åse spiste", ["Åse"], "barnet spiste"),
        ("Åse spiste", ["Åse"], "barnet spiste"),
        ("Ola (O.J.) spiste", ["O.J."], "Ola (barnet) spiste"),
        ("Emma spiste", ["Emma", None, "", "   ", "-"], "barnet spiste"),
        ("Anne Marie og anne-marie og Anne  -  Marie spiste", ["Anne-Marie"], "barnet og barnet og barnet spiste"),
        ("Anne-Marie spiste", ["Anne Marie"], "barnet spiste"),
    ],
)
def test_redaction(sentence: str, names: list[str | None], expected: str):
    assert redact_child_names(sentence, names) == expected


async def test_provider_gets_only_the_redacted_sentence_hint_and_local_time():
    spy = SpyProvider()
    result = await _draft(_request("Emmas flaske: Emma fikk 150 ml morsmelk", "bottle", "16:00"), spy, nickname="Pusen")
    assert set(ProviderInput.model_fields) == {"sentence", "meal_type_hint", "client_local_time"}
    (sent,) = spy.requests
    assert sent.model_dump() == {
        "sentence": "barnet flaske: barnet fikk 150 ml morsmelk",
        "meal_type_hint": "bottle",
        "client_local_time": "16:00",
    }
    assert result.status == "ok" and result.draft.amount_ml == 150


def test_provider_input_refuses_extra_fields():
    with pytest.raises(ValidationError):
        ProviderInput(sentence="x", client_local_time="12:00", child_id="1")  # type: ignore[call-arg]


async def test_a_nickname_that_is_a_food_never_becomes_an_item():
    result = await _draft(_request("Pæra spiste 2 ss grøt"), name="Emma", nickname="Pæra")
    assert [item.name for item in result.draft.items] == ["grøt"]


# --- Request contract ------------------------------------------------------


@pytest.mark.parametrize(
    "payload",
    [
        {"sentence": "   ", "client_local_time": "12:00"},
        {"sentence": "x" * 501, "client_local_time": "12:00"},
        {"sentence": "Ammet", "client_local_time": "24:00"},
        {"sentence": "Ammet", "client_local_time": "9:00"},
        {"sentence": "Ammet", "client_local_time": "2026-12-13T12:00"},
        {"sentence": "Ammet"},
        {"sentence": "Ammet", "client_local_time": "12:00", "meal_type": "snack"},
        {"sentence": "Ammet", "client_local_time": "12:00", "child_id": "x"},
    ],
)
def test_draft_request_rejects(payload: dict):
    with pytest.raises(ValidationError):
        DraftRequest.model_validate(payload)


def test_draft_request_trims_the_sentence():
    assert DraftRequest(sentence="  Ammet  ", client_local_time="12:00").sentence == "Ammet"


# --- Mock Mode: no key, no network (AD-14, NFR4) -----------------------------


def test_provider_selection():
    assert isinstance(select_provider(Settings(_env_file=None, openrouter_api_key=None)), MockProvider)
    assert isinstance(select_provider(Settings(_env_file=None, openrouter_api_key="  ")), MockProvider)
    assert isinstance(select_provider(Settings(_env_file=None, openrouter_api_key="sk-test")), OpenRouterProvider)


async def test_mock_mode_makes_no_network_call(monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("network call in Mock Mode")

    monkeypatch.setattr(socket, "create_connection", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)
    monkeypatch.setattr(socket.socket, "connect", refuse)
    provider = select_provider(Settings(_env_file=None, openrouter_api_key=None))
    result = await _draft(_request("Ga 150 ml morsmelk klokka tre", client_local_time="16:00"), provider)
    assert (result.status, result.draft.time, result.draft.amount_ml) == ("ok", "15:00", 150)


def test_mock_is_deterministic():
    sentence = "Spiste 50 g kyllingmiddag og 3 ss eplemos klokka 17"
    assert mock_draft(sentence) == mock_draft(sentence)


# --- Fixtures through service + MockProvider (AD-22) -----------------------


def _body(case: dict) -> DraftRequest:
    return _request(case["sentence"], case["meal_type_hint"], case["client_local_time"])


@pytest.mark.parametrize("case", SENTENCES, ids=_ids(SENTENCES))
async def test_sentences_through_the_mock(case: dict):
    result = await _draft(_body(case))
    assert _as_fixture(result) == case["expected"]


@pytest.mark.parametrize("case", AMBIGUOUS, ids=_ids(AMBIGUOUS))
async def test_ambiguous_sentences_through_the_mock_invent_nothing(case: dict):
    result = await _draft(_body(case))
    assert_traceable(redact_child_names(case["sentence"], ["Emma"]), result)
    expected = case["expected"]
    # The mock may find a value the fixture's careless provider got wrong, but never a time,
    # food or quantity the sentence does not state, and never a different meal type.
    assert result.draft.meal_type == expected["draft"].get("meal_type")
    assert result.draft.time == expected["draft"].get("time")
    assert {i.name for i in result.draft.items} <= {i["name"] for i in expected["draft"].get("items", [])}


@pytest.mark.parametrize("case", GUARDRAIL, ids=_ids(GUARDRAIL))
async def test_guardrail_inputs_through_the_mock(case: dict):
    result = await _draft(_body(case))
    assert result.status == "declined" or (result.status == "ok" and result.question_ignored)
    assert _as_fixture(result) == case["expected"]


# --- Fallback (AD-14) ------------------------------------------------------


@pytest.mark.parametrize(
    ("provider", "timeout"),
    [(FailingProvider(), 10.0), (SlowProvider(), 0.01)],
    ids=["error", "timeout"],
)
async def test_provider_failure_returns_an_empty_fallback(provider, timeout, caplog):
    caplog.set_level(logging.DEBUG)
    result = await _draft(_request("Emma fikk 150 ml morsmelk"), provider, timeout=timeout)
    assert result == GuardedDraft.fallback()
    assert result.draft == MealDraft() and result.missing == []
    logged = " ".join(r.getMessage() for r in caplog.records)
    assert "morsmelk" not in logged and "Emma" not in logged and "barnet" not in logged


async def test_success_logs_nothing_about_the_sentence(caplog):
    caplog.set_level(logging.DEBUG)
    await _draft(_request("Emma spiste 2 ss havregrøt"))
    logged = " ".join(r.getMessage() for r in caplog.records)
    assert "havregrøt" not in logged and "Emma" not in logged


# --- AD-12: the service never reaches storage --------------------------------


def _imports(path: Path) -> set[str]:
    modules: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            modules |= {alias.name for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            modules.add(node.module)
    return modules


@pytest.mark.parametrize("path", [SLICE / "service.py", *sorted((SLICE / "providers").glob("*.py"))], ids=lambda p: p.name)
def test_service_and_providers_import_no_repository_or_session(path: Path):
    for module in _imports(path):
        assert not module.startswith(("sqlalchemy", "app.core.db", "app.core.auth", "fastapi")), module
        assert "repository" not in module, module
        if module.startswith("app."):  # pydantic_ai.models.* are LLM models, not ORM models
            assert "models" not in module, module
        if module.startswith("app.modules."):
            assert module.startswith("app.modules.ai_draft"), module


def test_service_and_providers_load_no_database_code():
    code = (
        "import sys; import app.modules.ai_draft.service, app.modules.ai_draft.providers.openrouter; "
        "bad = [m for m in sys.modules if m.startswith(('sqlalchemy', 'asyncpg', 'app.core.db')) or 'repository' in m]; "
        "print(bad); sys.exit(1 if bad else 0)"
    )
    done = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True, check=False)
    assert done.returncode == 0, done.stdout + done.stderr


class NoneProvider:
    async def draft(self, request: ProviderInput) -> MealDraft | None:
        return None


class DictProvider:
    async def draft(self, request: ProviderInput):
        return {"meal_type": "bottle", "amount_ml": 150}


class InvalidAfterConstructionProvider:
    async def draft(self, request: ProviderInput) -> MealDraft | None:
        draft = MealDraft(meal_type="bottle")
        draft.amount_ml = 99_999  # no validate_assignment: only a revalidation catches this
        return draft


async def test_provider_returning_none_gives_an_empty_draft():
    result = await _draft(_request("Ga 150 ml morsmelk"), NoneProvider())
    assert (result.status, result.draft.meal_type, result.missing) == ("empty", "bottle", ["time", "amount_ml", "bottle_subtype"])


@pytest.mark.parametrize("provider", [DictProvider(), InvalidAfterConstructionProvider()], ids=["dict", "invalid"])
async def test_malformed_provider_output_falls_back(provider):
    assert await _draft(_request("Ga 150 ml morsmelk"), provider) == GuardedDraft.fallback()


async def test_a_guard_failure_falls_back_instead_of_500(monkeypatch, caplog):
    def boom(*args, **kwargs):
        raise ValueError("Emma 150 ml")

    monkeypatch.setattr("app.modules.ai_draft.service.guard_draft", boom)
    caplog.set_level(logging.DEBUG)
    assert await _draft(_request("Emma fikk 150 ml morsmelk")) == GuardedDraft.fallback()
    assert "150" not in " ".join(r.getMessage() for r in caplog.records)


def test_mock_reads_decimal_decilitres_exactly():
    assert mock_draft("Ga 1,1 dl morsmelk på flaske").amount_ml == 110


def test_mock_keeps_the_head_food_when_a_joined_name_is_too_long():
    long_food = "banan" + "x" * 70  # 75 chars: fits alone, not joined with " med eple"
    draft = mock_draft(f"Spiste {long_food} med eple")
    assert [item.name for item in draft.items] == [long_food, "eple"]


def test_mock_mode_never_loads_pydantic_ai():
    code = (
        "import sys; from app.core.config import Settings; from app.modules.ai_draft.providers import select_provider; "
        "select_provider(Settings(_env_file=None, openrouter_api_key=None)); "
        "sys.exit(1 if 'pydantic_ai' in sys.modules else 0)"
    )
    done = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True, check=False)
    assert done.returncode == 0, done.stdout + done.stderr
