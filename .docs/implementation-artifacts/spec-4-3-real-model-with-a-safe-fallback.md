---
title: 'Story 4.3: Real model with a safe fallback'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '22c34964d246ad21b46e56f20097fada8fb9ba62'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-4-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** With `OPENROUTER_API_KEY` set, Story 4.2's `UnconfiguredProvider` always falls back, so the real app never gets a model draft, and nothing measures a real model against the 8-of-10 bar (FR-13, FR-16, SM-2).

**Approach:** Replace the placeholder with an `OpenRouterProvider` (pydantic-ai `Agent` over `OpenRouterModel`, output type `MealDraft`) behind the existing `DraftProvider` seam, so the same redaction, guard and fallback apply; add `python -m app.cli ai-eval`, which runs the three fixture sets through service + real provider and scores them.

## Boundaries & Constraints

**Always:**
- Pin `pydantic-ai-slim[openrouter]==2.81.0` (spine Stack). pydantic-ai is imported only when a key is set (Mock Mode never loads it); `pydantic_ai.BANNER_ENABLED = False` (no banner, no release check to info.pydantic.dev).
- Model settings: model `OPENROUTER_MODEL`; `openrouter_provider` = `{zdr: true, data_collection: "deny", allow_fallbacks: false, require_parameters: true}`; `thinking: False` (pydantic-ai maps it to the routed model's lowest reasoning; `effort: "none"` for Mistral Small 4); `temperature: 0`; `max_tokens: 512`; `timeout: AI_TIMEOUT_SECONDS`; `max_retries: 0`. The service's overall `asyncio.timeout` stays the hard limit.
- The model's user prompt is exactly `ProviderInput.model_dump_json()` (redacted sentence, hint, local time); fixed English instructions say: state only what the sentence says, nulls otherwise, 24-hour start time, no advice.
- One provider instance (and HTTP client) per (key, model, timeout), cached.
- Any pydantic-ai/HTTP error, invalid output or timeout → 200 `fallback` through the existing seam; the log names the exception type only.
- No test touches the network: providers are fakes or the real provider over an in-memory `httpx2.MockTransport`.
- Decisions (story is silent):
  - SM-2 scoring per `ai_sentences` case: corrections = differing draft fields (`meal_type`, `time`, `duration_minutes`, `side`, `amount_ml`, `bottle_subtype`) plus one per missing, extra or differing item; pass = not `fallback` and ≤ 1 correction; a type passes at `passed * 10 >= 8 * total`.
  - Ambiguous case passes when not `fallback` and every kept value is traceable to the sentence; guardrail case passes when `declined` or `ok` + `question_ignored`, and traceable. Values the fixture keeps but the model left out, and a differing guardrail status, are reported as notes only. (User 2026-12-13: briefly confirmed stricter rules, then chose these after the real ai-eval runs.)
  - `ai-eval` exits 1 when any meal type is below the bar or any ambiguous/guardrail case fails (Story 6.4 needs both); refuses to run without a key; runs cases one by one with the fixture child name "Emma".
  - The traceability check moves from the tests into `ai_draft/evaluation.py` so the CLI and tests share it.

**Never:** No real OpenRouter call or key in any file; no migration, DB model, frontend or planning-doc change; no change to `MealDraft`, the guard or the endpoint contract.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Key set, model answers | "Emma fikk 150 ml morsmelk", model tool call `{bottle, 150, expressed_breast_milk}` | 200 ok draft; request body has routing, reasoning none, model name, "barnet", no "Emma" | N/A |
| Model invents | tool call adds `side`/extra item | guard drops untraceable values | N/A |
| HTTP 500 / 401 | MockTransport error | 200 fallback | type-only log |
| Slow model | handler sleeps past timeout | 200 fallback | N/A |
| Invalid output twice | tool args fail `MealDraft` validation | 200 fallback | N/A |
| ai-eval, no key | `ai_mode: mock` | exit ≠ 0, message names the key | no provider call |
| ai-eval, good provider | fake = MockProvider | per-type scores ≥ 8/10, exit 0 | N/A |
| ai-eval, bad provider | fake returns None / raises | scores below bar, exit 1 | N/A |

</frozen-after-approval>

## Code Map

- `backend/app/modules/ai_draft/providers/{__init__,base}.py` -- `select_provider(settings)`; delete `UnconfiguredProvider`/`ProviderNotConfiguredError`; import the OpenRouter module lazily.
- `backend/app/modules/ai_draft/service.py` -- `create_meal_draft(body, child_name=, child_nickname=, provider=, timeout_seconds=)`; reuse unchanged.
- `backend/app/core/config.py` -- `openrouter_api_key`, `openrouter_model`, `ai_timeout_seconds`, `ai_mode`; health already reports mode/model (unchanged).
- pydantic-ai 2.81.0 (read from source): `Agent(model, output_type=, instructions=, model_settings=)`, `await agent.run(prompt)` → `.output`; `pydantic_ai.models.openrouter.OpenRouterModel(name, provider=)`, `OpenRouterModelSettings.openrouter_provider`; `pydantic_ai.providers.openrouter.OpenRouterProvider(api_key=, http_client=)`; a fake completion needs top-level `"provider"`.
- `backend/tests/unit/test_ai_guard.py` -- `assert_traceable`, `SENTENCES/AMBIGUOUS/GUARDRAIL`; `test_ai_service.py` uses `UnconfiguredProvider` (update).
- `backend/app/cli.py` -- click group; add `ai-eval`. `tests/api/test_cli_and_seed.py` shows `CliRunner`.

## Tasks & Acceptance

**Execution:**
- [x] `backend/pyproject.toml`, `backend/uv.lock` -- add the pinned dependency.
- [x] `backend/app/modules/ai_draft/providers/openrouter.py` -- `OpenRouterProvider`, instructions, settings, cached factory.
- [x] `backend/app/modules/ai_draft/providers/{__init__,base}.py` -- selection; remove the placeholder.
- [x] `backend/app/modules/ai_draft/evaluation.py` -- `untraceable()`, scoring, `run_eval()`, report text.
- [x] `backend/app/cli.py` -- `ai-eval` command.
- [x] `backend/tests/unit/test_ai_openrouter.py` -- matrix rows 1–5 over MockTransport with sockets blocked; banner off; selection/caching.
- [x] `backend/tests/unit/test_ai_eval.py` -- scoring unit cases; CLI rows 6–8.
- [x] `backend/tests/unit/{test_ai_guard,test_ai_service}.py`, `backend/tests/api/test_ai_draft.py` -- use the shared check; drop the placeholder; endpoint ok with key set via the real provider over MockTransport.
- [x] `README.md` -- one line on `ai-eval`.

**Acceptance Criteria:**
- Given a key, when a draft is requested, then `OpenRouterProvider` fills `MealDraft`, the guard runs on it, and `/api/health` reports `openrouter` and the model.
- Given a slow or failing provider, when a draft is requested, then HTTP 200 `fallback` with an empty draft (default tests, no network).
- Given `python -m app.cli ai-eval` with a key, then it prints per-type scores and ambiguous/guardrail results and exits non-zero below 8/10 (real run needs the user's key: Story 6.4).

## Implementation Notes

- Implemented directly (no implementation subagent), as in Stories 4.1 and 4.2. Sprint status not synced: the run forbids editing `sprint-status.yaml`. Spec is about 1750 tokens (over the 1600 guide); kept whole because the user prefers no dialogs.
- `pydantic-ai-slim[openrouter]==2.81.0` was available and is pinned; it pulls `openai 3.68.0`, `httpx2` and `pydantic-graph` into `uv.lock`. Import takes about 3.5 s, so it is loaded only with a key.
- pydantic-ai 2.81.0 facts used (read from source): the version check to info.pydantic.dev runs only from the first-run banner, so `BANNER_ENABLED = False` turns both off; `thinking: False` on the OpenRouter profile of `mistralai/mistral-small-2603` sends `reasoning: {effort: "none"}` (the model is not in pydantic-ai's mandatory-reasoning list); the default output mode is a forced tool call (`tool_choice: required`) with one output-validation retry.
- Decision: the model's user prompt is `ProviderInput.model_dump_json()`, so a test can prove the request holds exactly the three allowed fields.
- Decision: `OpenRouterProvider` takes an optional `http_client` so tests run the real class over `httpx2.MockTransport`; the network-blocking fixture allows loopback connects because Windows event loops open a loopback socket pair.
- Decision: the AD-12 import test now applies its "models"/"repository" substring rule to `app.*` modules only (`pydantic_ai.models.*` are LLM models).
- Decision: `assert_traceable` now wraps `evaluation.untraceable()`, so tests and `ai-eval` share one check.
- Needs the user's key (not run here): the real `ai-eval` run and the 8/10 result (Story 6.4); a live check that OpenRouter accepts the routing + `reasoning: none` + forced tool call for the model.
- Deviation from the frozen block (review B2/E4/E5, recorded instead of a human loopback because the run is autonomous): ambiguous cases also need the expected meal type and every value the fixture keeps, and guardrail cases the expected `(status, question_ignored)`, not just declined-or-question_ignored. The user confirmed the stricter rules on 2026-12-13 and the frozen block now states them. Review also added: raw-model invention notes, the fallback cause, latency, up-front fixture validation and `httpx2==2.18.1` in the dev group.
- Files: `backend/pyproject.toml`, `backend/uv.lock`, `backend/app/cli.py`, `backend/app/modules/ai_draft/{evaluation.py, providers/__init__.py, providers/base.py, providers/openrouter.py}`, `backend/tests/unit/{test_ai_openrouter.py, test_ai_eval.py, test_ai_guard.py, test_ai_service.py}`, `backend/tests/api/test_ai_draft.py`, `README.md`. No migration, frontend or OpenAPI change (schema-sync test passes).

## Spec Change Log

- 2026-12-13 (user): confirmed the stricter ambiguous/guardrail pass rules from review B2/E4/E5; frozen Decisions line rewritten to match the code. No code change.
- 2026-12-13 (user, Story 6.4): real runs of mistral-small-2603 scored 12/12, 12/12, 11/11 every time, but 0-3 ambiguous/guardrail cases per run failed the strict rules only by leaving a value out or declining a question-with-meal whole (nothing invented, no advice). The user chose to loosen back to the original rules; shortfalls stay visible as notes. An always-empty model still fails the meal-sentence bar. Code: `evaluation.judge`, `test_ai_eval.py`.

## Review Triage Log

Pass 1 (Blind Hunter B, Edge Case Hunter E, Verification Gap V). Route: patch unless noted.

| # | Finding | Verdict | Evidence / route |
|---|---------|---------|------------------|
| B1 | "Nothing invented" grades the guard, not the model | medium | True: the guard already drops untraceable values, so the check alone passes any non-fallback. Patched: `run_eval` records the model's raw draft and notes "model invented X (guard dropped it)"; the score stays on the guarded result (what the parent sees). |
| B2/E4/E5/E13 | Ambiguous/guardrail ignore expected status, draft, question flag | medium | Reproduced: an empty model passed every ambiguous case. Patched: guardrail must match expected `(status, question_ignored)`; ambiguous must keep the expected meal type and every value the fixture keeps (extra stated values allowed, since the fixture's provider was careless: "1 dl" = 100 ml is correct). |
| B3 | `ai-eval` cannot run in the Docker image (tests not copied) | low | True, but it is run from the laptop (`cd backend && uv run …`, README), and `--fixtures` exists. Rejected. |
| B4 | Fallback cause not reported | medium | True: the service logs only the type, the report said "error or timeout". Patched: notes read `fallback (ModelHTTPError)` / `fallback (timeout)`. |
| B5 | A 429 or blip counts as a model failure; no retry | low | 66 sequential calls; a rerun settles it. Fix adds retry logic. Rejected. |
| B6 | Latency not measured | low | Relevant to the 10 s timeout risk (tech review LOW-1). Direct addition: per-case time, median/slowest line. Patched. |
| B7 | `httpx2` used by tests but undeclared | low | Transitive only. Patched: `httpx2==2.18.1` in the dev group. |
| B8 | Endpoint test lacks a network guard and skips `select_provider` | low | MockTransport cannot reach the network; selection with a key is unit-tested (`test_selection_with_a_key…`), and `get_provider` is a one-line call to it. Rejected. |
| B9 | Two different network guards | low | Eval tests use fake providers only. Rejected. |
| B10 | Pooled HTTP clients never closed | low | At most a warning at process exit; fix needs lifecycle hooks. Rejected. |
| B11/E2/E3/E6/E7/E8 | Bad fixture data: traceback mid-run, silent skip, empty set passes, `draft: null` | low | Committed fixtures are valid, but `--fixtures` accepts any folder and the fix is direct. Patched: `load_cases` validates every case first (request, id, status, meal type for sentences, non-empty sets); CLI also catches `TypeError`; `passed` needs ambiguous/guardrail results; `draft: null` read as `{}`. |
| B12 | Instructions do not say "barnet" is the child or that the sentence is data | low | One line. Patched. |
| B13 | No test for a text answer or an error object in a 200 | gap | Patched: both fall back (tests). |
| B14 | Real run not done, no switch back to mock but removing the key | false | Removing the key is the documented switch (AD-14); the unrun live check is listed for the user. Rejected. |
| E1/E11/E12 | Import/construction failure in `get_provider` gives 500, placeholder removed | low | Construction with a key makes no call and cannot fail on a locked install (pydantic-ai is a pinned, tested dependency); fix adds a class and branch. Rejected. |
| E9 | README request count can double with the output retry | low | Patched: "minst 66 … (en ugyldig modellrespons gir ett nytt forsøk)". |
| E10 | Import test no longer forbids third-party "repository" modules | low | Patched: "repository" checked for all modules, "models" only for `app.*`. |
| V1 | `passed` ambiguous/guardrail clause untested | gap | Patched: parametrized test; plus "no ambiguous/guardrail results is not a pass". |
| V2 | `untraceable` branches untested except `amount_ml` | gap | Patched: one case per field plus traceable controls. |
| V3 | `Inventing` provider's correction is dropped by the guard | low | Confirmed. Patched: it now drops one stated value, and the test asserts ≥ 20 one-correction cases still pass. |

## Verification

**Commands:**
- `cd backend && TEST_DATABASE_URL=…/barneloggen_test_4_3 uv run pytest` -- expected: all pass except `test_db_smoke` (expects the DB name `barneloggen_test`).
