---
title: 'Story 2.1: Sleep entries that can never overlap'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '2062dc95cd0509971a7dc65d99f686eae18fffb9'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-2-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing can store a sleep yet, and every later Epic 2 story needs one sleep API whose overlap rule holds on every write path, across midnight and under concurrent or retried saves.

**Approach:** Add the backend `sleep` slice: migration `0003_sleep_entries` (btree_gist + exclusion constraint), pure `domain.py::overlaps()` driven by a JSON fixture, and `POST/PATCH/DELETE /api/children/{child_id}/sleeps[/{id}]` with AD-8/AD-9/AD-26 rules. No UI; only `schema.d.ts` is regenerated.

## Boundaries & Constraints

**Always:**
- Intervals are half-open `[started_at, ended_at)`; open = `[started_at, +∞)`; touching endpoints do not overlap. `overlaps()` is the only overlap test; the repository may only pre-select a superset (inclusive bounds).
- Every write that sets an interval locks the child row (`SELECT … FOR UPDATE`), re-checks a client `id` (AD-26) after the lock, then runs the conflict search once over the child's other sleeps.
- All routes depend on `require_owned_child`; POST/PATCH/DELETE also on `require_same_origin`. Errors use the AD-16 envelope; datetimes must carry an offset (naive → 422 `validation_error`), are stored and returned in UTC with `Z`.
- `in_future` = any given `started_at`/`ended_at` later than server now + 5 min. `sleep_end_before_start` and `in_future` carry `fields` keyed by the offending field.
- `duration_minutes` = floor of whole minutes, null while open, derived on read.

**Never:** no list/read endpoint (overview is Story 2.2), no frontend code beyond `schema.d.ts`, no demo sleeps (Story 2.6), no editing of `started_at`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Create open | `started_at` now | 201, `ended_at` null, `quality` `not_rated`, `duration_minutes` null | |
| Create after the fact | 22:40 → 03:15 next day, `calm` | 201, `duration_minutes` 275 | |
| Touching | new starts exactly at another's end | 201 | |
| Overlap | interval meets another sleep (or an open one) | 409 `sleep_overlap`, `details.conflict {id, started_at, ended_at}` | nothing stored |
| Second open | an open sleep exists | 409 `sleep_overlap` (conflict `ended_at` null) | |
| End ≤ start | equal or earlier | 422 `sleep_end_before_start` | |
| Future | any time > now + 5 min | 422 `in_future` | |
| Retry same id | id stored for this child, any payload | 200 stored entry, no overlap with itself | |
| Id of other child | id stored under another child | 409 `conflict` | |
| PATCH complete open | `ended_at` valid | 200, overlap-checked like create (excluding itself) | 409/422 as create |
| PATCH completed | `ended_at` equal / different | 200 / 409 `sleep_already_completed` | |
| PATCH null / extra field | `{"ended_at": null}`, `{"started_at": …}` | 422 `validation_error` | |
| PATCH quality | open or completed | 200 with new quality | |
| PATCH missing sleep | unknown id under owned child | 404 `not_found` | |
| DELETE | existing or already gone | 204 | |
| Race | two overlapping creates, two connections | one 201, one 409 `sleep_overlap` | raw 23P01 → 409 `sleep_overlap` without details |

</frozen-after-approval>

## Code Map

- `backend/app/modules/children/*`, `backend/alembic/versions/0002_children.py` -- slice and migration pattern to copy (`clock_timestamp()` created_at, router commits).
- `backend/app/core/auth.py` -- `require_owned_child`, `require_same_origin`; reuse, do not change.
- `backend/app/core/errors.py` -- `ApiError(status, code, msg, fields=, details=)`; 23P01 → `sleep_overlap` and 23505 → `conflict` already mapped. No new codes.
- `backend/alembic/env.py` -- import the new models.
- `backend/tests/conftest.py` -- `client`/`session` (savepoint rollback), `engine` for the two-connection test; `tests/api/test_children.py` -- `signed_in` fixture pattern; its probe test already covers every `{child_id}` route.
- `frontend/src/lib/errors.ts` -- already maps all sleep codes; no change.

## Tasks & Acceptance

