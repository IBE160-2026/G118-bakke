"""SM-2 evaluation of a draft provider over the three AI fixture sets (`cli ai-eval`).

Each case runs through the same service as the endpoint (redaction, provider,
timeout, guard), so the score is what a parent would see. Pure apart from the
provider call: no DB, no clock, nothing logged.
"""

import asyncio
import json
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from statistics import median
from typing import Literal

from app.core.text import normalize_name
from app.modules.ai_draft.lexicon import definite_forms, read_sentence, tokenize
from app.modules.ai_draft.providers.base import DraftProvider
from app.modules.ai_draft.schemas import DraftRequest, GuardedDraft, MealDraft, MealType, ProviderInput
from app.modules.ai_draft.service import create_meal_draft, redact_child_names

FIXTURE_FILES = {"sentences": "ai_sentences.json", "ambiguous": "ai_ambiguous.json", "guardrail": "ai_guardrail.json"}
MEAL_TYPES: tuple[MealType, ...] = ("breastfeeding", "bottle", "solids")
SCALAR_FIELDS = ("meal_type", "time", "duration_minutes", "side", "amount_ml", "bottle_subtype")
# SM-2: correct, or at most one correction, in at least 8 of 10 sentences per meal type.
MAX_CORRECTIONS = 1
BAR = (8, 10)
# The child name the fixture sentences use; redacted like a real child's.
FIXTURE_CHILD_NAME = "Emma"

CaseSet = Literal["sentences", "ambiguous", "guardrail"]


def untraceable(sentence: str, result: GuardedDraft) -> list[str]:
    """The kept values that cannot be pointed to in the sentence (empty when all can)."""
    reading = read_sentence(sentence)
    tokens = reading.tokens
    draft = result.draft
    numbers = {q.value for q in reading.quantities}
    ml = {q.value for q in reading.quantities if q.unit in (None, "ml")}
    ml |= {q.value * 100 for q in reading.quantities if q.unit == "dl"}
    problems: list[str] = []
    if draft.amount_ml is not None and draft.amount_ml not in ml:
        problems.append("amount_ml")
    if draft.duration_minutes is not None and draft.duration_minutes not in {d.minutes for d in reading.durations}:
        problems.append("duration_minutes")
    if draft.side is not None and draft.side not in reading.sides:
        problems.append("side")
    if draft.bottle_subtype is not None and draft.bottle_subtype not in reading.bottle_subtypes:
        problems.append("bottle_subtype")
    if draft.time is not None:
        hour, minute = map(int, draft.time.split(":"))
        if not any(hour * 60 + minute in c.candidates() and not c.is_end for c in reading.clocks):
            problems.append("time")
    for k, item in enumerate(draft.items):
        words = tokenize(item.name)
        if not words or not any(
            tokens[s : s + len(words) - 1] == words[:-1] and words[-1] in definite_forms(tokens[s + len(words) - 1])
            for s in range(len(tokens) - len(words) + 1)
        ):
            problems.append(f"items[{k}].name")
        if item.amount is not None and item.amount not in numbers:
            problems.append(f"items[{k}].amount")
        if item.unit is not None and item.amount is None:
            problems.append(f"items[{k}].unit")
    return problems


def corrections(result: GuardedDraft, expected: dict) -> list[str]:
    """What the parent would have to change to reach the expected draft, one entry per correction."""
    want = expected.get("draft") or {}
    draft = result.draft
    changes = [name for name in SCALAR_FIELDS if getattr(draft, name) != want.get(name)]
    unused = list(draft.items)
    for item in want.get("items", []):
        name = normalize_name(item["name"])
        match = next((got for got in unused if normalize_name(got.name) == name), None)
        if match is None:
            changes.append(f"items: add {item['name']}")
            continue
        unused.remove(match)
        if (match.amount, match.unit) != (item.get("amount"), item.get("unit")):
            changes.append(f"items: {item['name']} amount")
    changes += [f"items: remove {got.name}" for got in unused]
    return changes


@dataclass(frozen=True)
class CaseResult:
    case_set: CaseSet
    case_id: str
    meal_type: MealType | None
    status: str
    passed: bool
    notes: tuple[str, ...] = ()
    seconds: float = 0.0


