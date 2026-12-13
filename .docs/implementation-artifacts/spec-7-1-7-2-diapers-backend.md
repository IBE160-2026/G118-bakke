---
title: 'Stories 7.1 + 7.2: diaper entries in the API and demo diapers for four weeks'
type: 'feature'
created: '2026-12-13'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'f747d186ccf3de0354d4c507aa23068116dc5424'
context:
  - '{project-root}/.docs/planning-artifacts/epics.md'
  - '{project-root}/.docs/planning-artifacts/architecture/architecture-G118-bakke-2026-12-12/ARCHITECTURE-SPINE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic 7 (course correction 2026-12-13) brings diaper logging back into the release. The backend has no diaper slice, the overview cannot return diapers, and the demo child has none.

**Approach:** Add a `diapers` slice that mirrors `sleep`/`meals` (model, migration `0005_diapers`, repository, schemas, service, router with POST + DELETE, AD-26 idempotent create), extend the overview with `diapers[]` and `last_diaper_changed_at`, generate about four weeks of fictional diapers in the pure seed generator and write them through the diapers service in `reset-demo`, then regenerate `schema.d.ts`. Both stories ship together at the delegating agent's request (keep all goals).

## Boundaries & Constraints

**Always:** API names, enum values, migration name and endpoints exactly as epics.md Epic 7 (contract for the frontend agent). Create order as meals: client-id lookup → 422 rules → child lock → client-id re-check → insert. Every repository lookup that serves a route filters by `child_id` (AD-5). Instants in UTC with `Z`. Generator stays pure (stdlib + slice `domain` modules only) and deterministic per "now"; the diapers of a calendar day come from their own per-day RNG, so sleeps and meals are unchanged.

**Never:** PATCH route; any frontend change other than the regenerated `schema.d.ts`; touching sprint-status, `.logs/`, planning artifacts or `deferred-work.md`; the `barneloggen` / `barneloggen_test` databases; the root `.env`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Create | `{changed_at, kind:"dirty", colour:"brown", consistency:"soft", comment:"  x "}` | 201 `{id, child_id, changed_at, kind, colour, consistency, comment:"x"}` | N/A |
| Blank comment | `comment:"   "` | stored null | N/A |
| Wet with colour/consistency | `kind:"wet", colour:"green"` | 422 `validation_error`, `fields.colour` (and/or `consistency`) | nothing stored |
| Future | `changed_at` > now + 5 min | 422 `in_future`, `fields.changed_at` | nothing stored |
| Naive / numeric time | `"2026-12-13T10:00:00"` or `1765...` | 422 `validation_error` on `changed_at` | — |
| Long comment | 501 chars after trim | 422 on `comment` | — |
| Retry | same client `id`, same child | 200 with the stored entry, payload ignored | — |
| Id of another child/user | id stored under another child | 409 `conflict` | — |
| Ownership | other account's child / no session | 404 / 401 | — |
| Delete | existing or already gone id | 204 | — |

</frozen-after-approval>

## Code Map

