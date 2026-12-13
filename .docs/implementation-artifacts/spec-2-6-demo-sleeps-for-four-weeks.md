---
title: 'Story 2.6: Demo sleeps for four weeks'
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

**Problem:** After "Prøv demo" the demo child Emma has no sleeps, so the Søvn tab and the later overview show nothing for a grader to look at.

**Approach:** A pure, deterministic generator in `app/seed/generator.py` plans about 28 days of fictional sleep for a ~9-month-old in `DEMO_TZ=Europe/Oslo` with a fixed RNG seed; `reset_demo_in` writes each planned sleep through `sleep.service.create_sleep` in the same transaction that recreates Emma.

## Boundaries & Constraints

**Always:**
- Generator signature `generate_demo_sleeps(now: datetime, tz: ZoneInfo) -> list[DemoSleep]` (frozen dataclass `started_at`, `ended_at`, `quality`; UTC-aware, whole minutes, sorted). Pure: stdlib plus `app.modules.sleep.domain` only; no DB, no clock, no settings. Naive `now` -> `ValueError`. Same instant -> identical output, whatever tz `now` is given in.
- Fixed RNG: one `random.Random` per local day, seeded from a module constant and the day's ordinal (a calendar day looks the same whichever "now" includes it).
- Cutoff = `now` floored to the minute minus 1 min. Nothing starts after the cutoff; a sleep still running at the cutoff ends at the cutoff if it has lasted at least 20 min, else it is dropped. No open sleep, ever.
- Pattern per local day (days today-27 … today): naps 2 (most days) or 3 (a short late-afternoon catnap); a night sleep starting ~19:00–20:30 and ending ~05:45–07:15 next morning, sometimes split by one night waking (15–45 min). Anchors are local wall times outside 01:30–03:30; wakings are offsets in elapsed time, so DST gaps/folds never create inverted or overlapping intervals. Qualities weighted toward `calm`, with `restless` and `not_rated` present.
- Local day today-3 (`EMPTY_DAY_OFFSET`) has no sleep that starts on it (AR25: a day with no entries inside the last 7 days; meals in Epic 3 reuse the constant).
- A final pass drops any planned sleep that `domain.overlaps()` says meets an earlier kept one (defensive; a seed bug must never abort startup).
- `reset_demo_in(session, now=None)` computes `now` once (UTC), uses it for the birth date and the generator, and writes through `sleep_service.create_sleep(session, child.id, SleepCreate(...))`; it never commits. Logs only the count.

**Never:** no migration, no new route, no frontend change, no change to the sleep service or its rules, no meals/foods (Epic 3), no real names or data, no bulk insert that bypasses the service, no touching other users' rows.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Midday | now 13 Dec 12:00 Oslo | ~28 days, ≥3 sleeps crossing local midnight, all three qualities, no sleep starting on today-3 | |
| Early night | now 00:05 Oslo | last night truncated at 00:04 (or dropped if < 20 min old) | |
| Morning | now 06:00 Oslo | running night sleep ends 05:59 | |
| Late evening | now 23:55 Oslo | tonight's sleep ends 23:54 | |
| DST spring / autumn | now on 29 Mar 2026 / 25 Oct 2026 at 00:05, 06:00, 23:55 | no overlap, no inverted interval, nothing after cutoff | |
| Repeat | same now twice (UTC vs Oslo tz) | identical list | |
| Naive now | `datetime(2026,12,13,12)` | `ValueError` | |
| Reset with real data | Real Account with child and sleeps | its users/children/sleep rows unchanged | |

</frozen-after-approval>

## Code Map