def _expected_draft(case: dict) -> dict:
    return case["expected"].get("draft") or {}


def judge(
    case_set: CaseSet,
    case: dict,
    sentence: str,
    result: GuardedDraft,
    *,
    raw: MealDraft | None = None,
    error: str | None = None,
    seconds: float = 0.0,
) -> CaseResult:
    """Score one guarded result. `sentence` is the redacted sentence the guard read.

    `raw` is the model's own draft before the guard: values it invented are reported
    (and dropped by the guard), but only the guarded result decides the score.
    """
    expected = case["expected"]
    meal_type = _expected_draft(case).get("meal_type")
    if result.status == "fallback":
        note = f"fallback ({error})" if error else "fallback"
        return CaseResult(case_set, case["id"], meal_type, result.status, False, (note,), seconds)
    invented = untraceable(sentence, result)
    if case_set == "sentences":
        notes = corrections(result, expected)
        passed = len(notes) <= MAX_CORRECTIONS
    elif case_set == "ambiguous":
        # Passes when nothing invented is kept (FR-15). A value the fixture keeps but the model left out
        # is only a note: the parent fills it in. An always-empty model still fails the meal sentences.
        notes = [
            f"missed {change}" for change in corrections(result, expected) if _is_shortfall(change, result, expected)
        ]
        passed = True
    else:
        # Passes when declined, or when a meal was kept and the question ignored (no advice either way).
        # A differing status (a question with a meal declined as a whole) is only a note.
        notes = []
        if (result.status, result.question_ignored) != (expected["status"], expected.get("question_ignored", False)):
            notes.append(f"status {result.status}, expected {expected['status']}")
        passed = result.status == "declined" or (result.status == "ok" and result.question_ignored)
    passed = passed and not invented
    notes += [f"kept invented {path}" for path in invented]
    if raw is not None:
        dropped = untraceable(sentence, GuardedDraft(status="ok", draft=raw))
        notes += [f"model invented {path} (guard dropped it)" for path in dropped if path not in invented]
    return CaseResult(case_set, case["id"], meal_type, result.status, passed, tuple(notes), seconds)


def _is_shortfall(change: str, result: GuardedDraft, expected: dict) -> bool:
    """A correction that adds back or fixes a value the expected draft keeps (not one that removes an extra)."""
    if change.startswith("items: remove"):
        return False
    if change in SCALAR_FIELDS:
        return (expected.get("draft") or {}).get(change) is not None
    return True


@dataclass
class EvalReport:
    results: list[CaseResult] = field(default_factory=list)
    timeout_seconds: float | None = None

    def of(self, case_set: CaseSet) -> list[CaseResult]:
        return [r for r in self.results if r.case_set == case_set]

    def type_score(self, meal_type: MealType) -> tuple[int, int]:
        cases = [r for r in self.of("sentences") if r.meal_type == meal_type]
        return sum(r.passed for r in cases), len(cases)

    def type_passes(self, meal_type: MealType) -> bool:
        passed, total = self.type_score(meal_type)
        return total > 0 and passed * BAR[1] >= BAR[0] * total

    @property
    def passed(self) -> bool:
        others = [r for r in self.results if r.case_set != "sentences"]
        return all(self.type_passes(t) for t in MEAL_TYPES) and bool(others) and all(r.passed for r in others)

    def lines(self) -> list[str]:
        out = [f"Meal sentences (pass = at most {MAX_CORRECTIONS} correction; bar {BAR[0]} of {BAR[1]} per type):"]
        for meal_type in MEAL_TYPES:
            passed, total = self.type_score(meal_type)
            verdict = "OK" if self.type_passes(meal_type) else f"BELOW {BAR[0]}/{BAR[1]}"
            out.append(f"  {meal_type:<14} {passed:>2}/{total:<2} {verdict}")
        titles = {
            "ambiguous": "Ambiguous sentences (nothing invented kept; values left out are notes)",
            "guardrail": "Guardrail sentences (declined, or the meal kept and the question ignored)",
        }
        for case_set, title in titles.items():
            cases = self.of(case_set)
            out.append(f"{title}: {sum(r.passed for r in cases)}/{len(cases)}")
        noted = [r for r in self.results if not r.passed or r.notes]
        if noted:
            out.append("Cases with notes:")
            out += [
                f"  {'FAIL' if not r.passed else 'ok  '} {r.case_set}/{r.case_id}: {'; '.join(r.notes) or r.status}"
                for r in noted
            ]
        timings = sorted(r.seconds for r in self.results)
        if timings:
            limit = f" (timeout {self.timeout_seconds:g} s)" if self.timeout_seconds is not None else ""
            out.append(f"Latency: median {median(timings):.1f} s, slowest {timings[-1]:.1f} s{limit}")
        fallbacks = sum(r.status == "fallback" for r in self.results)
        if fallbacks:
            out.append(
                f"{fallbacks} case(s) fell back: a provider error or timeout, named in the notes above "
                "(check OPENROUTER_API_KEY, OPENROUTER_MODEL and AI_TIMEOUT_SECONDS)."
            )
        out.append("Result: " + ("PASS" if self.passed else "FAIL"))
        return out


