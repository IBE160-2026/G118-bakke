---
title: 'Story 3.1: Meal entries with one create contract'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '4b840dafbc7c3fefabc1aaeae4dc1d120adb5e7a'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-3-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing can store a meal yet. The manual form (3.2), the Mat tab (3.3), the demo seed (3.4) and the AI-draft confirm (4.4) all need one meal API whose create contract, food catalog keys and overview shape are fixed once (AD-10, AD-11, AD-25, AD-26).

**Approach:** Add the backend `meals` slice: migration `0004_meals` (`meal_entries`, `foods`, `meal_items`), `POST /api/children/{child_id}/meals` (discriminated union on `meal_type`), `DELETE /api/children/{child_id}/meals/{id}`, food upsert keyed on `normalize_name()`, and fill the overview's `meals[]` and `last_meal_started_at`. Frontend: only the regenerated `schema.d.ts` and overview type exports.

## Boundaries & Constraints

**Always:**
- Create variants: `BreastfeedingCreate {started_at, ended_at | duration_minutes, side?}` (exactly one of `ended_at`/`duration_minutes`; stored as `ended_at = started_at + duration`), `BottleCreate {started_at, amount_ml, bottle_subtype}` (both required), `SolidsCreate {started_at, items[1..20]{name, amount?, unit?}}`. Same field names and limits as `MealDraft` (`duration_minutes` 1–600, `amount_ml` 1–2000, item `name` 1–80 chars after trimming, `amount` > 0 and ≤ 10 000, `unit` in `ml, g, dl, ss, ts, stk`). Optional client `id` on every variant; unknown fields ignored.
- Create order (as sleep): client-id lookup (same child → 200 stored meal, payload ignored; other child → 409 `conflict`) → 422 rules → child lock `FOR NO KEY UPDATE` → client-id re-check → food resolution/upsert → insert. Router commits; 201 on create.
- 422 field paths are flattened without the union tag (`items[0].amount`, `amount_ml`); a missing/unknown `meal_type` → `fields.meal_type`. Times need an offset; out-of-range → 422. `in_future` (> server now + 5 min) carries `fields` keyed by the field the client sent (`started_at`, `ended_at` or `duration_minutes`). `ended_at <= started_at` → 422 `validation_error` on `ended_at`. No new error codes.
- Food key = `normalize_name(name)`; display name = the first spelling, trimmed and whitespace-collapsed (case kept). Upsert in the create transaction with `ON CONFLICT (user_id, normalized_name) DO UPDATE SET name = foods.name RETURNING id`. **Canonical name for inflected forms (decided here, closes the deferred item):** before the upsert, a name with no exact key is merged into the user's existing food when the two differ only by a Norwegian definite/plural ending on the last word (`-en/-et/-a/-ene/-er`, e-stems `-r/-t/-ne`, `-a` for `-e`), in either direction; otherwise it becomes a new food. The rule is a pure `core/text.py::inflection_bases()` with unit tests; `normalize_name()` stays the only normalizer.
- DELETE → 204 whether the meal exists or is already gone under an owned child; items go by FK cascade; foods are kept. No PATCH.
- Overview: `meals[]` = meals with `from <= started_at < to`, ordered `(started_at, id)`, each `MealResponse`; `last_meal_started_at` = the child's latest meal start, whatever the window. Meals come only through `app.modules.meals.repository`, in one statement (one snapshot). The 2.2 sleep behaviour is unchanged.
- `MealResponse {id, meal_type, started_at, ended_at, duration_minutes, side, amount_ml, bottle_subtype, items[{id, food_id, name, amount, unit, first_for_child}]}`; the POST answer uses the same shape. `first_for_child` = the item with the minimum `(started_at, meal_entry.id, meal_item.id)` for that food and child.
- All routes depend on `require_owned_child`; POST/DELETE also on `require_same_origin`. `reset-demo` also deletes the demo user's foods (AD-17); real accounts untouched.

