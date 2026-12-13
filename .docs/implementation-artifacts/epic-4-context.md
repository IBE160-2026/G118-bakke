# Epic 4 Context: AI-assisted meal entry

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

The parent describes a meal in one sentence (typed or dictated), gets an editable AI Draft beside the sentence, fixes anything missing and confirms. Nothing is saved before the confirm tap, nothing the sentence did not say is ever kept, questions never get advice, and the whole flow works with no API key (Mock Mode) and falls back quietly when the real model fails. Final deadline 2026-12-15.

## Stories

- Story 4.1: A guard that only keeps what the sentence says
- Story 4.2: Draft endpoint in Mock Mode
- Story 4.3: Real model with a safe fallback
- Story 4.4: From sentence to confirmed meal
- Story 4.5: When the draft or the save fails

## Requirements & Constraints

- The AI never invents an amount, food, duration, side, content or time; unclear or vague values ("litt", "noe") stay blank and are listed as missing for the parent to fill. A fixed set of ambiguous sentences never yields a fabricated quantity or food.
- No medical advice, diagnosis or dosage guidance anywhere. Enforced by a fixed output schema with no free-text field, not by a disclaimer. Question/advice input ("er det normalt", "bør", "skal jeg") gets a fixed, descriptive, non-judgmental result.
- Drafts must be correct, or need at most one correction, in at least 8 of 10 test sentences per meal type.
- An AI Draft is never saved until the parent taps confirm; no code path persists a draft on its own.
- With no `OPENROUTER_API_KEY`, a deterministic mock answers with no network call; a timeout or provider error returns an empty, manually fillable draft and never blocks logging.
- Personal data never leaves the backend: the provider sees only the sentence (child's name and nickname replaced by "barnet"), an optional meal-type hint and the client's local time. Sentences and drafts are never logged.
- Safety logic (guard, lexicon, normalizer) is covered by pure unit tests with no DB and no network, driven by committed JSON fixtures.

## Technical Decisions

- **Placement:** `backend/app/modules/ai_draft/{lexicon.py, guard.py, schemas.py}` (4.1), later `service.py`, `router.py`, `providers/` (4.2–4.3). `guard.py` and `lexicon.py` import nothing from FastAPI, SQLAlchemy or other slices; shared pure helpers live in `core/text.py`. The `ai_draft` service is stateless and imports no repository or DB session.
- **Normalizer:** `core/text.py::normalize_name()` (NFC, trim, casefold, collapse whitespace) is the only normalizer, shared by `meals` (food upsert) and the guard.
- **Draft schema:** `MealDraft` uses the meal create contract's field names, all optional, with `time` (local `"HH:MM"` or null) in place of `started_at`; no free-text field. Enums: meal type `breastfeeding|bottle|solids`, side `left|right|both`, bottle content `expressed_breast_milk|formula`, units `ml, g, dl, ss, ts, stk`. Missing paths are flattened without the union tag (`items[0].amount`), the same form as the create endpoint's 422 paths.
- **Guard (runs on every provider output, mock included):** uses the bokmål lexicon (number words, `halv`, `kvart`, `½`, clock phrases `klokka N`, `halv N`, `kvart over/på N`, durations, enum words). Keeps a number only if it appears in the normalized sentence; a food only if it matches a normalized token span (optionally minus `-en/-et/-a/-ene`); side/content only if its word appears; `time` only if it matches a clock reading, 12-hour readings resolving to the most recent past occurrence from the client's local time; vague quantities become null; a stated end time counts as missing. A meal type found in the sentence overrides the hint.
- **Status:** `ok` (at least one field beyond `meal_type`/`time`), `empty` (nothing extracted), `declined` (question/advice by fixed lexicon, nothing extracted), `fallback` (provider failure or timeout, HTTP 200 with empty draft). Question plus data is `ok` with `question_ignored: true`.
- **Endpoint (4.2):** `POST /api/children/{child_id}/ai/meal-draft` with `{sentence, meal_type?, client_local_time}` → `{status, draft, missing[], question_ignored}`; child resolved via `require_owned_child`; per-user AI rate limit → 429 `rate_limited` (demo visitors share one bucket).
- **Providers:** `DraftProvider` protocol; `MockProvider` (deterministic, lexicon + fixed food list) when no key; `OpenRouterProvider` (pydantic-ai, `OPENROUTER_MODEL`, routing `zdr: true`, `data_collection: "deny"`, `allow_fallbacks: false`) when the key is set; timeout `AI_TIMEOUT_SECONDS` (default 10). `/api/health` reports `ai_mode` and model. `python -m app.cli ai-eval` reruns the fixtures against the real model and fails below 8/10 per type.
- **Fixtures:** `backend/tests/fixtures/{ai_sentences, ai_ambiguous, ai_guardrail}.json` run in default pytest (guard in 4.1, guard + MockProvider in 4.2).
- **Frontend (4.4–4.5):** the draft is a `useMutation` that seeds local form state once, never a cached query; sentence → draft → confirm are steps inside `mat/ny`; the same meal form and `toCreatePayload()` as the manual path; draft `time` resolved through `lib/time.ts::resolveDraftTime`; save only via `POST …/meals` with a client `id`.

## UX & Interaction Patterns

- Sentence step (screen 07): type picker as optional hint, "Beskriv det med en setning", sentence input, "Lag utkast", "Ingenting lagres før du har sjekket utkastet.", secondary "Fyll ut selv i stedet".
- Draft step (screens 08, 14, 15): "Sjekk utkastet" / "{type} · ikke lagret ennå", "Du skrev" quote, dashed role-fill draft card "Utkast"; each `missing[]` path shows as a dashed missing field with a note; "Lagre måltid" beside "Forkast".
- Fallback/empty (screen 16): info banner "Fikk ikke laget utkast nå", sentence kept, empty manual fields of the hinted type. Declined: one fixed descriptive bokmål text, no field filled. Save failure (screen 17): banner "Fikk ikke lagret", primary "Prøv igjen" resends the same `id`.

## Cross-Story Dependencies

- 4.1 reuses nothing yet but creates `core/text.py::normalize_name()`, which Story 3.1 (meals) reuses.
- 4.2 builds the MockProvider and endpoint on 4.1's guard and fixtures; it needs `require_owned_child` (Epic 1) and the rate limiter.
- 4.4–4.5 need the meal form, `toCreatePayload()` and `POST …/meals` from Epic 3 (Stories 3.1–3.2).