**Execution:**
- [x] `backend/alembic/versions/0003_sleep_entries.py`, `backend/alembic/env.py` -- table, `CREATE EXTENSION IF NOT EXISTS btree_gist`, exclusion constraint, CHECKs (`quality` enum, `ended_at > started_at`), index `(child_id, started_at)`.
- [x] `backend/app/modules/sleep/{domain,models,repository,schemas,service,router}.py`, `backend/app/main.py` -- slice and three routes.
- [x] `backend/tests/fixtures/sleep_overlap_cases.json`, `backend/tests/unit/test_sleep_domain.py` -- every fixture case, symmetry, duration flooring.
- [x] `backend/tests/api/test_sleeps.py` -- every matrix row, cascade on child delete, constraint backstop, two-connection race.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.

**Acceptance Criteria:**
- Given the migration, when it runs on an empty DB and on one at `0002`, then `sleep_entries` exists with the exclusion constraint and downgrade removes it.
- Given `sleep/domain.py`, when imported, then it imports nothing from FastAPI, SQLAlchemy or other slices.

## Implementation Notes

- Implemented by a dispatched subagent from this spec; the planning session ran the review. `sprint-status.yaml` was not touched (parallel builds; the orchestrator updates it).
- Spec kept at ~1.9k tokens (over the 1600 guide) by choice: one cohesive migration + API story.
- Backend slice `app/modules/sleep/{domain,models,repository,schemas,service,router}.py`, migration `0003_sleep_entries` (down_revision `0002_children`). Downgrade drops the table and keeps `btree_gist` (other objects may use it).
- Path segment is `{id}` (spine: `PATCH …/sleeps/{id}`), so the generated type uses `id`.
- `SleepCreate.quality` hides its default from OpenAPI: openapi-typescript would otherwise mark it required and a one-tap start could not send only `started_at`. The server still defaults to `not_rated`.
- Response body: `{id, started_at, ended_at, quality, duration_minutes}` (no `created_at`; no consumer needs it).
- `test_sleeps.py` lowers the bcrypt cost for its own sign-ins (≈8 s instead of ≈100 s).
- Race tests were shown to fail with the child lock removed.
- After review: the child lock is `FOR NO KEY UPDATE` (`with_for_update(key_share=True)`) and DELETE takes it too; an explicit `"ended_at": null` on create means an open sleep (PATCH still refuses null).
- Verified: backend 666 passed, 1 expected failure (`test_db_smoke` DB name); `schema.d.ts` regenerated and unchanged after the patches; frontend typecheck, 162 Vitest tests and build pass. Migration upgrade from `0002`, downgrade to `0002` and a full round trip were run by hand on the private DB.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (13), Edge Case Hunter (5), Verification Gap (2). 20 findings; 4 grouped as shared root causes -> 16 entries: 7 patched, 2 deferred, 7 rejected (2 of them false).

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Concurrent DELETE + PATCH: DELETE takes no child lock, PATCH's UPDATE hits 0 rows -> StaleDataError 500 (ECH) | low, patch: `delete_sleep` locks the child row |
| 2 | POST `"ended_at": null` refused by `_iso_text_only` although the generated type allows null (ECH) | medium, patch: None passes on create; test added |
| 3 | `FOR UPDATE` on the child blocks FK inserts (FOR KEY SHARE) into other child tables (BH) | low, patch: `with_for_update(key_share=True)` |
| 4 | PATCH conflict search unreachable while the invariant holds, undocumented (BH) | low, patch: comment marks it a defensive final-interval check |
| 5 | No test that siblings may sleep at the same time; child filter unverified (VG) | gap, patch: `test_siblings_may_sleep_at_the_same_time` |
| 6 | Upper overflow of `_to_utc` and PATCH out-of-range untested (BH) | low, patch: cases added |
| 7 | Fixture lacks start-side 1 µs overlap, unmatched candidate id, equal starts (BH) | low, patch: cases added |
| 8 | Migration downgrade / upgrade-from-0002 never runs in tests (VG, BH) | gap, defer: 0001/0002 untested too; needs an isolated DB; checked by hand in this build |
| 9 | `details` is `dict[str, Any]`; `details.conflict` untyped in `schema.d.ts`, so Story 2.5 must cast (BH) | medium, defer: envelope shape predates this story (AD-16); typing it touches every route |
| 10 | Cross-account id probing via 409 `conflict` vs 201 (ECH) | false: AD-26 prescribes 409 for another child's id; ids are random UUIDv4 and cannot be enumerated |
| 11 | Late retry after DELETE re-creates the sleep (ECH, BH) | low, reject: the client drops the id on success (AD-26), retry only follows a failed save; tombstones add state |
| 12 | No lower bound on times (ancient or before birth date), no max length (ECH, BH) | low, reject: UI resolves times relative to now (`resolveDraftTime`); guards add rules the intent does not ask for |
| 13 | Race tests do not force interleaving (BH) | low, reject: shown to fail with the lock removed; a barrier adds machinery |
| 14 | `overlapping_candidates` cannot use the btree for open candidates (BH) | low, reject: a child has a few sleeps a day; the scan is per child |
| 15 | ORM model lacks the ExcludeConstraint; quality literal repeated (BH) | low, reject: no `create_all`/autogenerate in this project (Alembic hand-written migrations) |
| 16 | Conflict details hand-serialized and lack quality/duration; 23505 cross-child race untested (BH) | false/low, reject: `{id, started_at, ended_at}` is the AD-8 contract; 23505 -> 409 `conflict` is tested in `test_health_and_errors.py` |