**Never:** no Mat tab, form or `modules/meals` frontend code (3.2/3.3), no `GET …/foods` (3.3), no demo meals (3.4), no change to the AI guard, no stemming inside `normalize_name()`, no stored catalog counters, no logging of food names or amounts.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Breastfeeding by duration | `started_at` 10:00, `duration_minutes` 15, `side` left | 201, `ended_at` 10:15, `duration_minutes` 15 | |
| Breastfeeding by end | `ended_at` given, no side | 201, `side` null | |
| Breastfeeding both / neither | `ended_at` and `duration_minutes`, or none | 422 `validation_error` on `duration_minutes` | nothing stored |
| Bottle missing field | no `bottle_subtype` | 422 `fields.bottle_subtype` | |
| Solids | items "Banan", " banan ", "BANAN" in three meals | one food "Banan", three items | |
| Inflected | "banan" exists, then "bananene"; or "Bananer" first, then "banan" | same food, first display name kept | |
| Solids empty / bad item | `items: []`; `items[0].amount: -1`; unit `kg`; blank name | 422 `items`, `items[0].amount`, `items[0].unit`, `items[0].name` | |
| Unit without amount | `{name, unit: "g"}` | 422 `items[0].amount` | |
| Future | `started_at` > now + 5 min | 422 `in_future`, `fields.started_at` | |
| Retry | same `id`, same child | 200, stored meal | no duplicate |
| Id of other child | `id` stored under a sibling | 409 `conflict` | |
| Delete | existing or already gone | 204; food row kept | |
| Overview | meals in and before the window | `meals[]` in window only; `last_meal_started_at` latest overall; first item of each food flagged | |

</frozen-after-approval>

## Code Map

- `backend/app/modules/sleep/{schemas,service,repository,router}.py` -- pattern to copy: `_iso_text_only`/`_to_utc` validators, `now()` helper (tests patch it), `_replay`, `lock_child` (`with_for_update(key_share=True)`), router 201/200. Do not import sleep from meals.
- `backend/app/modules/ai_draft/schemas.py` -- `MealDraft`/`DraftItem` limits and literals to mirror (do not import across slices, do not change).
- `backend/app/core/text.py` -- `normalize_name()`; add `inflection_bases()` here (pure, stdlib).
- `backend/app/core/errors.py` -- `ApiError`, `flatten_loc(loc, drop)`; global `_validation_handler` builds `fields` (json_invalid/root → `body`).
- `backend/app/core/auth.py` -- `require_owned_child`, `require_same_origin`; reuse unchanged.
- `backend/app/modules/overview/{schemas,service}.py` -- `meals: list[Any]` → `list[MealResponse]`; `last_meal_started_at` description; service calls the meals repository.
- `backend/app/seed/demo.py`, `app/modules/children/service.py::delete_all_for_user` -- reset order: children (cascade items), then foods.
- `backend/alembic/env.py` -- import meals models; `0003_sleep_entries.py` is `down_revision`.
- `backend/tests/api/test_overview.py` -- `test_overview_reads_in_one_statement` (counts 1 SELECT) and `ALLOWED_SLICE_IMPORTS` must be updated; `tests/api/test_children.py` probe covers new `{child_id}` routes automatically.
- `frontend/src/modules/overview/api.ts` -- add `Meal`/`MealItem` type exports; `frontend/src/lib/api/schema.d.ts` -- regenerate.

## Tasks & Acceptance

**Execution:**
- [x] `backend/alembic/versions/0004_meals.py`, `backend/alembic/env.py` -- three tables, CHECK `meal_type` enum plus one CHECK per type (breastfeeding: `ended_at > started_at`, side enum or null, bottle columns null; bottle: `amount_ml > 0`, subtype enum, `ended_at`/`side` null; solids: all type columns null), `meal_items.unit` enum or null, `amount > 0` or null, unique `(user_id, normalized_name)`, indexes `meal_entries(child_id, started_at)`, `meal_items(meal_entry_id)`, `meal_items(food_id)`.
- [x] `backend/app/core/text.py` -- `inflection_bases()`.
- [x] `backend/app/modules/meals/{__init__,domain,models,repository,schemas,service,router}.py`, `backend/app/main.py` -- slice, routes, union-tag stripping for 422 paths.
- [x] `backend/app/modules/overview/{schemas,service}.py` -- meals in the overview.
- [x] `backend/app/seed/demo.py` -- delete demo foods on reset.
- [x] `backend/tests/unit/test_text.py`, `backend/tests/unit/test_meals_domain.py` -- inflection and resolution rules, no DB.
- [x] `backend/tests/api/test_meals.py` -- every matrix row, CHECKs, cascade/keep on delete, cross-account 404, cross-site 403, concurrent same-id retries, concurrent same-food upsert.
- [x] `backend/tests/api/test_overview.py`, `backend/tests/api/test_cli_and_seed.py` -- meal overview cases, statement count per slice, import rule; demo foods removed, real foods kept.
- [x] `frontend/src/lib/api/schema.d.ts`, `frontend/src/modules/overview/api.ts` -- regenerate and export types.

**Acceptance Criteria:**
- Given the migration, when it runs from `0003` and is downgraded, then the three tables appear and are removed.
- Given `meals/domain.py`, when imported, then it imports nothing from FastAPI, SQLAlchemy or other slices.
- Given the existing frontend, when typecheck, Vitest and build run, then they pass with the narrowed `meals[]` type.

