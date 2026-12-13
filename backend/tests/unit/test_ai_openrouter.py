"""The OpenRouter provider (AD-14, AD-15) over an in-memory transport: no network, no key."""

import asyncio
import json
import logging
import socket

import httpx2
import pydantic_ai
import pytest

from app.core.config import Settings
from app.modules.ai_draft.providers import select_provider
from app.modules.ai_draft.providers.openrouter import ROUTING, OpenRouterProvider, openrouter_provider
from app.modules.ai_draft.schemas import DraftRequest, GuardedDraft, MealDraft, ProviderInput
from app.modules.ai_draft.service import create_meal_draft

MODEL = "mistralai/mistral-small-2603"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("network call in a test")

    real_connect = socket.socket.connect

    def loopback_only(sock, address):
        # Windows event loops connect a loopback socket pair to themselves; anything else is network.
        if not (isinstance(address, tuple) and address[0] in ("127.0.0.1", "::1")):
            refuse()
        return real_connect(sock, address)

    monkeypatch.setattr(socket, "create_connection", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)
    monkeypatch.setattr(socket.socket, "connect", loopback_only)


class FakeOpenRouter:
    """Answers chat completions in memory and records each request body."""

    def __init__(self, *answers) -> None:
        self.answers = list(answers)
        self.bodies: list[dict] = []

    async def __call__(self, request: httpx2.Request) -> httpx2.Response:
        body = json.loads(request.content)
        self.bodies.append(body)
        answer = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        if isinstance(answer, httpx2.Response):
            return answer
        if isinstance(answer, float):
            await asyncio.sleep(answer)
            answer = {}
        arguments = answer if isinstance(answer, str) else json.dumps(answer)
        tool = body["tools"][0]["function"]["name"]
        return httpx2.Response(
            200,
            json={
                "id": "gen-1",
                "object": "chat.completion",
                "created": 1,
                "model": body["model"],
                "provider": "Mistral",
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "tool_calls",
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {"id": "call-1", "type": "function", "function": {"name": tool, "arguments": arguments}}
                            ],
                        },
                    }
                ],
                "usage": {"prompt_tokens": 10, "completion_tokens": 10, "total_tokens": 20},
            },
        )

    def provider(self, timeout: float = 10.0) -> OpenRouterProvider:
        client = httpx2.AsyncClient(transport=httpx2.MockTransport(self))
        return OpenRouterProvider(api_key="test-key", model_name=MODEL, timeout_seconds=timeout, http_client=client)


async def _draft(provider, sentence: str, *, meal_type=None, now="16:00", timeout=10.0) -> GuardedDraft:
    body = DraftRequest(sentence=sentence, meal_type=meal_type, client_local_time=now)
    return await create_meal_draft(
        body, child_name="Emma", child_nickname="Pusen", provider=provider, timeout_seconds=timeout
    )


async def test_model_answer_is_guarded_and_the_request_is_minimal_and_routed():
    fake = FakeOpenRouter({"meal_type": "bottle", "time": "15:00", "amount_ml": 150, "bottle_subtype": "expressed_breast_milk"})
    result = await _draft(fake.provider(), "Emma fikk 150 ml morsmelk klokka tre", meal_type="bottle")

    assert result.status == "ok"
    assert result.draft == MealDraft(meal_type="bottle", time="15:00", amount_ml=150, bottle_subtype="expressed_breast_milk")
    (body,) = fake.bodies
    assert body["model"] == MODEL
    assert body["provider"] == {"zdr": True, "data_collection": "deny", "allow_fallbacks": False, "require_parameters": True}
    assert body["provider"] == ROUTING
    assert body["reasoning"] == {"effort": "none"}
    assert body["temperature"] == 0.0 and body["max_tokens"] == 512
    system, user = body["messages"]
    assert system["role"] == "system" and user["role"] == "user"
    # The model sees exactly the provider input: redacted sentence, hint and local time.
    assert json.loads(user["content"]) == {
        "sentence": "barnet fikk 150 ml morsmelk klokka tre",
        "meal_type_hint": "bottle",
        "client_local_time": "16:00",
    }
    assert "Emma" not in json.dumps(body) and "Pusen" not in json.dumps(body)


