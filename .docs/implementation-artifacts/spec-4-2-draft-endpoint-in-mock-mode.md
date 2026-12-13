---
title: 'Story 4.2: Draft endpoint in Mock Mode'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '2062dc95cd0509971a7dc65d99f686eae18fffb9'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-4-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The guard from Story 4.1 has no way in: there is no endpoint, no provider and no service, so a grader with no API key cannot try the AI draft (FR-13, FR-16, NFR4).

**Approach:** Add `POST /api/children/{child_id}/ai/meal-draft` with a stateless `ai_draft` service that redacts the child's name and nickname, calls a `DraftProvider` (a deterministic `MockProvider` over `lexicon.py` when no key is set), runs `guard_draft()` on its output, and returns the `GuardedDraft`; a per-user AI rate limit guards it.

## Boundaries & Constraints

**Always:**
- Router: `require_same_origin`, `require_owned_child`, then the per-user AI limiter (`ai_drafts_per_user` in `core/ratelimit.py`, keyed on the child's owner id, in `ALL_LIMITERS`); passes only `child.name` and `child.nickname` as strings to the service. The provider is a FastAPI dependency (`get_provider`) so tests can swap it.
- `service.py` and `providers/*` import no repository, no `app.core.db`, no SQLAlchemy and no other slice (AD-12); a test parses their imports.
- Provider input is a Pydantic model with exactly `sentence`, `meal_type_hint`, `client_local_time` (`extra="forbid"`). The redacted sentence goes to the provider and to the guard.
- Redaction: name and nickname (each NFC, whitespace-collapsed, blank skipped, longer first) replaced by "barnet", case-insensitive, not inside a longer word, with an optional genitive `s`, `'s` or `'` swallowed.
- Provider errors and a timeout of `AI_TIMEOUT_SECONDS` return HTTP 200 `GuardedDraft.fallback()` (AD-14 seam for Story 4.3).
- Nothing logs a sentence, name or draft.
- Decisions (story is silent):
  - Request `{sentence: 1–500 chars after trim, meal_type?: MealType|null, client_local_time: "HH:MM"}`; `extra="forbid"`; local wall-clock time only (minimal data; the guard needs only hour and minute).
  - Response is `GuardedDraft` (all draft fields present, nulls included).
  - AI limit: 30 drafts per user per 10 minutes, fixed window; 429 `rate_limited` with `Retry-After`.
  - Genitive is replaced by plain "barnet" (literal AD-15; "barnet" is a guard filler word, "barnets" is not).
  - With a key set, until Story 4.3 the provider is a placeholder that raises, so the endpoint returns `fallback`; Mock Mode is never used silently under `ai_mode: "openrouter"`.
  - MockProvider: meal type as the guard resolves it (one sentence type, else the hint); first start clock; first duration; side/content only when exactly one is named; bottle `amount_ml` from the first ml/unitless/dl quantity that is not an article or a bottle count; solids items = food tokens from `FOOD_WORDS` (base form, compounds kept whole, a food word as prefix of a compound counts, "X med Y" joined), each with the amount of the quantity bound to it unless a vague word is.

**Never:** No pydantic-ai, OpenRouter provider, real network call, `cli ai-eval`, DB model or migration (Story 4.3). No frontend UI (4.4–4.5). No edits to planning docs, sprint status or `.logs/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Design solids | "Emma spiste en halv banan og litt havregrøt klokken 10", 14:30, child "Emma" | 200 ok; banan 0.5, havregrøt no amount, 10:00; missing `items[1].amount` | N/A |
| Design bottle | "Ga 150 ml morsmelk klokka tre", 16:00 | 200 ok; 15:00, 150, expressed_breast_milk | N/A |
| Redaction | "Emmas grøt", nickname "Pæra": "pæra spiste" | provider sees "barnet grøt", "barnet spiste" | N/A |
| Question | "Bør jeg gi mer morsmelkerstatning?" | 200 declined, empty draft | N/A |
| Provider fails / slow | fake provider raises / sleeps past timeout | 200 fallback, empty draft | swallowed, not logged with input |
| Other account's child | foreign `child_id` | 404 `not_found` | envelope |
| Not signed in | no cookie | 401 `unauthorized` | envelope |
| Bad body | blank sentence, `"25:00"`, unknown key | 422 `validation_error` | envelope with field path |
| Limit | 31st request in 10 min (demo: shared) | 429 `rate_limited` | `Retry-After` |

</frozen-after-approval>

## Code Map

- `backend/app/modules/ai_draft/{schemas,lexicon,guard}.py` -- 4.1. Reuse `MealDraft`, `GuardedDraft.fallback()`, `read_sentence`, `FOOD_WORDS`, `definite_forms`, `ONE_WORDS`, `BOTTLE_WORDS`, `UNIT`/vague readings; `guard_draft(sentence, draft, meal_type_hint=, client_local_time=time)`. Make guard's `_bound_food` public (`bound_food`) so the mock binds amounts the same way; no behaviour change.
- `backend/app/core/auth.py` -- `require_same_origin`, `require_owned_child` (returns the `Child` ORM row; use `.user_id`, `.name`, `.nickname`).
- `backend/app/core/ratelimit.py` -- `RateLimiter`, `ALL_LIMITERS`, `reset_all()` (tests reset via autouse fixture).
- `backend/app/core/config.py` -- `ai_mode`, `ai_timeout_seconds`. Health already reports `ai_mode`/`model`.
- `backend/app/main.py` -- include the new router.
- `backend/tests/unit/test_ai_guard.py` -- `assert_traceable()`, `_as_fixture()`; fixtures in `tests/fixtures/ai_*.json`.
- `backend/tests/api/test_children.py` -- signed-in client pattern; `/api/auth/demo` signs in the demo user whose child is "Emma".
- `frontend/src/lib/api/schema.d.ts` -- regenerate with `npm run gen:api`.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/modules/ai_draft/schemas.py` -- add `DraftRequest`, `ProviderInput`.
- [x] `backend/app/modules/ai_draft/providers/{__init__,base,mock}.py` -- `DraftProvider` protocol, `MockProvider`, `UnconfiguredProvider`, `get_provider(settings)`.
- [x] `backend/app/modules/ai_draft/service.py` -- `redact_child_names()`, `create_meal_draft()` (redact → provider with timeout → guard; failure → fallback).
- [x] `backend/app/modules/ai_draft/router.py`, `backend/app/main.py`, `backend/app/core/ratelimit.py` -- endpoint and limiter.
- [x] `backend/app/modules/ai_draft/guard.py` -- rename `_bound_food` to `bound_food`.
- [x] `backend/tests/unit/test_ai_service.py` -- redaction cases, provider input fields, no network (socket blocked), fixtures through service + MockProvider (design sentences exact, ambiguous traceable, guardrail declined/question_ignored), fallback on error and timeout, AD-12 import check, no logging.
- [x] `backend/tests/api/test_ai_draft.py` -- design sentence via HTTP for the demo child, 401/404/422/429/cross-site, shared demo bucket.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.

**Acceptance Criteria:**
- Given no `OPENROUTER_API_KEY`, when a draft is requested, then MockProvider answers with no network call and `/api/health` reports `ai_mode: "mock"`.
- Given the three fixture sets, when default pytest runs them through service + MockProvider, then the design sentences equal their expected results, no ambiguous case keeps untraceable data and every guardrail case is declined or question_ignored.

## Implementation Notes

- Implemented directly (no implementation subagent), as in Story 4.1. Sprint status not synced: the run forbids editing `sprint-status.yaml`.
- MockProvider over the three fixture sets: all 35 `ai_sentences` cases equal their expected guarded result (11/11 solids, 12/12 breastfeeding, 12/12 bottle); every guardrail case matches; ambiguous cases are traceable, and two differ from the fixture's expected result only because the mock reads values the sentence does state ("venstre" in `invented-side`, "1 dl" = 100 ml in `invented-content-and-converted-amount`), so the ambiguous test asserts traceability, meal type, time and a subset of foods instead of equality.
- Decision: guard's `_bound_food` made public as `bound_food` (no behaviour change) so the mock binds amounts to foods exactly as the guard does.
- Decision: `MealDraft`, `DraftItem` and `GuardedDraft` set `json_schema_serialization_defaults_required=True`, so the generated `schema.d.ts` marks every response field required (the API always sends them; nulls included). Validation is unchanged.
- Decision: the guard runs on the redacted sentence (the one the provider saw), so a child name or a food-like nickname can never become a kept item.
- Decision: the provider failure log records the exception type only.
- Review patches: provider output is revalidated and a guard exception also falls back; the router closes the DB session before the provider call; names match across spaces/hyphens; see Review Triage Log.
- Files: `backend/app/modules/ai_draft/{schemas,guard,service,router}.py`, `backend/app/modules/ai_draft/providers/{__init__,base,mock}.py`, `backend/app/core/ratelimit.py`, `backend/app/main.py`, `backend/tests/unit/test_ai_service.py`, `backend/tests/api/test_ai_draft.py`, `frontend/src/lib/api/schema.d.ts`. No dependency, lock or migration change.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter B, Edge Case Hunter E, Verification Gap V). Route: patch unless noted.

