---
title: 'Story 2.2: One shared read of the day and week'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '383267a8182b4e66aff1e6c55e2ca38991b397cb'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-2-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Søvn, Mat, Oversikt and the day view need one agreed picture of today and the last 7 days; without a single read endpoint, query and set of local-time helpers each screen would invent its own window, cache key and grouping (AD-7, AD-25).

**Approach:** Add the backend `overview` slice with `GET /api/children/{child_id}/overview?from=&to=` reading sleeps only through the `sleep` repository; extend `frontend/src/lib/time.ts` with `sevenDayWindow`, `dayKey` and nb-NO clock/duration/day formatting; add `frontend/src/modules/overview/{api,hooks}.ts` with `useOverview()`. No screen UI (Stories 2.3+, 3.x, 5.x consume it).

## Boundaries & Constraints

**Always:**
- Response `{open_sleep, last_sleep_ended_at, last_meal_started_at, sleeps[], meals[]}`. `sleeps[]` = completed sleeps with `from <= started_at < to`, ordered by `(started_at, id)`, each in the existing `SleepResponse` shape (with `duration_minutes`). `open_sleep` and `last_sleep_ended_at` (latest `ended_at` of any completed sleep) ignore the window. `meals[]` always `[]`, `last_meal_started_at` always null until Epic 3; `meals` is typed as an array of unknown items so Epic 3 can narrow it without breaking callers.
- `from`/`to` are required ISO-8601 date-times with an offset (naive or missing → 422 `validation_error`, `fields` keyed `from`/`to`); `to <= from` → 422 with `fields.to`; window longer than 62 days → 422 with `fields.to`; out-of-range after UTC conversion → 422, never 500. Ownership (`require_owned_child`) is resolved first, so another account's child is 404 whatever the query. No same-origin check (read-only GET). Instants returned in UTC with `Z`.
- All sleep reads come from new functions in `backend/app/modules/sleep/repository.py` in one SQL statement (one snapshot), so an open sleep can never also appear completed in the same answer.
- `lib/time.ts` stays the only file that computes local days. `sevenDayWindow(localDate)` → `{from, to, days}`: `from` = local midnight 6 days before `localDate`, `to` = local midnight of the day after, as UTC ISO strings; `days` = the 7 `YYYY-MM-DD` keys, oldest first. `dayKey(iso)` = local calendar date of the instant (a sleep is grouped by its start, never split).
- `useOverview()` uses `useActiveChild()` for the child (AD-5), query key `['overview', child_id, localDate]`, refetches on window focus, and switches `localDate` at local midnight (and when the page becomes visible/focused on a new day). Exports a write-invalidation helper (`overview` + own slice, keyed by child) and a sum of server `duration_minutes`.

**Never:** no migration, no new error codes, no screen or component changes, no sleep/meal mutations (2.3+), no local-day logic on the server, no recomputing durations from timestamps on the client.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Empty child | no sleeps | `open_sleep` null, `last_*` null, `sleeps` `[]`, `meals` `[]` | |
| Window filter | sleeps starting before `from`, at `from`, inside, at `to` | only `from <= started_at < to` | |
| Cross-midnight | 22:40 → 03:15, start inside window | listed once, `duration_minutes` 275 | |
| Open sleep | one open sleep, outside or inside window | in `open_sleep` only, never in `sleeps` | |
| Last ended | latest completed sleep is before the window | `last_sleep_ended_at` still set | |
| Bad window | `to <= from`, > 62 days, naive, missing, garbage | 422 `validation_error` | |
| Other account | child of another user | 404 `not_found` | |
| No session | no cookie | 401 `unauthorized` | |
| DST week | Europe/Oslo window containing 29 Mar or 25 Oct 2026 | 7 days, `from`/`to` at local 00:00, 167 h / 169 h | |
| Midnight | device clock passes 00:00 | new `localDate`, new key, new fetch | |

</frozen-after-approval>

## Code Map

