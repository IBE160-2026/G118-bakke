---
title: 'Story 3.3: The Mat tab and the Food Catalog'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '30b96db21873ad0ecc41fbc1303fd0a8ea069689'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-3-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The parent can log meals (3.1, 3.2) but the Mat tab shows only "Nytt måltid": no last meal and no Food Catalog, so food introductions still need notes.

**Approach:** Backend: `GET /api/children/{child_id}/foods` in the `meals` slice, one SQL statement deriving per-child stats at read time (AR19/AD-11, nothing stored, no migration). Frontend: the Mat tab (screens 10, 21) reads `useOverview()` for the last-meal card and a new `useFoods()` for the catalog.

## Boundaries & Constraints

**Always:**
- Response: list of `FoodResponse {id, name, first_logged_at, times_logged}` for the child's owner; `first_logged_at` = min `started_at` of the child's meals holding the food, `times_logged` = count of the child's `meal_items` of it; only foods with ≥ 1 item for this child; order `first_logged_at` desc, then `normalized_name`, then `id`. `require_owned_child` (404 for another account's child), no same-origin check (GET).
- Mat tab: header "Mat" + `formatDayHeading(now)`; the only primary "Nytt måltid" (plus) to `/mat/ny`, always shown and working whatever the reads do.
- Last-meal card (white 18 px card, 44 px role icon square): title "Siste måltid kl. {tt:mm}" from `last_meal_started_at` (when it is not today: "Siste måltid {d. mnd} kl. {tt:mm}"); subline "{type} · {varighet} siden" where type = `ROLE_NAME` of the overview meal with that `started_at` (last one in order) and the icon its role square; outside the window no type and a Quiet Lilac clock square, subline "{varighet} siden". Varighet: `formatDuration` under 24 h, else "1 dag" / "{n} dager". No meal at all: no card.
- "Matkatalog" (Title Large) with "{n} matvarer · nyeste først" ("1 matvare" for one) once foods exist; rows 56 px, 14 px radius, white: name 15/600, "Første gang {d. mnd}" (12, sub; "{d. mnd} {åååå}" when not this year), right "1 gang"/"{n} ganger" (13/500), apricot "Ny" badge (solids fill/ink via `ROLE_CLASS`) when `first_logged_at` ∈ `[week.from, week.to)` of `useOverview().week`. Months: jan feb mar apr mai jun jul aug sep okt nov des.
- Empty catalog (loaded, 0 foods): dashed Control Edge card, 22 px radius, solids spoon square, "Matkatalogen er tom." / "Hver ny matvare du logger under fast føde havner her, med datoen den ble smakt første gang.".
- Foods failure (not 401): error banner "Fikk ikke hentet matkatalogen" + `errorMessage(code)` line + secondary "Prøv igjen" (refetch). Overview failure: banner "Fikk ikke hentet siste måltid" the same way in the card's place.
- `useFoods()` key `['meals', childId, 'foods']` (so `invalidateAfterWrite(…,'meals',…)` refetches it), waits for the active child, staleTime 30 s, refetch on focus.
- Types from regenerated `schema.d.ts`; `apiFetch` only; role colours only via `roles.ts`; ui components unchanged; local-time helpers only in `lib/time.ts`; no horizontal scroll at 360 px.

**Never:** no migration, no stored counters, no change to the meal create/delete contract or overview response, no delete UI (Epic 5), no edits to `/mat/ny` or the meal form (4.4 owns those), no new error codes.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Stats | Banan in meals at 08:00 d1 and 12:00 d3, Pære at 09:00 d2 | `[Pære {first d2 09:00, 1}, Banan {first d1 08:00, 2}]` | |
| Same food twice in one meal | items "Banan", "banan" | `times_logged` 2 | |
| Sibling only | food logged only for child B | absent from A's list, present in B's | |
| Delete only meal of a food | delete it via API | food absent, row kept in `foods`, other counts unchanged | |
| Not owned / signed out | other user's child / no cookie | 404 / 401 | |
| No solids | only bottles | `[]`; tab shows last-meal card + empty card | |
| Ny | first 2 days ago / 8 days ago | badge / no badge | |
| Foods fail | network or 500 | catalog banner + "Prøv igjen"; "Nytt måltid" still links | retry refetches |

</frozen-after-approval>

## Code Map