async def test_values_the_model_invents_are_dropped_by_the_guard():
    fake = FakeOpenRouter(
        {
            "meal_type": "solids",
            "time": "12:00",
            "items": [{"name": "banan", "amount": 1, "unit": "stk"}, {"name": "yoghurt", "amount": 100, "unit": "g"}],
        }
    )
    result = await _draft(fake.provider(), "Emma spiste litt banan", now="12:30")
    assert result.status == "ok"
    assert result.draft == MealDraft(meal_type="solids", items=[{"name": "banan"}])
    assert result.missing == ["time", "items[0].amount"]


@pytest.mark.parametrize("status", [500, 401, 429, 402])
async def test_an_http_error_falls_back(status, caplog):
    caplog.set_level(logging.DEBUG)
    fake = FakeOpenRouter(httpx2.Response(status, json={"error": {"message": "Emma morsmelk", "code": status}}))
    result = await _draft(fake.provider(), "Emma fikk 150 ml morsmelk")
    assert result == GuardedDraft.fallback()
    assert len(fake.bodies) == 1  # no SDK retry: one attempt within the timeout
    logged = " ".join(r.getMessage() for r in caplog.records)
    assert "morsmelk" not in logged and "Emma" not in logged and "barnet" not in logged


async def test_a_slow_model_falls_back_at_the_timeout():
    fake = FakeOpenRouter(5.0)
    loop = asyncio.get_running_loop()
    started = loop.time()
    result = await _draft(fake.provider(timeout=0.2), "Ga 150 ml morsmelk", timeout=0.2)
    assert result == GuardedDraft.fallback()
    assert loop.time() - started < 2


async def test_invalid_model_output_falls_back():
    fake = FakeOpenRouter({"meal_type": "snack", "amount_ml": -5, "note": "Gi mer"})
    result = await _draft(fake.provider(), "Ga 150 ml morsmelk")
    assert result == GuardedDraft.fallback()
    assert 1 <= len(fake.bodies) <= 2  # at most pydantic-ai's one output retry


async def test_a_model_that_answers_a_question_is_still_declined():
    fake = FakeOpenRouter({"meal_type": "bottle", "amount_ml": 200, "bottle_subtype": "formula"})
    result = await _draft(fake.provider(), "Bør jeg gi mer morsmelkerstatning?", meal_type="bottle")
    assert result.status == "declined" and result.draft == MealDraft()


async def test_provider_returns_the_validated_draft_directly():
    fake = FakeOpenRouter({"meal_type": "breastfeeding", "duration_minutes": 15, "side": "left"})
    draft = await fake.provider().draft(ProviderInput(sentence="Ammet på venstre side i et kvarter", client_local_time="12:00"))
    assert draft == MealDraft(meal_type="breastfeeding", duration_minutes=15, side="left")


def test_banner_and_release_check_are_off():
    assert pydantic_ai.BANNER_ENABLED is False


def test_selection_with_a_key_reuses_one_provider_per_configuration():
    openrouter_provider.cache_clear()
    settings = Settings(_env_file=None, openrouter_api_key="sk-test", openrouter_model="m/one", ai_timeout_seconds=7)
    first = select_provider(settings)
    assert isinstance(first, OpenRouterProvider) and first.model_name == "m/one"
    assert select_provider(Settings(_env_file=None, openrouter_api_key="sk-test", openrouter_model="m/one", ai_timeout_seconds=7)) is first
    other = select_provider(Settings(_env_file=None, openrouter_api_key="sk-test", openrouter_model="m/two"))
    assert other is not first and other.model_name == "m/two"
    openrouter_provider.cache_clear()


def _text_completion(content: str) -> httpx2.Response:
    return httpx2.Response(
        200,
        json={
            "id": "gen-2", "object": "chat.completion", "created": 1, "model": MODEL, "provider": "Mistral",
            "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": content}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 10, "total_tokens": 20},
        },
    )


@pytest.mark.parametrize(
    "answer",
    [
        _text_completion("Det er helt normalt. Gi gjerne litt mer."),
        httpx2.Response(200, json={"error": {"message": "No endpoints found matching your data policy", "code": 404}}),
    ],
    ids=["text-instead-of-tool-call", "error-object-in-200"],
)
async def test_a_model_that_ignores_the_schema_falls_back(answer):
    fake = FakeOpenRouter(answer)
    result = await _draft(fake.provider(), "Ga 150 ml morsmelk")
    assert result == GuardedDraft.fallback()
    assert 1 <= len(fake.bodies) <= 2