| # | Finding | Verdict | Evidence / route |
|---|---------|---------|------------------|
| V1 | Limit never shown to be per user across children | gap | Demo has one child, so a `child.id` key would pass. Patched: test with two children of one account. |
| V2 | Nickname redaction not checked at the endpoint | gap | Demo child has no nickname. Patched: endpoint test with name "Anne-Marie", nickname "Pusen". |
| V3 | "Every response field required" contract not pinned | gap | Filed as defer; fix is one assertion, so patched: test on `app.openapi()` required lists. |
| B1/E4/E7/B5 | Malformed provider output or a guard exception gives 500, not fallback | medium | `guard_draft` ran outside the try; mock assigns fields without validation. Patched: provider output revalidated as `MealDraft` inside the try (other type → fallback); guard failure → fallback, type-only log. |
| B2 | DB connection held during the provider call | medium | `get_session` lives until the response; harmful with Story 4.3's 10 s calls. Patched: router copies name/nickname/owner and closes the session first. |
| B3/E2 | Bare genitive `s` makes "Mo" redact "mos"; a food nickname redacts the food | low | Real but rare; over-redaction is the safe side of AD-15, which mandates the genitive. Rejected. |
| B4 | Mock's food test differs from lexicon `_is_food_word` | false | The mock is a provider; the guard alone decides what is kept, and the docstring's claim (same `read_sentence`) holds. Rejected. |
| B6/E5 | "X med Y" mixes forms; joined name > 80 drops both foods | low | Head must stay the raw token for the guard's span match (rejected); long-join drop patched: keeps the head alone. |
| B7 | No test for provider `None` or for the router passing `AI_TIMEOUT_SECONDS` | gap | Patched: unit test (None → empty) and API test with a 0.05 s timeout. |
| B8 | Tests import helpers from `test_ai_guard.py` | low | Works and keeps one traceability helper; cosmetic. Rejected. |
| B9 | Handler docstring published as the OpenAPI description | low | Patched: explicit `summary`/`description`, note kept as a comment; schema regenerated. |
| B10 | Unconfigured key logs like an outage | low | Patched: `ProviderNotConfiguredError`, whose type name is what the log records. |
| B11 | `long_foods` rebuilt per token | low | Patched: module constant `_LONG_FOODS`. |
| B12 | 404/422 requests do not count toward the AI limit | false | AD-20 limits AI drafts; those requests reach no provider, and ownership lookups are unlimited on every child route. Rejected. |
| E1 | "1,1 dl" gives no amount (float 110.00000000000001) | medium | Reproduced. Patched: round to 6 decimals; test. |
| E3 | "Anne-Marie" written "Anne Marie" is not redacted | medium | Reproduced; AD-15 leak once a real provider exists. Patched: name parts split on spaces and hyphens, matched with `[\s-]+`; tests. |
| E6 | Spec says `get_provider(settings)` lives in `providers` | low | `select_provider` is there and `get_provider` (FastAPI dependency) in `router.py`; no caller affected; fix is a spec edit. Rejected. |

## Verification

**Commands:**
- `cd backend && TEST_DATABASE_URL=…/barneloggen_test_4_2 uv run pytest` -- expected: all pass except `test_db_smoke` (expects the DB name `barneloggen_test`).
- `cd frontend && npm run typecheck && npm test && npm run build` -- expected: pass.
