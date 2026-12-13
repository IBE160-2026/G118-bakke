---
title: 'Story 6.2: README and the grading path'
type: 'chore'
created: '2026-12-13'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-6-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The README grew story by story ("Kjør lokalt", "Utvikling", "Testene i én kjøring", Railway). A grader cannot see the shortest path to a mock AI draft, and it does not document every CLI command with its flags, every `.env.example` variable, Mock Mode vs OpenRouter, the no-medical-advice rule, the fictional demo data, or a demo script. Nothing proves the demo script runs cleanly on a fresh `reset-demo`.

**Approach:** Rewrite the README's top half in short, concrete bokmål: a grader path (clone → `docker compose up` → http://localhost:3000 → "Prøv demo" → "Skriv en setning" → mock draft, no `.env`/key/account), a ~3-minute demo script (login, sleep, meal by sentence, food catalog, overview, delete in the day view via the "I dag" link), Mock Mode vs OpenRouter, the AI and demo-data statements, the dev profile, the test run (pytest with `TEST_DATABASE_URL`, Vitest, Playwright), `npm run gen:api`, a CLI table from `backend/app/cli.py`, and a table of every `.env.example` variable. The Railway section (Story 6.3) is kept verbatim and linked. Add a Playwright spec that follows the demo script step by step and run it, with the 6.1 journeys, against a separate `bl-e2e` stack on :3100.

Decisions taken without asking (user prefers action over dialog):
- The demo sentence is "Emma spiste en halv banan og litt mango", with no clock time: the draft time is "now" at any hour (the 6.1 design sentence's "klokken 10" means 22:00 before 10:05), and "mango" is not in the demo seed, so it appears as a new food ("Ny") at the top of the catalog.
- The demo script deletes that same meal from today's day view, opened through the "I dag" link, so the script leaves the demo data as it found it.
- `.env.example` already holds every variable the app, compose and `gen:api` read; only its comments may change. The Playwright variables (`E2E_*`) are documented in the README only, because Playwright never reads `.env`.
- The new spec runs only in the `phone-390` project (the design width); the 6.1 journeys already cover the screen checks at every width.

</frozen-after-approval>

## Implementation Notes

- Built in the session (no implementation subagent), in worktree branch `worktree-agent-ac31ed280b8924bd4`. Sprint status was not synced: the task forbids touching `sprint-status.yaml`.
- `README.md`: everything above "Ekte bruk på Railway" rewritten (intro with the no-medical-advice and fictional-demo-data statements, grader path, demo script, Mock Mode vs OpenRouter, dev setup and `gen:api`, the test run with `TEST_DATABASE_URL` and the `E2E_*` table, a CLI table with every command and flag from `backend/app/cli.py`, and a table of every `.env.example` variable). The Railway section is unchanged and linked from the intro and from `backup`.
- `.env.example`: unchanged. It already lists every `Settings` field, the compose variables and `FRONTEND_PORT`; `gen:api` reads `API_INTERNAL_URL`, which is there.
- `frontend/tests/e2e/demo-script.spec.ts` + project `demo-script` in `playwright.config.ts` (390×844, depends on `grading-path`). Corrections to the frozen Intent: it runs in its own `demo-script` project at the `phone-390` width, not inside `phone-390`; and it leaves the demo sleep from step 2 behind (only the meal is deleted), as the README says.
- App bug found by the grading-path run: the "I dag" link added in 3b73a55 measured 68×43 px, under the 44 px minimum, so all 12 UJ journeys failed their screen check on Oversikt. `DayBand.tsx` now sets `h-11` instead of `py-2.5`; `board.test.tsx` asserts it. The demo spec now runs the screen and board checks on Oversikt too.
- Verified on a separate stack: `FRONTEND_PORT=3100 docker compose -p bl-e2e up --build -d --wait`, then `E2E_BASE_URL=http://localhost:3100 E2E_COMPOSE_PROJECT=bl-e2e npm run test:e2e`: 14 passed (smoke, demo script, UJ-1–3 at 360/390/640/1280). Vitest 610 passed, typecheck clean. Stack torn down with `down -v --rmi local`. No backend change, so pytest was not run.

## Review Triage Log

| # | Finding (Blind Hunter) | Verdict and evidence | Route |
|---|---|---|---|
| 1 | Spec says `phone-390`, config adds a `demo-script` project | low: wording in the frozen block | patch: corrected in Implementation Notes |
| 2 | "Leaves the demo data as it found it" is false (the sleep stays) | low: README already says the sleep stays | patch: corrected in Implementation Notes |
| 3 | Spec unfinished, no verification recorded | false at review time (spec was mid-build); now recorded above | — |
| 4 | Step 5 and step 6 do not prove yesterday / today | medium: any row/date would pass | patch: browser's Oslo date; asserts the first row is yesterday and "I dag" opens `/oversikt/{today}` |
| 5 | Draft subline, "?" mark and "Første gang" unasserted | low, one line each | patch |
| 6 | Only page errors and 5xx count as errors | medium: a handled 4xx would pass | patch: any 4xx after sign-in fails too (the pre-login 401 session check is by design) |
| 7 | Vague readiness signal for the grader | low | patch: README names `✓ Ready` from `frontend-1` |
| 8 | "Compose passes the variables on" overstated | low | patch: README lists what compose forwards |
| 9 | Meal-plus-question case missing from the AI statement | low | patch: README covers both cases with the app's copy |
| 10 | Demo script never shows the guardrail | low, beyond the AC's demo list | reject |
| 11 | Playwright config header out of date | low | patch |
| 12 | Mixed URL matchers; `rated`/`woken` share a pattern | false: no query strings on these calls, and `rated` is awaited before `woken` is registered | reject |