- `backend/app/modules/meals/{models,repository,router,schemas,service}.py` -- add `catalog_for_child` (repository, Core tables `_entries/_items/_foods`, inner joins, `GROUP BY` food), `FoodResponse`, `list_foods`, and a second `foods_router` (prefix `/api/children/{child_id}/foods`, tag `meals`); update the router comment "GET …/foods is Story 3.3".
- `backend/app/main.py` -- include `foods_router`.
- `backend/tests/api/test_meals.py` -- fixture/helper pattern (fixed clock, `real_user`, `child`, `sibling`, `signed_in`); write the new tests in a new `test_foods.py` (copy the needed fixtures).
- `frontend/src/lib/api/schema.d.ts` -- regenerate (`npm run gen:api`, backend on port 8033 via `API_INTERNAL_URL`).
- `frontend/src/modules/meals/{api,hooks}.ts` -- add `Food`, `getFoods`, `useFoods` (pattern: `modules/overview/{api,hooks}.ts`, `skipToken`).
- `frontend/src/modules/overview/hooks.ts` -- `useOverview()` gives `data.meals`, `data.last_meal_started_at`, `week`, `child`; import only (do not change).
- `frontend/src/lib/time.ts` -- add `formatShortDate(iso, now)` and `formatAgo(minutes)` after `formatDate` (not at the file end; 4.4/5.1 append there).
- `frontend/src/modules/sleep/components/{SleepScreen,SleepCard}.tsx` -- pattern for error banner + retry, card and icon-square classes.
- `frontend/src/components/ui/{banner,button,layout,screen-header,roles}.ts(x)` -- reuse unchanged.
- `frontend/src/app/(app)/mat/page.tsx` -- becomes a thin page rendering `MealsScreen`.
- `frontend/tests/unit/meals.test.tsx` -- existing Mat test renders `MatPage` without a QueryClientProvider: only wrap it; new tests go in `tests/unit/mat-tab.test.tsx`.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/modules/meals/{repository,schemas,service,router}.py`, `backend/app/main.py` -- foods read and route.
- [x] `backend/tests/api/test_foods.py` -- backend matrix rows.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.
- [x] `frontend/src/lib/time.ts` -- `formatShortDate`, `formatAgo`.
- [x] `frontend/src/modules/meals/{api,hooks}.ts`, `components/MealsScreen.tsx`, `frontend/src/app/(app)/mat/page.tsx` -- Mat tab.
- [x] `frontend/tests/unit/mat-tab.test.tsx`, `time.test.ts`, `meals.test.tsx` (wrap only) -- frontend matrix rows and helpers.

**Acceptance Criteria:**
- Given the backend, when the full pytest suite runs on a private test DB, then everything passes except the expected `test_db_smoke`.
- Given the frontend, when typecheck, Vitest and build run, then they pass.

## Implementation Notes

- Run autonomously (user prefers action over dialogs): no open questions; checkpoint approved by default; spec kept above the 1600-token guide (one cohesive backend + screen story). `sprint-status.yaml` and `.logs/` not touched. Built by a dispatched implementation subagent from this spec.
- No migration (existing indexes `ix_meal_items_food_id`, `ix_meal_entries_child_id_started_at` serve the read). `GET /api/children/{child_id}/foods` is a second router (`foods_router`, tag `meals`) in `meals/router.py`, returns a bare JSON list of `FoodResponse {id, name, first_logged_at, times_logged}`; `repository.catalog_for_child` (one statement, inner joins, `GROUP BY` food, also filtered on `foods.user_id`), `service.list_foods`. Ties on `first_logged_at` sort by `normalized_name` in the DB's default collation (æ/ø/å order not pinned).
- Frontend: `modules/meals/api.ts` `Food`/`getFoods`, `hooks.ts` `useFoods`/`foodsKey` (`['meals', child, 'foods']`, staleTime 30 s, refetch on focus), `components/MealsScreen.tsx`; `app/(app)/mat/page.tsx` renders it. `lib/time.ts` gains `formatShortDate(iso, now)` ("13. des", year added when not this year) and `formatAgo(fromIso, now)` (formatDuration under 24 h, else local calendar days "1 dag"/"{n} dager", so it agrees with the date in the card title).
- Undesigned decisions: last meal not today -> "Siste måltid {d. mnd} kl. {tt:mm}"; last meal outside the 7-day window -> Quiet Lilac clock square and "{varighet} siden" with no type; no meal at all -> no card; "1 matvare · nyeste først" for one food; the count line sits under the "Matkatalog" heading; banners "Fikk ikke hentet matkatalogen" / "Fikk ikke hentet siste måltid" + `errorMessage(code)` + "Prøv igjen"; a failed refetch shows the banner while the cached data stays visible; no banner for 401 (apiFetch redirects). No loading skeleton (heading only while loading, as SleepScreen).
- `meals.test.tsx` only wraps the old Mat test in a QueryClientProvider (its stub answers the two reads with 404, so two banners render; the assertions still hold and `mat-tab.test.tsx` covers the screen with real stubs). Kept minimal to avoid conflicts with Story 4.4.
- The 360 px manual check was not done in a browser (rows use `min-w-0` + `truncate`, badge/count `shrink-0`).
- Verified after the review patches: backend full pytest on a private DB 1412 passed, 1 failed (`test_db_smoke`, expected on a private DB); frontend `npm run typecheck` clean, Vitest 416 passed (16 files), `npm run build` passes (`/mat` static).

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (12), Edge Case Hunter (4), Verification Gap (2 gaps). 18 findings in 17 rows (BH's test-gap finding split into three rows; shared root causes share a row): 5 entries patched, 0 deferred, 9 rejected, 3 false.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | `useFoods` staleTime 30 s / refetch on focus untested (VG) | low, patch: focus-refetch test added |
| 2 | 401 exclusion in `failureCode` untested (VG, BH) | low, patch: 401 test added (both reads, no banner) |
| 3 | A failed refetch with cached data showed stale data with no banner (ECH claim, BH tests) | medium, patch: banner whenever the read is in error, cached data stays; test added |
| 4 | Card title "11. des kl. 18:00" over "1 dag siden" seen 13. des 12:00 (BH) | medium, patch: `formatAgo(fromIso, now)` counts local calendar days from 24 h; tests incl. DST |
| 5 | Hard-coded `text-[12px]`/`text-[13px]` duplicate `text-caption`/`text-label` (BH) | low, patch: tokens used |
| 6 | Old Mat test in `meals.test.tsx` passes while both reads 404 (BH) | low, reject: its assertions (header, one primary) hold regardless; `mat-tab.test.tsx` covers the screen; file kept minimal for 4.4 |
| 7 | No loading state/skeleton (BH) | low, reject: no designed loading state; same as SleepScreen; the empty card shows only after data |
| 8 | "Prøv igjen" not disabled while refetching (BH) | low, reject: React Query cancels and restarts the refetch; harmless, same as SleepScreen |
| 9 | Tie-break by `normalized_name` uses DB default collation, æ/ø/å order (BH, ECH) | low, reject: only foods first logged in the same meal; an explicit ICU collation would tie the query to collations present on Railway |
| 10 | `user_id` filter never removes a row / untested (BH) | low, reject: defence in depth, no harm |
| 11 | Malformed `child_id` may not use the error envelope (BH) | false: the global RequestValidationError handler formats every route's 422 (`register_error_handlers`); `MealRoute` only strips union tags |
| 12 | Unbounded catalog list (BH) | low, reject: one child's catalog is tens of foods |
| 13 | Last-meal card has no landmark/label (BH) | low, reject: its two text lines are read in order; no interactive content |
| 14 | Pure helpers exported from the component file (BH) | low, reject: same pattern as `SleepScreen.awakeSubline` |
| 15 | Missing-`skipToken` branch test (BH) | false: "waits for the active child" test covers it |
| 16 | A food logged up to 5 min into tomorrow just before midnight gets no "Ny" until the day rolls (ECH) | low, reject: needs a future time within the 5 min tolerance at midnight; badge appears at the rollover |
| 17 | `formatShortDate` prints NaN for an unparseable string (ECH) | false: the value always comes from the server's datetime serialization |

## Design Notes

Repository query shape (one statement, nothing stored):

```python
select(_foods.c.id, _foods.c.name, func.min(_entries.c.started_at).label("first_logged_at"),
       func.count(_items.c.id).label("times_logged"))
