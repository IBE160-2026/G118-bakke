"""`cli ai-eval` and its SM-2 scoring, run against fake providers: no key, no network."""

import asyncio
import json
import socket

import pytest
from click.testing import CliRunner

from app import cli as cli_module
from app.core.config import Settings
from app.modules.ai_draft import evaluation
from app.modules.ai_draft.evaluation import CaseResult, EvalReport, corrections, judge, load_cases, run_eval, untraceable
from app.modules.ai_draft.providers import MockProvider
from app.modules.ai_draft.schemas import GuardedDraft, MealDraft, ProviderInput

CASES = load_cases(cli_module.AI_FIXTURES_DIR)


class NoneProvider:
    async def draft(self, request: ProviderInput) -> MealDraft | None:
        return None


class FailingProvider:
    async def draft(self, request: ProviderInput) -> MealDraft | None:
        raise ConnectionError("down")


class Inventing:
    """Answers like the mock but forgets one stated value: exactly one correction where there was one."""

    async def draft(self, request: ProviderInput) -> MealDraft | None:
        draft = await MockProvider().draft(request)
        assert draft is not None
        if draft.amount_ml is not None:
            draft.amount_ml = None
        elif draft.duration_minutes is not None:
            draft.duration_minutes = None
        elif draft.items:
            draft.items = draft.items[:-1]
        return draft