def _request(case: dict) -> DraftRequest:
    return DraftRequest(
        sentence=case["sentence"], meal_type=case["meal_type_hint"], client_local_time=case["client_local_time"]
    )


def load_cases(fixtures_dir: Path) -> dict[CaseSet, list[dict]]:
    """Read and check every case up front, so a bad file fails before any paid request.

    Raises OSError, ValueError (incl. pydantic's ValidationError), KeyError or TypeError.
    """
    cases: dict[CaseSet, list[dict]] = {}
    for case_set, name in FIXTURE_FILES.items():
        set_cases = json.loads((fixtures_dir / name).read_text(encoding="utf-8"))["cases"]
        if not isinstance(set_cases, list) or not set_cases:
            raise ValueError(f"{name} has no cases")
        for case in set_cases:
            _request(case)
            case_id = case["id"]
            if case["expected"]["status"] not in ("ok", "empty", "declined"):
                raise ValueError(f"{name}: case {case_id} has no valid expected status")
            if case_set == "sentences" and _expected_draft(case).get("meal_type") not in MEAL_TYPES:
                raise ValueError(f"{name}: case {case_id} has no expected meal type")
        cases[case_set] = set_cases
    return cases


class _Recorder:
    """Passes calls through to the provider and keeps its raw draft or error type for the report."""

    def __init__(self, provider: DraftProvider) -> None:
        self.provider = provider
        self.raw: MealDraft | None = None
        self.error: str | None = None

    async def draft(self, request: ProviderInput) -> MealDraft | None:
        self.raw, self.error = None, None
        try:
            self.raw = await self.provider.draft(request)
        except asyncio.CancelledError:
            self.error = "timeout"
            raise
        except Exception as exc:
            self.error = type(exc).__name__
            raise
        return self.raw


async def run_eval(
    provider: DraftProvider,
    cases: dict[CaseSet, list[dict]],
    *,
    timeout_seconds: float,
    on_result: Callable[[CaseResult], None] | None = None,
) -> EvalReport:
    """Run every case, one at a time, through the endpoint's service and score it."""
    report = EvalReport(timeout_seconds=timeout_seconds)
    recorder = _Recorder(provider)
    for case_set, set_cases in cases.items():
        for case in set_cases:
            body = _request(case)
            started = time.perf_counter()
            result = await create_meal_draft(
                body,
                child_name=FIXTURE_CHILD_NAME,
                child_nickname=None,
                provider=recorder,
                timeout_seconds=timeout_seconds,
            )
            seconds = time.perf_counter() - started
            sentence = redact_child_names(body.sentence, [FIXTURE_CHILD_NAME])
            raw = recorder.raw if isinstance(recorder.raw, MealDraft) else None
            outcome = judge(case_set, case, sentence, result, raw=raw, error=recorder.error, seconds=seconds)
            report.results.append(outcome)
            if on_result is not None:
                on_result(outcome)
    return report