.select_from(_items.join(_entries, …).join(_foods, …))
.where(_entries.c.child_id == child_id, _foods.c.user_id == user_id)
.group_by(_foods.c.id).order_by(desc("first_logged_at"), _foods.c.normalized_name, _foods.c.id)
```

## Verification

Environment: Windows, Git Bash, this worktree only; do not commit. Edit files as UTF-8 (Python: `read_bytes().decode("utf-8")` / `write_bytes(...encode("utf-8"))`). Read `frontend/AGENTS.md` and the relevant `frontend/node_modules/next/dist/docs/` pages before writing Next code. Postgres 18 runs on localhost:5432 (container `barneloggen-db-1`; never stop it). Do not touch `sprint-status.yaml`, `.logs/`, `.docs/planning-artifacts/`, or the `barneloggen`/`barneloggen_test` databases. Low memory (other agents run in parallel): run only the targeted test files (`tests/api/test_foods.py`, `tests/api/test_meals.py`, `tests/unit/test_schema_sync.py`; `mat-tab`, `meals`, `time` Vitest files) plus `npm run typecheck`; skip the full suites and `npm run build`, which run once after review. Do not run `npm ci` if `node_modules` exists.

**Commands:**
- `docker exec barneloggen-db-1 psql -U barneloggen -c "CREATE DATABASE barneloggen_test_3_3"`; `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_3_3 uv run pytest` -- passes except `test_db_smoke`; drop the DB afterwards.
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- all pass.

**Manual checks:**
- At 360 px the catalog rows (long name + badge + count) truncate the name, no horizontal scroll.