- `backend/app/modules/sleep/repository.py` -- add the overview read (one statement: open sleep, completed sleeps started in window, and the row(s) with the max `ended_at`); the only cross-slice entry point the overview service uses.
- `backend/app/modules/sleep/schemas.py::SleepResponse` -- reuse as the item and `open_sleep` type (same shape as write responses; `duration_minutes` computed via `domain.duration_minutes`).
- `backend/app/core/auth.py::require_owned_child`, `app/core/db.py::get_session`, `app/core/errors.py::ApiError/ErrorCode.validation_error` -- reuse unchanged.
- `backend/app/main.py` -- include the overview router.
- `backend/tests/api/test_sleeps.py` -- fixture patterns (`real_user`, `child`, `signed_in`, `cheap_bcrypt`); `tests/api/test_children.py::test_every_child_scoped_route_hides_other_accounts` probes every `{child_id}` route with `json={}` and no query, expects 404 (the new GET must pass it).
- `frontend/src/lib/time.ts` + `tests/unit/time.test.ts` -- extend; keep existing exports (`localToday`, `formatDayHeading`, …).
- `frontend/src/modules/children/{api,hooks}.ts`, `tests/unit/children.test.tsx` -- module/test pattern (apiFetch, `wrap()` with QueryClient, fetch stub, fake Date).
- `frontend/vitest.config.ts` -- set `TZ=Europe/Oslo` for the test process so DST tests are deterministic.
- `frontend/src/lib/api/schema.d.ts` -- regenerate with `npm run gen:api` (backend on :8022).

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/modules/sleep/repository.py` -- `overview_rows(session, child_id, from, to)` in one SELECT.
- [x] `backend/app/modules/overview/{__init__,schemas,service,router}.py`, `backend/app/main.py` -- slice, query validation, partitioning, route.
- [x] `backend/tests/api/test_overview.py` -- every matrix row on the backend, plus a check that `overview` imports no other slice's models/service.
- [x] `frontend/src/lib/time.ts`, `frontend/vitest.config.ts`, `frontend/tests/unit/time.test.ts` -- `sevenDayWindow`, `dayKey`, `formatClock`, `formatDuration`, `formatDate`, `msUntilNextLocalMidnight`; tests for cross-midnight grouping and both 2026 DST days.
- [x] `frontend/src/modules/overview/{api,hooks}.ts`, `frontend/tests/unit/overview.test.tsx` -- `getOverview`, `useOverview`, `useLocalDate`, `invalidateAfterWrite`, `totalMinutes`; tests that two consumers share one request, the key, focus refetch, midnight switch, invalidation.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.

**Acceptance Criteria:**
- Given `backend/app/modules/overview/`, when inspected, then it reads sleeps only via `app.modules.sleep.repository` (plus the `SleepResponse` read model) and imports no other slice's models or service.
- Given the full backend and frontend suites, when run, then all pass (except the known DB-name smoke test on a private DB).

## Implementation Notes

- `from`/`to` are `AwareDatetime` query params with a before-validator that refuses bare numbers (Pydantic would read them as Unix times); `to <= from`, > 62 days and out-of-range UTC conversion raise `ApiError(422, validation_error)` in `overview/service.py::check_window`. FastAPI resolves `require_owned_child` before validating the query, so a foreign child is 404 even with no or garbage query (tested).
- The router types `child` as `Any` to avoid importing `children.models` (slice boundary is checked by an AST test in `test_overview.py`).
- `useOverview()` returns `{...query, child, localDate, week}` (`week` = `sevenDayWindow(localDate)`); `staleTime` 30 s so screens mounting shortly after each other share the answer, `refetchOnWindowFocus: "always"`. Query fn uses `skipToken` until the active child is known.
- `useLocalDate()` re-checks on mount, at next local midnight + 1 s (re-armed), on `focus` and on `visibilitychange` to visible. Initial state comes from `localToday()`, so a server render could hold the server's day until the effect runs (only matters if a screen renders the date during SSR).

- Planning ran autonomously (user prefers action over dialogs): spec kept at ~2k tokens (over the 1600 guide) as one cohesive read contract + client query; no open questions; checkpoint auto-approved. `sprint-status.yaml` was not touched (parallel builds; the orchestrator updates it).
- No migration. No screen adopts `useOverview()` yet: Søvn/Mat/Oversikt/day view are placeholders until Stories 2.3, 3.x and 5.x; the hook, key and invalidation helper are the contract they mount.
- `invalidateAfterWrite(client, slice: "sleep" | "meals", childId)`; `overviewKey(childId, localDate)` is used by the hook.
- After review: bare-number guard also refuses leading-dot numbers (".5"); the `to` description states "must be after from, at most 62 days later" (in `schema.d.ts`); stronger DST and slice-boundary tests; a test pins `staleTime`.
- Verified: backend 909 passed, 1 expected failure (`test_db_smoke` DB name) on `barneloggen_test_2_2`; frontend typecheck clean, 213 Vitest tests pass, build succeeds; `schema.d.ts` regenerated after the patches.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (13), Edge Case Hunter (7), Verification Gap (1). 21 findings (one Blind Hunter bullet carried two claims, one claim shared with ECH) -> 20 entries: 7 patched (#6 groups the two DST-test findings), 1 deferred, 12 rejected (2 false).

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Removing `staleTime: 30_000` passes every test; no test mounts a second consumer after the first query settled (VG) | gap, patch: test that a later consumer reuses the cached answer |
| 2 | `useOverview` builds its key inline; exported `overviewKey` unused, can drift (BH) | low, patch: `overviewKey(childId?, localDate)` used by the hook |
| 3 | `invalidateAfterWrite` takes any string; a typo invalidates nothing; comment says "meal" but the slice is `meals` (BH) | low, patch: `slice: "sleep" \| "meals"` |
| 4 | `.5` passes the bare-number guard and Pydantic reads it as a Unix time (BH; verified with TypeAdapter) | low, patch: regex also matches leading-dot numbers; test case added |
| 5 | 62-day cap and `to > from` not in the API contract / `schema.d.ts` (BH) | low, patch: `to` Query description, schema regenerated |
| 6 | Spring DST test cannot tell a server-assumed +01:00 from the sent `to`; autumn window has no content check (BH, two findings, one root cause: weak DST test data) | low, patch: spring sleep at exactly 22:00Z, autumn sleep at 22:30Z listed |
| 7 | Slice-boundary AST test uses prefix matches (`overviewx`, `repository_extra` pass) (ECH) | low, patch: exact or dotted-prefix match |
| 8 | `sleep/schemas.py::_iso_text_only` lets numeric strings through, so `POST /sleeps` reads "1765062000" as a Unix time (BH) | medium, defer: pre-existing in Story 2.1, not caused by this change |
| 9 | SSR: `useLocalDate` initial state from the server's clock -> hydration mismatch and a fetch keyed on the server's day (ECH) | false: useQuery does not fetch during SSR and the client computes its own initial state on hydration; no consumer renders the date yet (Oversikt already renders `formatDayHeading()` the same way) |
| 10 | Time-zone change on the device within one date keeps the old window until midnight (BH) | low, reject: rare for this user base; the key is fixed by the frozen intent (`['overview', child_id, localDate]`) and a zone watcher adds state |
| 11 | Focus after midnight refetches yesterday's key and fetches today's: one wasted request (BH) | low, reject: one extra GET once a day |
| 12 | `formatDuration` NaN/Infinity -> "NaN min" (ECH) | low, reject: input is the server's integer `duration_minutes`; a guard adds a branch for an unreachable case |
| 13 | `dayKey`/`formatClock` on unparseable strings -> "NaN" (ECH) | low, reject: inputs are server ISO instants from the generated type |
| 14 | `sevenDayWindow` on a malformed date throws RangeError during render (ECH, BH) | low, reject: the only caller passes `localToday()` |
| 15 | AST boundary test misses relative imports and `from app.modules import sleep` (ECH) | low, reject: the project uses absolute imports only; extra branches for a lint-style test |
| 16 | More than one open sleep row silently drops extras (ECH) | false: the exclusion constraint makes two open sleeps of one child impossible (both run to +inf and overlap) |
| 17 | OR query with `max(ended_at)` subquery may scan all the child's rows; no plan checked (BH) | low, reject: a child has a handful of sleeps a day; per-child scan |
| 18 | `populate_existing=True` untested (BH) | low, reject: each request has a fresh session with no sleep rows loaded; harmless option |
| 19 | "DST-safe" comment wrong for zones whose DST changes at 00:00 (BH) | low, reject: a skipped midnight makes JS return 01:00, which is that day's real start; users are in Europe/Oslo |
| 20 | No test that a `hidden` visibility change does not re-check, or that listeners are removed on unmount (BH) | low, reject: a re-check on hidden would be harmless (idempotent `setDate`) |

## Design Notes

- Single-statement read: `WHERE child_id = :c AND (ended_at IS NULL OR (started_at >= :from AND started_at < :to) OR ended_at = (SELECT max(ended_at) … WHERE child_id = :c))`; the service partitions rows. READ COMMITTED gives each statement its own snapshot, so separate queries could show a just-completed sleep both open and completed.
- 62-day cap: bounded read; week (7), day view and catalog "Ny" windows are far below it.
- Formatting (nb-NO, design copy): `formatClock` "09:30" (24 h, zero-padded, local); `formatDuration` "45 min", "1 t 25 min", whole hours "2 t", 0 → "0 min"; `formatDate(dayKey)` "Lørdag 12. desember" (same text as `formatDayHeading`).
- `useLocalDate()`: state from `localToday()`, a timeout to `msUntilNextLocalMidnight(now)` + 1 s, and re-check on `focus`/`visibilitychange` (timers stall while a phone sleeps). Changing the key fetches the new window; the old day's cache stays until GC.
- `invalidateAfterWrite(client, slice, childId)` invalidates `['overview', childId]` and `[slice, childId]`; Stories 2.3+/3.x call it from mutation `onSuccess`.

## Verification

Environment: Windows, Git Bash, Docker Postgres 18 (`barneloggen-db-1`). Private DB only: `docker exec barneloggen-db-1 psql -U barneloggen -c "CREATE DATABASE barneloggen_test_2_2"`; never touch `barneloggen`/`barneloggen_test`. Edit files as UTF-8. For `gen:api` run the backend on :8022 with `DATABASE_URL` on the private DB and `API_INTERNAL_URL=http://localhost:8022`. Work only inside this git worktree; do not commit, push, or edit `sprint-status.yaml`, `.logs/` or `.docs/planning-artifacts/`. Before writing Next/React code read `frontend/AGENTS.md`. Other agents edit `backend/app/seed/` and `backend/app/modules/ai_draft/` in parallel: leave them alone.

**Commands:**
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_2_2 uv run pytest` -- all pass except `tests/api/test_db_smoke.py::test_test_database_is_reachable`.
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- success.
