---
title: 'Story 3.4: Demo meals for four weeks'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'b6632c42c47ed1e8bc6ccf86dac23d4e79257e31'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-3-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After "Prøv demo" Emma has four weeks of sleep but no meals, so the Mat tab, the Food Catalog ("Ny" badges) and the overview's meal parts are empty for the grader.

**Approach:** Extend the pure generator in `app/seed/generator.py` with `generate_demo_meals(now, tz)`: about 28 days of breastfeeding, bottle and solids meals for a ~9-month-old, placed in the awake windows of the same day's sleep draws, with a fixed list of Norwegian baby foods introduced on fixed day offsets. `reset_demo_in` writes each meal through `meals_service.create_meal` in the same transaction as Emma and her sleeps.

## Boundaries & Constraints

**Always:**
- `generate_demo_meals(now: datetime, tz: ZoneInfo) -> list[DemoMeal]`; frozen dataclasses `DemoMeal(meal_type, started_at, ended_at, side, amount_ml, bottle_subtype, items)` and `DemoItem(name, amount, unit)`; UTC-aware, whole minutes, sorted by start. Pure: stdlib, `sleep.domain` and `meals.domain` only. Naive `now` → `ValueError`. Same instant → identical output. Every value passes the meal create schemas and service rules (breastfeeding 1–600 min, bottle 1–2000 ml, 1–20 items, unit only with amount).
- Own per-day RNG stream (`MEAL_RNG_SEED`, day ordinal), separate from the sleep RNG, so sleep output does not change except for the empty-day fix below. Reuse `DEMO_DAYS`, `EMPTY_DAY_OFFSET` and the cutoff (`now` floored to the minute − 1 min).
- Cutoff: a meal starting after the cutoff is left out; a breastfeeding still running at the cutoff is left out (not cut short). Every `started_at`/`ended_at` ≤ cutoff.
- No meal starts on local day `today − EMPTY_DAY_OFFSET`. Empty-day fix in the sleep plan: a night that starts the day before the empty day is not split when the second part would start on the empty day (2.6 put a sleep start on the empty day for ~28 % of dates).
- No meal lies inside any planned sleep (breastfeeding interval or bottle/solids instant), and meals never overlap each other. Daily pattern (day with all draws): morning breastfeed at wake; breakfast solids; an optional milk feed after nap 1; lunch solids on most days; a milk feed (bottle or breastfeed) after nap 2; dinner solids ~16:00–17:30 after the last nap; a bedtime feed (breastfeed or bottle) ending before bedtime; a night breastfeed inside a night waking when the night is split. So 2–3 solids and 3–5 milk feeds a day; night feeds only in logged wakings.
- Foods (display spellings, aligned with design screen 10): Havregrøt, Banan, Gulrot, Potet (offset 27, the first day), Pære 24, Kylling 20, Søtpotet 17, Yoghurt 13, Laks 10, Brokkoli 8, Blåbær 2, Avokado 1. A food never appears before its offset day and appears in a meal on that day; so Blåbær and Avokado are first-time foods inside the last seven days for every "now". No two names merge under `normalize_name()`/`inflection_bases()`.
- `reset_demo_in(session, now=None)` keeps its signature and single clock reading; after the sleeps it writes each meal via `meals_service.create_meal(session, demo.id, child.id, <Create model>)`, never commits, logs counts only.
- A final pass drops any meal that breaks the rules above (defensive; a seed bug must never abort startup).