- `backend/app/seed/demo.py` -- `reset_demo_in` / `reset_demo` / `demo_today`; extend `reset_demo_in`, keep its signature and return value.
- `backend/app/modules/sleep/service.py` -- `create_sleep(session, child_id, SleepCreate) -> (entry, created)`; locks the child row (re-entrant in one transaction), runs `_check_times` against the real clock (`now() + 5 min`) and the overlap search. Do not change.
- `backend/app/modules/sleep/schemas.py` -- `SleepCreate(started_at, ended_at, quality)` accepts aware datetimes.
- `backend/app/modules/sleep/domain.py` -- `overlaps()`, `Quality`; reuse.
- `backend/app/core/config.py` -- `demo_tz` setting (default `Europe/Oslo`).
- `backend/tests/api/test_cli_and_seed.py` -- existing seed tests (session savepoint pattern, fixed `now`); keep passing.
- `backend/tests/conftest.py` -- `session` fixture (rollback per test).

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/seed/generator.py` -- new pure generator, constants `RNG_SEED`, `DEMO_DAYS = 28`, `EMPTY_DAY_OFFSET = 3`, `DemoSleep`.
- [x] `backend/app/seed/demo.py` -- call the generator and write each sleep through the sleep service after creating Emma; update the module docstring.
- [x] `backend/tests/unit/test_seed_generator.py` -- every matrix row without a DB: pairwise `overlaps()` false, `ended_at > started_at`, every time ≤ now − 1 min, no open sleep, determinism, whole minutes, empty day, qualities, ≥3 cross local midnight, 2–3 naps on full days, coverage of ~28 days.
- [x] `backend/tests/api/test_demo_sleeps.py` -- DB tests: reset at the 9 matrix "now"s (past dates) writes exactly the generated sleeps for Emma via `create_sleep` (spy); a rolled-back savepoint leaves no demo child or sleep; Real Account user, child and sleeps unchanged after two resets; second reset replaces (not duplicates) the demo sleeps.

**Acceptance Criteria:**
- Given `reset-demo` runs, when it finishes, then Emma has the generated sleeps and nothing else, and no sleep is open.
- Given `generator.py`, when imported, then it imports no FastAPI, SQLAlchemy, settings or DB module.

## Implementation Notes

- Implemented directly in the planning session (no separate implementation subagent: the orchestrator asked only for the three reviewer subagents, and the planner already held the full context). `sprint-status.yaml` not touched (parallel builds; the orchestrator updates it).
- Spec is ~1.7k tokens (over the 1600 guide) by choice: one cohesive seed story; not split.
- `app/seed/generator.py`: per-day `random.Random(RNG_SEED * 10_000_000 + ordinal)`, draws in a fixed order (wake, naps, catnap, bedtime, night quality, waking) so a calendar day is stable across "now"s. Wake 05:45-07:15; nap 1 at wake + 2h15-3h (40-90 min); nap 2 after 2h45-3h30 (50-120 min); catnap (30 % of days, only if nap 2 ended by 15:30) 2h-2h30 later, 20-35 min; bedtime 19:00-20:30 but at least 2 h after the last nap; night waking on 30 % of nights after 4-7 h asleep, awake 15-45 min, only if at least 60 min of sleep remain. Quality weights calm 55 / restless 20 / not_rated 25.
- `reset_demo_in` computes `now` once (UTC) and passes the same instant to `demo_today` and the generator; `_demo_tz()` helper reads `settings.demo_tz`. Each sleep goes through `sleep_service.create_sleep` (child lock is re-entrant inside the one transaction; ~90 sleeps per reset). The service still judges `in_future` with the real clock, so DB tests patch `sleep_service.now` to the reset's `now` (also lets them use 13 Dec 23:55 style times safely).
- Task 4's "rolled-back savepoint" check is implemented as a stronger case: a reset that fails on its 10th sleep inside a savepoint leaves the previous demo child and sleeps in place. DB tests use 12 Dec instead of 13 Dec for the normal day; the unit tests also run 12:00 (matrix "Midday").
- After review: cutoff tests no longer depend on the random draws (plan-derived expectation, fixed cases at 05:00); safety pass and plan overlap-freedom tested; realism checks cover both DST nights and confirm wakings, catnaps and calm-heavy qualities; purity test also bans clock and shared-RNG calls; savepoint-from-empty test added.
- Verified after the review patches: backend 982 passed, 1 expected failure (`test_db_smoke` DB name) on the private DB `barneloggen_test_2_6`. No frontend change, so no frontend run.
- Real-account test creates the user, child and three sleeps (one open) through the HTTP API, then compares user, child and sleep rows (ids, values, `created_at`) before and after two resets.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (11), Edge Case Hunter (6), Verification Gap (1). 18 findings; 7 grouped as shared root causes -> 14 entries: 9 patched, 0 deferred, 5 rejected (1 of them false). No intent_gap or bad_spec, so no loopback.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Cutoff tests (06:00, 00:05, 23:55 and the seconds test) pass only because of the current random draws; a split night's waking gap at the cutoff makes the last sleep end at `woke` (ECH x2, BH) | low, patch: new `test_the_cutoff_keeps_ends_or_drops_each_planned_sleep` derives the expected output from `_plan` at every test "now"; the fixed-time cases use 05:00 (a night is always running then) |
| 2 | Docstring claims a calendar day looks the same from every "now", but the empty day moves and the cut-off sleep changes (ECH, BH) | low, patch: docstring names both exceptions |
| 3 | The defensive drop pass (overlap / inverted) never runs in a test, and nothing proves it stays idle on real plans (VG, BH) | gap, patch: `test_the_safety_pass_drops_overlapping_and_inverted_sleeps` (monkeypatched `_plan`) and `test_the_plan_itself_never_overlaps` |
| 4 | Spec task's "rolled-back savepoint leaves no demo child or sleep" was not tested from an empty start (ECH) | low, patch: `test_a_rolled_back_reset_leaves_no_demo_child_or_sleep` |
| 5 | Full-day checks never cover a DST night; the comment says they do (BH) | low, patch: realism test runs at 13 Dec, 2 Apr and 29 Oct 2026 so both DST nights are inside the checked range |
| 6 | Dead `if local_day(start) == empty` skip in the 24 h total loop (BH) | low, patch: removed; comment explains why offsets start at 4 |
| 7 | Failing-reset test patched the clock to 00:05 but reset at 06:00; worked only because the injected error came first (BH) | low, patch: clock set to the reset's now; asserts the failure hit on call 10 |
| 8 | Night wakings, catnaps and the calm-heavy weighting are never confirmed to occur (BH) | low, patch: realism test asserts at least one split night (15-45 min gap), one 3-nap day, calm most common |
| 9 | Purity test checks imports only; a `datetime.now()` or module-level `random.*` call would pass (BH) | low, patch: AST check bans now/today/utcnow and any `random.<x>` other than `random.Random` |
| 10 | Naive `now` reaches `delete_all_for_user` before the generator raises (ECH) | low, reject: every caller passes None or an aware time, and `reset_demo` never commits on an exception (the transaction rolls back) |
| 11 | An explicit `now` more than 5 min ahead of the server clock makes `create_sleep` raise `in_future` (ECH) | low, reject: only tests pass an explicit `now` (they patch the service clock); production passes None |
| 12 | `reset_demo_in` does not catch `ApiError` from `create_sleep`, so "must not abort startup" is only partly met (BH) | false: times are <= the `now` captured before the writes, which is <= the service clock; the child is new and empty; the generator output is overlap-free and tested, so neither `in_future` nor `sleep_overlap` can fire |
| 13 | Demo login fallback and startup now make ~90 sequential `create_sleep` calls; elapsed time not logged (BH) | low, reject: ~0.5 s per reset locally; the fallback runs only when the demo user is missing (startup always resets) |
| 14 | `cheap_bcrypt` fixture copy-pasted from `test_sleeps.py` and autouse for the file (BH) | low, reject: follows the existing pattern; moving it to `conftest.py` touches files other parallel stories edit |

## Design Notes

- Wall time to UTC: `datetime.combine(day, time(h, m), tzinfo=tz).astimezone(UTC)`. Anchors stay out of the DST hours, so `fold` never matters; a split night is `start + first_part`, `+ gap`, then up to the planned morning end.
- Nights belong to the day they start (grouping by `started_at`); the night that starts on the empty day is skipped too, so the empty day has no starts while the night before it still ends that morning.

## Verification

Environment: Windows, Git Bash; Docker Postgres 18 on localhost:5432 (`barneloggen-db-1`). Use only the private DB `barneloggen_test_2_6` (`docker exec barneloggen-db-1 psql -U barneloggen -c "CREATE DATABASE barneloggen_test_2_6"`); never touch `barneloggen`/`barneloggen_test`. Edit files as UTF-8.

**Commands:**
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_2_6 uv run pytest` -- all pass except `tests/api/test_db_smoke.py::test_test_database_is_reachable` (expects the name `barneloggen_test`).