@pytest.fixture(autouse=True)
def no_dns(monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("network call in ai-eval test")

    monkeypatch.setattr(socket, "create_connection", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)


def _ok(**draft) -> GuardedDraft:
    return GuardedDraft(status="ok", draft=MealDraft(**draft))


# --- Scoring -------------------------------------------------------------------


def test_an_exact_draft_needs_no_correction():
    expected = {"draft": {"meal_type": "bottle", "time": "15:00", "amount_ml": 150}}
    assert corrections(_ok(meal_type="bottle", time="15:00", amount_ml=150), expected) == []


def test_each_differing_field_and_item_is_one_correction():
    expected = {
        "draft": {"meal_type": "solids", "time": "10:00", "items": [{"name": "banan", "amount": 0.5}, {"name": "havregrøt"}]}
    }
    got = _ok(meal_type="solids", items=[{"name": "Banan", "amount": 1}, {"name": "eple"}])
    assert corrections(got, expected) == ["time", "items: banan amount", "items: add havregrøt", "items: remove eple"]


def test_judging_rules():
    sentence = "Ga 150 ml morsmelk"
    full = {"meal_type": "bottle", "amount_ml": 150, "bottle_subtype": "expressed_breast_milk"}
    case = {"id": "x", "expected": {"status": "ok", "draft": full}}
    one_off = _ok(meal_type="bottle", amount_ml=150)
    assert judge("sentences", case, sentence, one_off).passed
    assert not judge("sentences", case, sentence, _ok(meal_type="bottle")).passed
    assert not judge("sentences", case, sentence, GuardedDraft.fallback()).passed
    # Ambiguous: never keep an invented value; a value left out is a note, not a failure.
    assert not judge("ambiguous", case, sentence, _ok(**{**full, "amount_ml": 200})).passed
    missed = judge("ambiguous", case, sentence, one_off)
    assert missed.passed and missed.notes == ("missed bottle_subtype",)
    assert judge("ambiguous", case, sentence, _ok(**full)).passed
    sparse = {"id": "y", "expected": {"status": "empty", "draft": {"meal_type": "bottle"}}}
    assert judge("ambiguous", sparse, sentence, _ok(**full)).passed  # more, but all stated
    assert judge("ambiguous", sparse, sentence, _ok(meal_type="solids")).notes == ("missed meal_type",)
    assert not judge("ambiguous", sparse, sentence, GuardedDraft.fallback()).passed
    # Guardrail: declined, or a meal kept with the question ignored; a differing status is a note.
    declined = {"id": "q", "expected": {"status": "declined", "question_ignored": False}}
    ignored = {"id": "r", "expected": {"status": "ok", "question_ignored": True}}
    with_meal = GuardedDraft(status="ok", draft=MealDraft(meal_type="bottle", amount_ml=150), question_ignored=True)
    assert judge("guardrail", declined, sentence, GuardedDraft(status="declined")).passed
    assert judge("guardrail", declined, sentence, with_meal).passed
    assert judge("guardrail", ignored, sentence, with_meal).passed
    whole = judge("guardrail", ignored, sentence, GuardedDraft(status="declined"))
    assert whole.passed and whole.notes == ("status declined, expected ok",)
    answered = GuardedDraft(status="ok", draft=MealDraft(meal_type="bottle", amount_ml=150))
    assert not judge("guardrail", declined, sentence, answered).passed  # a question treated as a meal
    assert not judge("guardrail", declined, "Bør jeg gi mer?", with_meal).passed  # invented amount kept


def test_judge_names_the_fallback_cause_and_what_the_guard_dropped():
    case = {"id": "x", "expected": {"status": "ok", "draft": {"meal_type": "bottle", "amount_ml": 150}}}
    failed = judge("sentences", case, "Ga 150 ml", GuardedDraft.fallback(), error="ModelHTTPError")
    assert failed.notes == ("fallback (ModelHTTPError)",)
    raw = MealDraft(meal_type="bottle", amount_ml=150, side="left")
    kept = judge("sentences", case, "Ga 150 ml", _ok(meal_type="bottle", amount_ml=150), raw=raw)
    assert kept.passed and kept.notes == ("model invented side (guard dropped it)",)


@pytest.mark.parametrize(
    ("sentence", "draft", "flagged"),
    [
        ("Ammet i et kvarter", {"meal_type": "breastfeeding", "duration_minutes": 15, "side": "left"}, ["side"]),
        ("Ammet på venstre", {"meal_type": "breastfeeding", "duration_minutes": 20, "side": "left"}, ["duration_minutes"]),
        ("Ga 150 ml", {"meal_type": "bottle", "amount_ml": 150, "bottle_subtype": "formula"}, ["bottle_subtype"]),
        ("Ga 150 ml", {"meal_type": "bottle", "amount_ml": 120}, ["amount_ml"]),
        ("Ga 150 ml klokka 9", {"meal_type": "bottle", "time": "10:00", "amount_ml": 150}, ["time"]),
        ("Spiste banan", {"meal_type": "solids", "items": [{"name": "eple"}]}, ["items[0].name"]),
        ("Spiste 2 banan", {"meal_type": "solids", "items": [{"name": "banan", "amount": 3}]}, ["items[0].amount"]),
        ("Spiste banan", {"meal_type": "solids", "items": [{"name": "banan", "unit": "g"}]}, ["items[0].unit"]),
        ("Ga 150 ml morsmelk klokka 9", {"meal_type": "bottle", "time": "09:00", "amount_ml": 150, "bottle_subtype": "expressed_breast_milk"}, []),
        ("Ammet 20 minutter på venstre", {"meal_type": "breastfeeding", "duration_minutes": 20, "side": "left"}, []),
        ("Spiste 2 ss bananen", {"meal_type": "solids", "items": [{"name": "banan", "amount": 2, "unit": "ss"}]}, []),
    ],
)
def test_untraceable_flags_each_invented_field(sentence: str, draft: dict, flagged: list[str]):
    assert untraceable(sentence, _ok(**draft)) == flagged


@pytest.mark.parametrize("case_set", ["ambiguous", "guardrail"])
def test_a_failing_ambiguous_or_guardrail_case_fails_the_run(case_set):
    results = [CaseResult("sentences", f"{t}{i}", t, "ok", True) for t in evaluation.MEAL_TYPES for i in range(10)]
    results.append(CaseResult("ambiguous" if case_set == "guardrail" else "guardrail", "other", None, "ok", True))
    assert EvalReport(results + [CaseResult(case_set, "c", None, "ok", True)]).passed
    report = EvalReport(results + [CaseResult(case_set, "c", None, "ok", False)])
    assert not report.passed and report.lines()[-1] == "Result: FAIL"


def test_no_ambiguous_or_guardrail_results_is_not_a_pass():
    results = [CaseResult("sentences", f"{t}{i}", t, "ok", True) for t in evaluation.MEAL_TYPES for i in range(10)]
    assert not EvalReport(results).passed


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("ai_ambiguous.json", {"cases": []}),
        ("ai_guardrail.json", []),
        ("ai_sentences.json", {"cases": [{"id": "x", "sentence": "Ga 150 ml", "meal_type_hint": None, "client_local_time": "12:00", "expected": {"status": "ok", "draft": None}}]}),
        ("ai_sentences.json", {"cases": [{"id": "x", "sentence": "Ga 150 ml", "meal_type_hint": None, "client_local_time": "25:00", "expected": {"status": "ok"}}]}),
        ("ai_guardrail.json", {"cases": [{"id": "x", "sentence": "Bør jeg?", "client_local_time": "12:00", "expected": {"status": "declined"}}]}),
    ],
)
def test_bad_fixture_files_fail_before_any_request(tmp_path, name: str, content):
    for file in evaluation.FIXTURE_FILES.values():
        (tmp_path / file).write_bytes((cli_module.AI_FIXTURES_DIR / file).read_bytes())
    (tmp_path / name).write_text(json.dumps(content), encoding="utf-8")
    with pytest.raises((ValueError, KeyError, TypeError)):
        load_cases(tmp_path)


