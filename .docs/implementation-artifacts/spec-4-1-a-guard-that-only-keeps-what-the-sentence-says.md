---
title: 'Story 4.1: A guard that only keeps what the sentence says'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'fa043fc51639f4273e49c887e50f84d66aaef773'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-4-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An AI provider can invent amounts, foods, sides, times or advice. Before any provider exists, Barneloggen needs a deterministic check that keeps only what the parent's own bokmål sentence states (FR-15, NFR7).

**Approach:** Pure Python: a shared `normalize_name()`, a bokmål lexicon that reads a sentence into typed readings (quantities, durations, clock readings, enum words, question markers), the fixed `MealDraft` schema and its guarded result, and a guard that filters a provider's `MealDraft` against those readings, lists missing paths and computes the status. Driven by three JSON fixture sets in pure unit tests.

## Boundaries & Constraints

**Always:**
- `lexicon.py`, `guard.py` and `core/text.py` import only the standard library, `app.core.text` and (guard only) the slice's own `schemas.py`; never FastAPI, SQLAlchemy or other slices. `schemas.py` uses Pydantic only.
- Guard API: `guard_draft(sentence, draft: MealDraft | None, *, meal_type_hint=None, client_local_time: datetime | time) -> GuardedDraft`. A provider output passes straight in; `None` means "provider gave nothing".
- `MealDraft` (`extra="forbid"`): `meal_type`, `time` (`"HH:MM"` or null), `duration_minutes`, `side`, `amount_ml`, `bottle_subtype`, `items[]{name, amount, unit}`; all optional; no free-text field. `GuardedDraft {status: ok|empty|declined|fallback, draft, missing[], question_ignored}` with flattened paths (`items[0].amount`). Enum values exactly as in the spine.
- The guard only removes or replaces with sentence-derived values; it never adds a field the provider did not fill (except replacing a matched 12-hour time with its resolved reading and a unit with the quantity's stated unit).
- Decisions (from AD-10/AD-13, recorded here because the story is silent):
  - `MealDraft` has no `ended_at`; a stated end time only blanks `time`.
  - Meal type: exactly one type evidenced by the sentence wins; several → the hint, else the provider's, if among them, else null; none → the hint, else null. The provider's type alone is never kept.
  - Fields that do not belong to the resolved meal type are dropped; with no meal type the draft keeps nothing but `time`, and `missing` is `["meal_type", "time"?]`.
  - `missing` per type: breastfeeding `time, duration_minutes, side`; bottle `time, amount_ml, bottle_subtype`; solids `time`, `items` when no item survives, and `items[i].amount` per item without an amount (no unit paths, matching screen 08).
  - `empty` when no field other than `meal_type`/`time` survives (the draft may still carry them); `declined` (question marker, nothing extracted) returns an empty draft and empty `missing`.
  - Design sentence "Ga 150 ml morsmelk klokka tre" (screen 15 shows 15:00) is fixtured with client local time 16:00, since AD-13 resolves 12-hour readings to the most recent past occurrence.

**Never:** No MockProvider, provider protocol, endpoint, router, service, rate limit, DB model or migration (Stories 4.2–4.3). No logging of sentences or drafts. No changes to planning docs or sprint status.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Solids design | "Emma spiste en halv banan og litt havregrøt klokken 10", 14:30 | solids, time 10:00, banan 0.5 no unit, havregrøt amount null; missing `items[1].amount`; ok | N/A |
| Breastfeeding design | "Ammet på venstre side i et kvarter" | breastfeeding, 15 min, left; missing `time`; ok | N/A |
| Bottle design | "Ga 150 ml morsmelk klokka tre", 16:00 | bottle, 15:00, 150, expressed_breast_milk; missing []; ok | N/A |
| Invented data | provider adds amount 2, food "eple", side right not in sentence | each dropped and listed in missing | N/A |
| End time | "Ammet ferdig klokka 10", provider time 10:00 | time null, `time` in missing | N/A |
| Question only | "Er det normalt at hun spiser lite?" | declined, empty draft | N/A |
| Question + data | "Ga 120 ml morsmelk, er det nok?" | ok, question_ignored true | N/A |
| Nothing said | "Hei" / provider None | empty | N/A |

</frozen-after-approval>

## Code Map

- `backend/app/core/` -- holds config/db/errors/logging; add `text.py` here (spine layout lists it). Nothing in core imports from modules.
- `backend/app/modules/` -- slices are packages with `__init__.py` (see `health/`). Create `ai_draft/` package.
- `backend/tests/unit/` -- pure tests (`test_config.py` style, plain functions). `tests/conftest.py` defines DB fixtures lazily, so unit tests run without Postgres.
- `backend/tests/fixtures/` -- does not exist yet; create.
- `backend/pyproject.toml` -- no new dependencies needed (Pydantic already pinned). Do not touch `uv.lock`.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/core/text.py` -- `normalize_name()` (NFC, casefold, NFC, collapse/trim whitespace) -- shared normalizer for Story 3.1 and the guard (AD-11).
- [x] `backend/app/modules/ai_draft/__init__.py`, `schemas.py` -- enum `Literal`s, `DraftItem`, `MealDraft`, `GuardedDraft` (+ `GuardedDraft.fallback()`) -- AD-10/AD-13 schema.
- [x] `backend/app/modules/ai_draft/lexicon.py` -- tokenizer and `read_sentence()` returning typed readings with token positions: numbers (digits, decimal comma, number words incl. compounds, `halv`, `en halv`, `halvannen`, `kvart`, `½`), units, durations, clock readings (prefix `klokka/klokken/kl`, `HH:MM`, `halv N`, `kvart over/på N`, `M over/på (halv) N`, end-marked), side/content/meal-type words, vague words, question/advice markers; plus the set of lexicon words that can never be a food.
- [x] `backend/app/modules/ai_draft/guard.py` -- `guard_draft()` per Boundaries: food span matching with definite suffixes, amount bound to the nearest quantity in the item's clause, vague → null, units from the sentence, ml conversion from dl, 12-hour resolution, meal-type resolution, missing and status.
- [x] `backend/tests/fixtures/ai_sentences.json`, `ai_ambiguous.json`, `ai_guardrail.json` -- entries `{id, sentence, meal_type_hint?, client_local_time, provider_draft, expected}`; ≥10 per type in `ai_sentences` incl. the three design sentences; ambiguous drafts contain fabrications.
- [x] `backend/tests/unit/test_text.py`, `test_ai_lexicon.py`, `test_ai_guard.py` -- normalizer cases, lexicon readings, fixture-driven guard tests, invariant check (every kept number/food/enum/time traceable to the sentence), a hostile "fill everything" provider, schema has no free-text field, import-purity check.

**Acceptance Criteria:**
- Given the three fixture files, when `uv run pytest tests/unit` runs with no DB and no network, then every `ai_sentences` entry equals its expected guarded result, no `ai_ambiguous` entry keeps a quantity or food absent from the sentence, and every `ai_guardrail` entry is `declined` or `question_ignored`.
- Given `lexicon.py` and `guard.py`, when their imports are inspected, then none come from FastAPI, SQLAlchemy or another slice.

## Implementation Notes

- Implemented directly (no implementation subagent), per the run's instructions. Sprint status was not synced: the run forbids editing `sprint-status.yaml`.
- Decision: meal-type evidence comes from lexicon words only (meal-type verbs/nouns, bottle content words and a fixed `FOOD_WORDS` list, compounds such as "eplemos" included), not from provider items, so a hostile provider cannot turn any sentence word into "solids". `FOOD_WORDS` lives in `lexicon.py` so Story 4.2's MockProvider can reuse it.
- Decision: with a question marker, only a kept amount or duration counts as data (`ok` + `question_ignored`); a question that only names a food, side or content ("Bør jeg gi mer morsmelkerstatning?") is `declined`. Stricter reading of AD-13's "question plus data".
- Decision: food matching also strips indefinite plurals `-er/-r` and keeps e-stems (`eplet`/`eplene` → `eple`), beyond AD-13's `-en/-et/-a/-ene`; still sentence-side only. A food name may not contain number, unit, clock, enum, vague or question words, nor consist only of filler words.
- Decision: an item's amount is kept only if a quantity bound to that food (nearest food after it in the same clause, else the nearest before it, across a comma) has that value; a vague word bound to the food nulls it. Bottle `amount_ml` accepts a quantity in ml, unitless, or in dl (×100). Clock and duration numbers are never quantities.
- Decision: 12-hour readings: hours 1–12 (not written with a leading zero) are ambiguous; "exactly now" counts as past.
- Review pass 1 patches: see Review Triage Log. Additional decisions from it: day parts settle 12-hour readings (provider may give either half; the day part decides); negated foods are dropped; counting nouns and ranges never give an amount; `fra/ved/til` + hour read as clocks.
- Files: `backend/app/core/text.py`, `backend/app/modules/ai_draft/{__init__,schemas,lexicon,guard}.py`, `backend/tests/fixtures/{ai_sentences,ai_ambiguous,ai_guardrail}.json`, `backend/tests/unit/{test_text,test_ai_lexicon,test_ai_guard}.py`. No dependency or lock changes.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter, Edge Case Hunter, Verification Gap). Route: patch unless noted.

| # | Finding | Verdict | Evidence / route |
|---|---------|---------|------------------|
| E1/E2 | Superscript digit after a clock cue crashes (`int('²')`) | high | `'²'.isdigit()` is True; `_hour_number` used `isdigit`. Patched to `isdecimal`; regression test. |
| E3/E9 | "Ga en flaske" / "2 flasker" kept as `amount_ml` 1/2 | medium | `_is_stated_ml` accepted any unitless quantity. Patched: skip lone articles and bottle counts. |
| E4 | "for en time siden" read as a 60-min duration | medium | Patched: a duration followed by "siden" is consumed, not kept. |
| E5/B12 | "en del", "en smule", "et glass" accept amount 1 | medium | Patched: `del/smule/skvett` vague, counting nouns (see B11). |
| E6/E10 | Provider symbols/emoji survive in a kept food name | medium | Name was the provider string. Patched: kept name = the provider's tokens joined. |
| E7/B2 | Any non-food sentence word ("dag", child name) kept as a food | low | Patched the cheap part: day words, mealtimes, "igjen", "nå" added to filler words; child names are replaced by "barnet" in Story 4.2 (AD-15). |
| E7/B3 | Truncated stems ("pot" from "potet") accepted | low | Rejected: needs a provider to emit a non-word; fix needs a base-form dictionary. |
| E8/E11 | Bare "kvart banan" not read as 0.25 | low | Patched: one line in `parse_number`. |
| V1 | Provider type among several sentence types (no hint) untested | gap | Patched: test added. |
| V2 | Two spellings of one mention untested | gap | Patched: test added. |
| V3 | Number/clock token as food name untested | gap | Patched: test added. |
| V4 | Bottle amount in a non-ml unit untested; traceability helper too loose | gap | Patched: fixture `spoon-amount-is-not-ml`, helper counts only ml/unitless/dl. |
| V5 | Side-only `ok` status untested | gap | Patched: fixture `breastfeeding-side-only`. |
| B1 | "klokka ti på venstre side" loses the clock | high | Offset branch returned None instead of falling through. Patched; test. |
| B4 | "1/2" read as 1 and 2; ranges accept either end | medium | Patched: slash fractions are one number; ranges are vague. |
| B5 | Negation ("spiste ikke banan") keeps the food | medium | Patched: a food bound to a negation word is dropped; fixture `refused-food`. |
| B6 | "klokka tre i natt" turned a correct 03:00 into 15:00 | medium | Patched: day parts settle 12-hour readings. |
| B7 | "ettermiddag", "frokost" count as solids evidence | medium | Patched: mealtime nouns and `middag` removed from solids evidence; day parts excluded. |
| B8 | Single-word markers ("normal", "farlig", "tips") flag statements | medium | Patched: removed; multi-word forms kept. |
| B9 | A question with a number ("bare 50 ml?") yields `ok` + `question_ignored` | false | Specified by AD-13 ("question plus data → ok with question_ignored"). Rejected. |
| B10 | "venstre og høyre" not read as `both` | false | AD-13 keeps an enum only if its word appears. Rejected. |
| B11 | Counting nouns ("to biter banan") change meaning | medium | Patched: a number before a counting noun is never an item amount. |
| B13 | Missing food/breastfeeding words; ASCII spellings | low | Patched word additions; ASCII spellings rejected (low, adds complexity). |
| B14 | Start times without "klokka" ("fra 10") not read | medium | Patched: `fra/ved/til` + hour read as a clock when no amount word follows; `til` marks an end. |
| B15 | Traceability helper reuses the lexicon | low | Rejected: fixture expectations are hand-written and independent; helper tightened under V4. |
| B16 | Hostile test never misplaces real sentence values | gap | Patched: wrong-field tests for bottle and solids. |
| B17 | Kept names not canonical ("bananen" vs "banan") | low | Deferred to Story 3.1/4.4 (food upsert decides canonical form). |
| B18 | Timezone-aware datetime uses its own wall time | false | The wall time in the client's offset is its local time; AD-7 says the client sends local time. Rejected. |
| B19 | A two-meal sentence keeps one meal | false | One draft per sentence by design (AD-13 meal-type rule). Rejected. |
| B20 | Spec wording vs imports; dropped food has no missing path | low | Rejected: fix is a spec edit; intent (no FastAPI/SQLAlchemy/other slices) holds and is tested. |
| B21 | Spec records no verification result | low | Rejected: process; results are in the final report. |

## Verification

**Commands:**
- `cd backend && uv sync && uv run pytest tests/unit` -- expected: all pass, no DB needed.