- `backend/app/modules/meals/{models,repository,schemas,service,router}.py` -- pattern: `_replay` via `child_id_of`, `lock_child` FOR NO KEY UPDATE, `now()` patch point, `FUTURE_TOLERANCE`, core-table one-statement read with a `max()` subquery LEFT JOIN.
- `backend/app/modules/sleep/schemas.py` -- `_to_utc`, `iso_text_only`, field description on client `id`.
- `backend/app/modules/children/schemas.py` -- `clean_text` rules (NFC, trim, NUL/surrogate refused) to mirror (no cross-slice import).
- `backend/alembic/versions/0004_meals.py` -- migration style; `0005_diapers` revises `0004_meals`.
- `backend/app/modules/overview/{schemas,service}.py` -- add fields; read diapers only via `app.modules.diapers.repository`.
- `backend/app/main.py` -- include the router.
- `backend/app/seed/generator.py` / `demo.py` -- add `generate_demo_diapers`; `_draw_day`, `_night`, `_local`, `_cutoff_and_today`, `EMPTY_DAY_OFFSET`.
- Existing tests to extend: `tests/api/test_overview.py` (empty shape, statement count, import boundary), `tests/unit/test_seed_generator.py::test_generator_is_pure`, `tests/api/test_demo_meals.py` style for a new demo diapers API test.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/modules/diapers/{__init__,domain,models,repository,schemas,service,router}.py` -- new slice
- [x] `backend/alembic/versions/0005_diapers.py` -- table, CHECKs (kind, colour, consistency, wet ⇒ colour/consistency NULL), index `(child_id, changed_at)`
- [x] `backend/app/main.py` -- register router
- [x] `backend/app/modules/overview/{schemas,service}.py` -- `last_diaper_changed_at`, `diapers[]`
- [x] `backend/app/seed/generator.py`, `backend/app/seed/demo.py` -- demo diapers
- [x] `backend/tests/api/test_diapers.py`, `backend/tests/api/test_demo_diapers.py`, `backend/tests/unit/test_seed_diapers.py`, overview and purity tests updated
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate; run `npm run typecheck`

**Acceptance Criteria:**
- Given the overview, when diapers exist, then `diapers[]` holds window diapers ordered `(changed_at, id)` and `last_diaper_changed_at` is the latest whatever the window, read in one statement.
- Given `reset-demo` at any "now", then the demo child gets 5–8 diapers per full day for 28 days, mostly wet, dirty/both with colour and consistency, a few comments, all ≤ now − 1 min, none on the empty day, at least one today.

## Design Notes

Per day (diaper RNG seeded per local day): five fixed changes (after the morning feed, after nap 1, before nap 2, after nap 2, before bed), one optional afternoon change (after a catnap or after dinner) and one optional night change inside a kept night waking; at most 8 per local day. When now is so early that today has no planned diaper before the cutoff (00:05, 06:00 before wake-up), the generator adds one wet change at the cutoff, so the band always shows a diaper right after "Prøv demo".

## Verification

**Commands:**
- `TEST_DATABASE_URL=…/barneloggen_test_bleie_be uv run pytest -q -p no:cacheprovider` (in `backend/`) -- expected: all green
- `npm run typecheck` (in `frontend/`) -- expected: only errors in frontend test fixtures that build an `Overview` without the two new fields (owned by Story 7.5), if any

## Implementation Notes

- Implemented inline by the delegated build agent (no separate implementation subagent); review done inline against the three review lenses instead of three reviewer subagents, and the spec was approved by delegation (no human checkpoint available).
- The worktree started on `main`; it was fast-forwarded to `feature/bleier` (f747d18) to get Epic 7 in `epics.md`.
- Epic context compilation (`epic-7-context.md`) skipped: the Epic 7 section of `epics.md` was read directly.
- `DiaperResponse` carries `child_id` (Epic 7 contract), unlike `SleepResponse`/`MealResponse`.
- AD-26: an id stored under another child of the same user is also 409 (as sleeps and meals; spine AD-26 "another child").
- Comment cleaning mirrors `children.schemas.clean_text` inside `diapers.domain` (no cross-slice import).
- `test_demo_sleeps.py` and `test_demo_meals.py` stub out the demo diapers, as `test_demo_sleeps.py` already stubs the meals, to keep the suite fast; `test_demo_diapers.py` stubs the meals.
- Overview fields are required in the OpenAPI (like the existing ones), so 7 `Overview` literals in 4 frontend test files (`tests/unit/{board,day-view,sleep-new,week}.test.tsx`) no longer typecheck until they add `last_diaper_changed_at: null, diapers: []`; left for the frontend story (7.5) because this build may not touch frontend files other than `schema.d.ts`.
- Migration round trip (downgrade to 0004, upgrade to head) checked by hand on the test database.

## Spec Change Log

## Review Triage Log

| Finding (inline review) | Verdict | Evidence / route |
|---|---|---|
| Out-of-range `changed_at` (year 1 / 9999 with offset) had no test | low | `_to_utc` already turns OverflowError into 422; two parametrized cases added to `test_invalid_create_is_422_validation_error` (patch). |
| Generated `Overview` literals in frontend unit tests miss the two new required fields | medium | `npm run typecheck` reports TS2739 in 4 test files; fix is outside this build's allowed files, reported to the caller for Story 7.5 (not written to deferred-work.md, which this build may not edit). |
| Afternoon or night change could fall inside a sleep | false | Every day slot lies in an awake window by construction (nap and bedtime bounds); `test_realistic_mix_for_a_nine_month_old` checks no day change is inside a nap; the night change is at a kept waking. |
| A night change could land on the empty day | false | `_night` drops a waking whose second part starts on the empty day, and `generate_demo_diapers` filters the empty day again; the 730-day test asserts zero diapers on it. |
| Two-stage AD-26 re-check without the lock could 500 on a same-id race | false | Same create order as meals (lookup, lock, re-check); `test_concurrent_retries_with_the_same_id_store_one_diaper` gives created + replayed. |