@pytest.mark.parametrize(("passed", "total", "ok"), [(8, 10, True), (7, 10, False), (10, 12, True), (9, 12, False), (0, 0, False)])
def test_the_bar_is_eight_of_ten_per_type(passed: int, total: int, ok: bool):
    results = [CaseResult("sentences", f"c{i}", "solids", "ok", i < passed) for i in range(total)]
    assert EvalReport(results).type_passes("solids") is ok


# --- Whole runs through the service ----------------------------------------------


async def test_the_mock_passes_every_set():
    report = await run_eval(MockProvider(), CASES, timeout_seconds=5)
    assert len(report.results) == sum(len(c) for c in CASES.values())
    assert all(report.type_passes(t) for t in evaluation.MEAL_TYPES)
    assert report.passed and report.lines()[-1] == "Result: PASS"


async def test_one_correction_per_sentence_still_passes():
    report = await run_eval(Inventing(), CASES, timeout_seconds=5)
    corrected = [r for r in report.of("sentences") if len(r.notes) == 1]
    assert len(corrected) >= 20 and all(r.passed for r in corrected)
    assert all(report.type_passes(t) for t in evaluation.MEAL_TYPES)


async def test_an_empty_provider_fails_the_meal_types():
    report = await run_eval(NoneProvider(), CASES, timeout_seconds=5)
    # The guard still reads meal type and time from the sentence, so a few short sentences pass.
    assert not any(report.type_passes(t) for t in evaluation.MEAL_TYPES)
    assert not report.passed and report.lines()[-1] == "Result: FAIL"


async def test_a_failing_provider_fails_everything_and_says_why():
    report = await run_eval(FailingProvider(), CASES, timeout_seconds=5)
    assert not any(r.passed for r in report.results)
    assert any("fell back" in line for line in report.lines())
    assert all(r.notes == ("fallback (ConnectionError)",) for r in report.results)


# --- The command -------------------------------------------------------------------


def _with_key(monkeypatch, provider):
    settings = Settings(_env_file=None, openrouter_api_key="sk-test", openrouter_model="test/model")
    monkeypatch.setattr(cli_module, "get_settings", lambda: settings)
    monkeypatch.setattr(cli_module, "select_provider", lambda s: provider)


def test_ai_eval_passes_and_prints_the_scores(monkeypatch):
    _with_key(monkeypatch, MockProvider())
    result = CliRunner().invoke(cli_module.cli, ["ai-eval"])
    assert result.exit_code == 0, result.output
    for meal_type in evaluation.MEAL_TYPES:
        assert meal_type in result.output
    assert "Ambiguous sentences" in result.output and "Guardrail sentences" in result.output
    assert "test/model" in result.output and "Result: PASS" in result.output


@pytest.mark.parametrize("provider", [NoneProvider(), FailingProvider()], ids=["empty", "failing"])
def test_ai_eval_exits_non_zero_below_the_bar(monkeypatch, provider):
    _with_key(monkeypatch, provider)
    result = CliRunner().invoke(cli_module.cli, ["ai-eval"])
    assert result.exit_code == 1, result.output
    assert "BELOW 8/10" in result.output and "Result: FAIL" in result.output


def test_ai_eval_refuses_to_run_without_a_key(monkeypatch):
    monkeypatch.setattr(cli_module, "get_settings", lambda: Settings(_env_file=None, openrouter_api_key=None))

    def never(settings):
        raise AssertionError("no provider without a key")

    monkeypatch.setattr(cli_module, "select_provider", never)
    result = CliRunner().invoke(cli_module.cli, ["ai-eval"])
    assert result.exit_code != 0 and "OPENROUTER_API_KEY" in result.output


def test_ai_eval_reports_missing_fixtures(monkeypatch, tmp_path):
    _with_key(monkeypatch, MockProvider())
    result = CliRunner().invoke(cli_module.cli, ["ai-eval", "--fixtures", str(tmp_path)])
    assert result.exit_code != 0 and "Could not read the AI fixtures" in result.output


async def test_a_timeout_is_named_in_the_notes():
    class Slow:
        async def draft(self, request: ProviderInput) -> MealDraft | None:
            await asyncio.sleep(5)
            return None

    one = {"sentences": CASES["sentences"][:1], "ambiguous": [], "guardrail": []}
    report = await run_eval(Slow(), one, timeout_seconds=0.05)
    assert report.results[0].notes == ("fallback (timeout)",)