## Design Notes

- Lock + re-check: a concurrent retry with the same id waits on the child lock, then finds its own committed row and returns 200 instead of a self-overlap.
- The service locks the child row through a `select(Child).with_for_update()` in the sleep repository (shared model import, the FK already couples the tables).
- `domain.py`: `Quality` StrEnum, `overlaps(a_start, a_end, b_start, b_end)` (None end = +∞), `find_conflict(candidate_id, start, end, existing)` that skips `candidate_id` and calls `overlaps()`, `duration_minutes()`. Fixture cases: `{name, candidate {id?, started_at, ended_at}, existing [{id, …}], expected_conflict id|null}`, including a retry-of-committed-sleep case (same id in `existing` → null).
- Create: client `id` optional; lookup by id across children before any other rule (same child → 200 stored, ignoring the payload; other child → 409 `conflict`). Extra create fields are ignored (like `ChildCreate`); PATCH uses `extra="forbid"`, non-nullable `ended_at`/`quality` with default None, `exclude_unset`; an empty PATCH is a 200 no-op. Router sets 200 vs 201 on the response.
- Order of checks on create: id lookup → 422 rules (end ≤ start, then future) → lock → id re-check → conflict search → insert/flush. PATCH: lock → load (404) → `ended_at` rules (completed: equal 200 / else 409; open: 422 rules, conflict search excluding itself) → `quality`.
- Datetimes outside Python's range after UTC conversion must give 422, not 500. Tests patch one `now()` helper in the service for `in_future`.
- Race test: commit a user + child on the engine (outside the rollback fixture), run two service calls on two sessions with `asyncio.gather`, then delete that user (cascade) in `finally`. Backstop test: disable the domain conflict search (monkeypatch) and assert the HTTP answer is 409 `sleep_overlap` without `details`.

## Verification

Environment: Windows, Git Bash, Docker Postgres 18 on localhost:5432 (container `barneloggen-db-1`, user/password `barneloggen`). Use only the private DB `barneloggen_test_2_1` (create it with `docker exec barneloggen-db-1 psql -U barneloggen -c "CREATE DATABASE barneloggen_test_2_1"` if missing); never touch `barneloggen`/`barneloggen_test` or stop containers. For `gen:api` start the backend on port 8021 with `DATABASE_URL` pointing at the private DB and `API_INTERNAL_URL=http://localhost:8021`, then stop it. Edit files with UTF-8 (Python: `read_bytes().decode("utf-8")`). Do not commit.

**Commands:**
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_2_1 uv run pytest` -- all pass except `tests/api/test_db_smoke.py::test_test_database_is_reachable` (expects the DB name `barneloggen_test`).
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- success.