**Never:** no migration, no new route, no frontend change, no change to the meals or sleep services/schemas, no bulk insert bypassing the service, no real names or data, no touching non-demo rows, no change to sleep output beyond the empty-day fix.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Midday | now 13 Dec 12:00 Oslo | ~27 days of meals, all three types, Blåbær/Avokado first logged in the last 7 days, no meal on today − 3 | |
| Early night | now 00:05 | nothing today (cutoff 00:04); yesterday complete | |
| Morning | now 06:00 | a morning breastfeed still running at 05:59 is left out | |
| Late evening | now 23:55 | today complete through the bedtime feed | |
| DST days | 29 Mar / 25 Oct 2026 at 00:05, 06:00, 23:55 | no overlap with sleeps, nothing after cutoff, valid durations | |
| Any date | every noon over two years | today − 3 has no sleep or meal start; every other day in today − 6 … today − 1 has entries | |
| Repeat | same now (UTC vs Oslo) | identical list | |
| Reset with real data | Real Account with child, sleeps, meals, foods | its rows unchanged | |

</frozen-after-approval>

## Code Map

- `backend/app/seed/generator.py` -- add the meal plan next to the sleep plan; reuse `_draw_day` (wake, naps, bedtime, waking), `_local`, `RNG_SEED`/`DEMO_DAYS`/`EMPTY_DAY_OFFSET`. Factor the night (start, optional waking gap, end) so the sleep plan and the night feed use one computation; apply the empty-day fix there.
- `backend/app/seed/demo.py` -- `reset_demo_in`: after sleeps, map each `DemoMeal` to `BreastfeedingCreate(ended_at=…)`, `BottleCreate` or `SolidsCreate(items=[…])` and call `meals_service.create_meal`; update docstring.
- `backend/app/modules/meals/service.py` -- `create_meal(session, user_id, child_id, data) -> (meal, created)`; locks the child, judges `in_future` with `now()` (tests patch `meals_service.now`). Do not change.
- `backend/app/modules/meals/{schemas,domain}.py` -- create models, literals, limits, `plan_foods`; reuse.
- `backend/tests/unit/test_seed_generator.py` -- 2.6 tests incl. the purity test's allowed-import set (add `app.modules.meals.domain`); keep passing.
- `backend/tests/api/test_demo_sleeps.py` -- pattern for DB seed tests (`use_clock`, spy, savepoint failure, real-account snapshot).
- `backend/tests/api/test_cli_and_seed.py::test_reset_demo_deletes_demo_foods_and_keeps_real_foods` -- asserts the demo user has no foods after reset; must now expect exactly the generated foods (no "Kiwi").

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/seed/generator.py` -- `MEAL_RNG_SEED`, food table, `DemoMeal`/`DemoItem`, `generate_demo_meals`, shared night helper with the empty-day fix; module docstring.
- [x] `backend/app/seed/demo.py` -- write meals through the service.
- [x] `backend/tests/unit/test_seed_meals.py` -- matrix rows without a DB: cutoff, whole minutes, UTC, sorted, determinism, naive now, empty day (incl. a two-year sweep for sleeps and meals), every other window day has entries, all three types, 2–3 solids and ≥ 3 milk feeds per full day, schema validation of every meal, no overlap with sleeps or other meals, night feeds inside wakings, foods introduced gradually and never before their day, first-time foods in the window, no name merges, purity.
- [x] `backend/tests/unit/test_seed_generator.py` -- purity import set.
- [x] `backend/tests/api/test_demo_meals.py` -- resets at the 9 matrix nows write exactly the generated meals via `create_meal` (spy) and a second reset replaces them; DB foods equal the food table with correct `first_for_child`; a failure on a meal rolls back the whole reset (child, sleeps, meals, foods); Real Account user, child, sleeps, meals, items and foods unchanged after two resets.
- [x] `backend/tests/api/test_cli_and_seed.py` -- update the demo-foods test.

**Acceptance Criteria:**
- Given `reset-demo` runs, when it finishes, then Emma has the generated sleeps and meals and nothing else, in one transaction.
- Given the overview for the last seven days after a reset at any noon, then exactly one past day (today − 3) has no sleeps and no meals, and at least one food has its first item in the window.

## Implementation Notes

- Decisions (user prefers action; no open questions): night feeds only inside logged night wakings (no meal inside a logged sleep); a breastfeed still running at the cutoff is dropped; today may be empty right after midnight (00:05), as for sleeps; food introduction is tied to offsets from today (not calendar days) so the "Ny" badges always show; the food list follows design screen 10 plus Gulrot, Potet, Laks.

- Implemented directly in the planning session (as in Story 2.6: the orchestrator asked only for the three reviewer subagents, and the planner held the full context). `sprint-status.yaml` and `.logs/` not touched (parallel builds; the orchestrator updates them). Spec ~1.4k words (over the 1600-token guide) by choice: one cohesive seed story.
- `generator.py`: `_night()` is the one night computation (used by `_plan` and the night feed); a split whose second part would start on the empty day stays one whole night. A sweep over 2026-2027 found the old plan put a sleep start on today − 3 for 201 of 730 noons; now 0. Sleep output is otherwise unchanged (the 2.6 tests pass as they were).
- Meals: per-day `random.Random(MEAL_RNG_SEED * 10_000_000 + ordinal)`, `MEAL_RNG_SEED = RNG_SEED + 1`. Morning breastfeed at wake + 0–10 for 10–20 min; breakfast (grøt 80 % / yoghurt, fruit 70 %); feed after nap 1 on 50 % of days (8–15 min); lunch on 70 % (veg/carb, + fruit/yoghurt 50 %); after nap 2 a bottle (60 %, 120–210 ml, formula 60 / expressed 40) or an 8–15 min feed; dinner (carb + veg, protein 70 %); bedtime bottle (25 %) or a 10–20 min feed ending 0–5 min before bedtime; night feed 8–25 min starting 2–5 min into the waking. Side weights left 35 / right 35 / both 15 / none 15. Items: first time = smallest amount of that food; otherwise 20 % without amount. ~174 meals at a midday "now".
- `FOODS` is public (`DemoFood`: name, kind, intro_offset, unit, amounts); a food appears first on its intro day in breakfast (grain/fruit/dairy) or dinner (veg/carb/protein). Blåbær (today − 2) and Avokado (today − 1) are the "Ny" foods.
- `demo.py::_meal_create` maps a `DemoMeal` to `BreastfeedingCreate(ended_at=…)`, `BottleCreate` or `SolidsCreate`; `reset_demo_in` writes sleeps, then meals, then logs both counts. Cost: one reset is ~3.5–4 s on the local Docker DB (meals ~3 s: each `create_meal` locks the child, reads food keys, upserts, inserts and reads the meal back).
- Tests: `test_demo_sleeps.py` stubs `generate_demo_meals` to keep its 2.6 focus and run time; `test_demo_meals.py` resets once per matrix "now" (twice for the first) to keep the suite time down. The two-year empty-day sweep takes ~14 s.

- Verified before the review patches: backend 1384 passed, 1 expected failure (`test_db_smoke`, DB name) on the private DB `barneloggen_test_3_4` (4:55). After the review patches (tests and docstrings only, no logic change): `tests/unit/test_seed_meals.py` + `test_seed_generator.py` 205 passed; the final full re-run was stopped by the host for low memory, so the patched `tests/api/test_demo_meals.py` (constant/name derivations only) has not been re-run against the DB.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (10), Edge Case Hunter (2), Verification Gap (0: "No verification gaps found"). 12 findings; the two Edge Case Hunter findings repeat parts of Blind Hunter #1, and one Blind Hunter bullet carried two claims (#8, #12) -> 12 entries: 7 patched, 0 deferred, 5 rejected (1 of them false). No intent_gap or bad_spec, so no loopback.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Meal safety pass checks timing only; a plan value outside the schema/service limits (duration, ml, items, unit without amount) would raise in `_meal_create`/`create_meal` and abort startup (ECH, BH) | low, reject: every value is bounded by construction (feeds 8-25 min, 120-210 ml, <= 4 items, unit always with amount) and every meal is validated against `MealCreate` at 12 "now"s; a guard for an unreachable state adds code |
| 2 | `rng.randint(8, min(25, gap - delay - 2))` raises if a waking lasts < 15 min (ECH, BH) | false: the waking is drawn `randint(15, 45)` and the delay <= 5, so the upper bound is always >= 8 |
| 3 | Any-noon sweep checks only which days have entries; "safety pass drops nothing" and "each food first logged on its day" run at 12 fixed instants only (BH) | low, patch: the two-year sweep also asserts output == plan within the cutoff and every food's first day == its intro day |
| 4 | Meal safety pass branches never run in a test (BH) | low, patch: `test_the_safety_pass_drops_meals_that_break_a_rule` (monkeypatched `_meal_plan`: empty day, overlap, zero length, inside a sleep, after / running at the cutoff) |
| 5 | Module docstring claims calendar-day stability without the new night-before-empty-day exception and without the meal/food RNG split (BH) | low, patch: docstring names the exception and the two meal streams (food choices draw from their own `_food_rng`, so meal times of a calendar day do not depend on the food schedule). The sleep change itself is covered by the two-year sweep in `test_seed_meals.py` |
| 6 | `test_a_breastfeed_running_at_the_cutoff_is_left_out` is vacuous for most "now"s (BH) | low, patch: removed; the deterministic `test_a_running_breastfeed_is_dropped_not_cut_short`, `test_the_plan_itself_keeps_every_rule` (06:00) and the safety-pass test cover the rule |
| 7 | Late-evening test checks the bedtime feed's start, not its end (BH) | low, patch: asserts the end is at or before bedtime |
| 8 | ~3.5-4 s per reset: "Prøv demo" fallback holds a transaction that long when the demo user is missing, and unstubbed resets slow other test files (BH) | low, reject: the intent requires every meal to go through `create_meal` (lock, food keys, upsert, insert, read-back per meal); the fallback runs only when startup has not created the demo user; full suite 4:55 |
| 9 | `_meal_create` uses asserts and a trailing `raise AssertionError` instead of `assert_never`; `DemoMeal` is a loose optional-field bag (BH) | low, reject: no reachable harm (an unknown type still fails loudly); every meal is validated against the contract in tests |
| 10 | Tests hard-code `days=3` and the names Blåbær/Avokado; CLI test relies on no food having `intro_offset == 0` (BH) | low, patch: tests use `EMPTY_DAY_OFFSET` and derive the window foods from `FOODS`; the food-table test pins `intro_offset >= 1` |
| 11 | `FOODS` rules (first amount smallest, intro offset in 1..27 and not the empty day) unchecked (BH) | low, patch: `test_the_food_table_keeps_its_own_rules` |
| 12 | Two-year sweep (~14 s) not marked slow (BH, part of #8) | low, reject: the project has no slow marker; the sweep is the matrix "any date" row |

## Design Notes

- Awake windows come straight from `_draw_day`: breakfast at wake + 45–75 min (< nap 1 start ≥ wake + 135); lunch at nap-1 end + 45–75 (< nap 2 start ≥ nap-1 end + 165); milk feeds start 5–15 min after a wake-up and last ≤ 15 min; dinner = clamp(16:00–17:30, ≥ last nap end + 45, ≤ bedtime − 45); bedtime feed ends 0–5 min before bedtime. All daytime anchors are local wall times ≥ 05:45; the night feed is an elapsed offset inside the waking gap, so DST never matters.

## Verification

Environment: Windows, Git Bash; Docker Postgres 18 on localhost:5432 (`barneloggen-db-1`). Private DB only: `docker exec barneloggen-db-1 psql -U barneloggen -c "CREATE DATABASE barneloggen_test_3_4"`; never touch `barneloggen`/`barneloggen_test`. Edit files as UTF-8 (Python `read_bytes().decode("utf-8")`).

**Commands:**
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_3_4 uv run pytest` -- all pass except `tests/api/test_db_smoke.py` (expects the DB name `barneloggen_test`).
- `cd backend && uv run ruff check app tests` -- clean (if ruff is configured).