## Implementation Notes

- Built in an isolated worktree by a dispatched subagent from this spec; the planning session ran the review. Run autonomously (user prefers action over dialogs): no open questions, checkpoint approved by default. `sprint-status.yaml` and `.logs/` were not touched (parallel builds; the orchestrator updates them).
- Spec kept at ~1.5k words (over the 1600-token guide) by choice: one cohesive migration + API + overview story.
- Migration `0004_meals` (down_revision `0003_sleep_entries`). `foods` also has `created_at`; `meal_items.food_id` has no cascade and is `DEFERRABLE INITIALLY DEFERRED`: deleting a user removes foods (user cascade) and items (child -> entry cascade) in one statement, and an immediate check fired before the items were gone. Deleting a food in use still fails at commit. Downgrade drops the three tables; round trip run by hand on the private DB.
- Canonical food name for inflected forms (closes the deferred-work item from Story 4.1): key = `normalize_name()`; `core/text.py::inflection_bases()` (pure) offers base forms of the last word (`-en/-et/-a/-ene/-er`, e-stems `-r/-t/-ne`, `-a` -> `-e`, stem >= 2 chars). `meals/domain.py::resolve_food_key()` merges only into an existing food of the user: exact key -> a base of the key -> an existing key whose bases contain the key (sorted for determinism) -> new food. Items of one meal resolve against each other too ("Banan" + "bananer" in one meal = one food). Two inflected forms without the base ("epler", "eplene") stay two foods. Display name = first spelling, NFC, trimmed, whitespace collapsed, case kept.
- Items get uuid7 ids (time-ordered) so `ORDER BY item id` keeps the order sent; meal ids are the client's id or uuid4.
- 422 union tag: custom `MealRoute` (APIRoute) strips the tag segment after `body` and maps `union_tag_invalid/not_found` to `meal_type`, then the global handler formats. Multi-field rules (exactly one of `ended_at`/`duration_minutes` -> `duration_minutes`; end <= start, then 1-600 min bounds -> `ended_at`; unit without amount -> `items[i].amount`; `in_future` on the sent field incl. `duration_minutes`) run in the service. Item names refuse control characters; bare-number time strings are refused.
- `MealResponse` is flat with nullable type fields plus `duration_minutes` (breastfeeding) and `items[{id, food_id, name, amount, unit, first_for_child}]`; the POST answer is read back with the overview query, so it carries `first_for_child` too.
- Overview: two statements now (one per slice, each one snapshot); `test_overview_reads_each_slice_in_one_statement` replaces the single-SELECT test; the import rule allows `meals.repository` and `meals.schemas.MealResponse`. Meals statement: one-row `max(started_at)` LEFT JOIN window entries, items, foods and a `DISTINCT ON (food_id)` first-item subquery.
- DELETE takes the child lock (as sleep). `reset-demo` deletes the demo user's foods after its children.
- Frontend: `schema.d.ts` regenerated (backend on :8031, private DB); `Meal`/`MealItem` exported from `modules/overview/api.ts`. No new error codes, no `errors.ts` change.
- Verified after review patches: backend 1257 passed, 1 expected failure (`test_db_smoke`, DB name); frontend typecheck, 213 Vitest tests and build pass; migration downgrade to 0003 and upgrade to head on the private DB.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (12), Edge Case Hunter (8), Verification Gap (2 gaps + 1 other). 23 findings; grouped by shared root cause into 16 entries: 7 patched, 0 deferred, 9 rejected.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Item name passes the 80-char check before NFC, grows past `foods.name VARCHAR(80)` after `display_name()` (e.g. 80 x U+0958 -> 160) -> DataError 500 (BH, ECH) | low, patch: `_trim_name` NFC-normalizes before the length check; test added |
| 2 | Breastfeeding via `ended_at` has no duration bounds (30 s or 3 days stored) while `duration_minutes` is 1-600 (BH, ECH) | medium, patch: `ended_at` path must floor to 1-600 min, else 422 on `ended_at`; tests added |
| 3 | Numeric strings ("1765620000", ".5") pass `_iso_text_only` and are read as Unix times (ECH) | medium, patch: bare-number strings refused (overview regex); tests added. Sleep keeps the existing deferred entry |
| 4 | `test_deleting_a_user_deletes_everything` checks foods only and never fires the deferred FK (BH) | low, patch: `SET CONSTRAINTS ALL IMMEDIATE`, meals/items asserted gone |
| 5 | `test_there_is_no_patch` accepts 404 or 405 (BH) | low, patch: asserts 405 |
| 6 | Schemas docstring says a draft "posts here unchanged"; `time` HH:MM must become `started_at` (BH) | low, patch: docstring reworded |
| 7 | No test with two meals at the same `started_at`: tie-break, row grouping and `first_for_child` tie unverified (VG) | gap, patch: overview test added |
| 8 | Nothing checks that create limits/enums still match `MealDraft`/`DraftItem`; upper bounds only tested from above (VG) | gap, patch: OpenAPI comparison test plus accept cases 2000 ml / 10 000 |
| 9 | Two children of one user logging different inflected forms of a new food at the same moment create two foods (food keys read under the child lock only) (VG other, BH, ECH) | low, reject: needs two simultaneous writes for siblings (Tier 1 has one active child); exact spellings are race-safe via the unique key; a per-user lock adds a second lock order |
| 10 | Merge depends on logging order ("epler" then "eplene" stay two; inflected form can become the display name) (BH) | low, reject: the resolution order is the decision recorded in the frozen intent; merges only against existing foods by design |
| 11 | Zero-width/format (Cf) and C1 characters make invisible duplicate foods (BH, ECH) | low, reject: phone keyboards do not produce them; stripping Cf breaks emoji ZWJ sequences |
| 12 | A late retry after DELETE re-creates the meal (BH, ECH) | low, reject: same as Story 2.1 #11; the client drops the id on success (AD-26) |
| 13 | DB lacks CHECK for unit-needs-amount and items-only-on-solids; CHECK SQL duplicated in model and migration (BH) | low, reject: same as Story 2.1 #15 (hand-written migrations, no autogenerate); the service is the only writer |
| 14 | Server-generated meal ids are uuid4, so same-start ties are broken randomly (BH) | low, reject: the client always sends a uuid4 id (AD-26), so uuid7 for server ids would not change the order in practice; the order is still deterministic |
| 15 | `firsts` subquery scans the child's whole item history on every read (BH) | low, reject: a child has at most a few thousand items; the scan is per child and indexed by entry |
| 16 | Lax numbers (`"120"`, `true` -> 1) and ancient `started_at` (year 1) accepted (BH, ECH) | low, reject: same leniency as the sleep and children routes (Story 2.1 #12); the generated client sends numbers and resolves times relative to now |

## Design Notes

- Union tag in 422 paths: Pydantic reports `('body', 'solids', 'items', 0, 'amount')` and `()` with type `union_tag_invalid`/`union_tag_not_found` for the tag itself. The meals router uses a custom `APIRoute` class that catches `RequestValidationError`, removes the tag segment right after `body` (only when it is a meal type) and maps tag errors to `('body', 'meal_type')`, then re-raises so the global handler formats it.
- Rules a model validator cannot place on a field (exactly one of `ended_at`/`duration_minutes`, end after start, unit without amount) run in the service and raise `ApiError(422, validation_error, fields={path: msg})`.
- Food resolution: one `SELECT normalized_name, id FROM foods WHERE user_id = :u` (a user has few foods), pure `domain.resolve_food_key(key, existing)` (exact key → a base of the key → an existing key whose bases contain the key, sorted), then one multi-row upsert of the distinct resolved keys `RETURNING id, normalized_name` (dedupe first: one statement may not hit the same key twice). Two items with the same food in one meal stay two items.
- Overview statement: a one-row subquery `max(started_at)` LEFT JOIN the window's entries, their items, foods and a `DISTINCT ON (food_id)` first-item subquery over the child's items, ordered `(started_at, entry id, item id)`; one statement, always ≥ 1 row. The repository groups rows into plain dataclasses; `MealResponse.model_validate(..., from_attributes=True)`. The create answer reads the stored meal back with the same query restricted to its id.
- `amount` is a float column (`½` = 0.5; no `Decimal` strings in JSON).

## Verification

Environment: Windows, Git Bash, Docker Postgres 18 on localhost:5432 (container `barneloggen-db-1`, user/password `barneloggen`). Use only the private DB `barneloggen_test_3_1`; never touch `barneloggen`/`barneloggen_test` or stop containers. For `gen:api` start the backend on port 8031 with `DATABASE_URL` pointing at the private DB and run `API_INTERNAL_URL=http://localhost:8031 npm run gen:api`, then stop it. Edit files with UTF-8 (Python: `read_bytes().decode("utf-8")`). Do not commit.

**Commands:**
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_3_1 uv run pytest` -- all pass except `tests/api/test_db_smoke.py` (expects the DB name `barneloggen_test`).
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- success.

**Manual checks:**
- Run `alembic downgrade 0003_sleep_entries` and `alembic upgrade head` against the private DB.
