# Epic 6 Context: Daily use on Railway and grading handoff

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

This epic closes Tier 1. It adds no new features. It proves that what Epics 1–5 built works end to end and hands it over in two directions. The grader gets a README that takes a fresh clone to a demo with a mock AI draft, with zero keys and no account. Automated Playwright runs of the three user journeys at phone width back up that README. The author gets Barneloggen deployed on Railway with their Real Account, used daily on their phone, plus a pg_dump backup run from the laptop. The real OpenRouter model is checked against the test sentences before anyone relies on it. Final deadline is 2026-12-15. A roughly three-minute demo must run without errors on demo data by then.

## Stories

- Story 6.1: The three journeys pass end to end
- Story 6.2: README and the grading path
- Story 6.3: Real daily use on Railway with a backup
- Story 6.4: Confirm the real AI model

## Requirements & Constraints

- **Journeys to automate:**
  - **UJ-1:** demo login → "Skriv en setning" → a solids sentence → fill in or leave the missing amount → "Lagre måltid". The meal lands as a tile in the day band. No meal POST is sent before the confirm tap; an AI draft is never auto-approved.
  - **UJ-2:** start a sleep and wake it up. Then log a sleep after the fact across midnight (22:40–03:15). Then try an overlapping interval: it is rejected with the screen-06 banner and nothing else changes. Overlap rejection must hold in 100% of cases.
  - **UJ-3:** open Oversikt → tap a week row → delete an entry. The entry is gone from the day view, the band and the week row, and stays gone after a reload.
- **Accessibility checks on every visited screen:**
  - At 360×800: no horizontal page scroll (`scrollWidth ≤ clientWidth`), and every visible button, link, chip and input is at least 44×44 px.
  - At 1280×800: no horizontal scroll, a centred column of at most 640 px, and form content of at most 480 px.
- **One documented test run:** the Vitest suites (`lib/time.ts`, token drift) and the full pytest suite pass in the same run the README describes.
- **Grader path:** a fresh clone with only Docker. `docker compose up`, open `http://localhost:3000`, tap "Prøv demo" for a full demo, and "Skriv en setning" gives a mock draft. No `.env`, key or account is needed.
- **README content:**
  - The dev setup, and how to run pytest (incl. `TEST_DATABASE_URL`), Vitest and Playwright.
  - `npm run gen:api` and every CLI command.
  - Mock Mode vs OpenRouter, and every variable in `.env.example`.
  - A plain statement that the AI never gives medical advice and that demo data is fictional.
  - A demo script of about three minutes (login, sleep, meal by sentence, catalog, overview, day delete) that runs cleanly after a fresh `reset-demo`.
- **Privacy:**
  - Real child data lives only on Railway, never in the local compose stack, the source or the seed.
  - Demo login on the deployed instance never reaches the Real Account.
  - API keys never reach the frontend.
- **AI acceptance:** each meal type scores at least 8 of 10 test sentences against the real model. No ambiguous or guardrail sentence produces invented data or advice.

## Technical Decisions

- **Playwright:** runs against the default compose stack on `:3000` in Mock Mode, not against `next dev`. This also automates the grading-path smoke check that was deferred (compose order, the `/api` rewrite, `/api/health`, `/api/docs`).
- **Local stack:**
  - Exactly three services: `db`, `backend`, `frontend`. Only the frontend port is published.
  - The backend entrypoint `python -m app.cli start` runs `alembic upgrade head`, then `reset-demo`, then uvicorn. Healthchecks gate startup order.
  - Dev setup: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend` publishes db 5432 and backend 8000 and runs `cli dev`. `next dev` runs on the host with `API_INTERNAL_URL=http://localhost:8000`.
  - pytest runs on the host against `TEST_DATABASE_URL` (`barneloggen_test`, created by `db/init`).
- **CLI (`app/cli.py`, click):** `start`, `dev`, `reset-demo`, `create-user`, `ai-eval`, `backup`. Since Story 1.6 a Real Account can also be created in the app (`POST /api/auth/register`, `/registrer`); `create-user` stays.
- **Railway (one project):**
  - The Postgres template plus two services built from the repo Dockerfiles. Each service auto-deploys from `main` with its own watch path.
  - `backend`: root `/backend`, no public domain, `PORT=8000`, uvicorn on `--host ::` (IPv6 private network), healthcheck `/api/health`.
  - `frontend`: root `/frontend`, public domain, build arg `API_INTERNAL_URL=http://backend.railway.internal:8000`. Rewrites are resolved at `next build`, so this must be a build arg.
  - Backend variables: `APP_ENV=production`, a required `JWT_SECRET` (non-default, at least 32 bytes outside local, otherwise the backend refuses to start), and `DATABASE_URL=${{Postgres.DATABASE_URL}}`. Config rewrites the scheme to `postgresql+asyncpg`.
  - Outside local, the `bl_session` cookie is Secure.
  - Migrations and `reset-demo` run on every deploy. They touch only the demo user.
  - The Real Account is created in the app ("Opprett konto", Story 1.6), or once with `railway ssh` into `backend`, then `python -m app.cli create-user`.
- **Backup:** `cli backup` runs `pg_dump` from the laptop against `DATABASE_PUBLIC_URL` and writes a timestamped file outside the repo. It is the guaranteed backup, because Railway Hobby volume backups are unconfirmed. The README documents how to restore into a local database.
- **No CI:** Railway auto-deploys from `main`. Tests run locally before each push.
- **AI model:**
  - The default `OPENROUTER_MODEL=mistralai/mistral-small-2603` is an assumption until `cli ai-eval` passes. The fallback candidate is `google/gemini-3.5-flash-lite`.
  - `ai-eval` reruns the fixtures `ai_sentences`, `ai_ambiguous` and `ai_guardrail` against the real model, through the same guard.
  - Provider routing stays `zdr: true`, `data_collection: "deny"`, `allow_fallbacks: false`.
  - The key has a 5 USD credit cap. AI rate limits are per user, and all demo visitors share one bucket.
  - `/api/health` reports `ai_mode` and the model.
- **Recording the model:** once a model passes, record it in `.env.example`, in the spine's Stack table and in the README. Then clear the `[ASSUMPTION]` markers for the model and the credit cap.
- **Logging:** routes, statuses, error codes and durations only. Never sentences, names or entry values. This matters on the deployed instance, which holds real data.
- **Builds:** `uv sync --locked`, `npm ci`, multi-stage Dockerfiles (`python:3.14-slim`; `node:26-alpine` → standalone). Next.js is pinned to 16.5.1, with a bump to the 16.5.x security patch due after 2026-12-15.

## UX & Interaction Patterns

- The E2E tests assert the designed bokmål copy and states: the "Prøv demo" button, the overlap banner "Overlapper med en annen søvn" with the conflicting times, the day band tiles, the week rows and the inline delete confirmation ("Slett").
- Above 640 px the layout is a wide column: centred at up to 640 px on the lilac ground, with forms, chips and buttons in a centred block of up to 480 px. The 1280 px run checks exactly this.

## Cross-Story Dependencies

- 6.1 and the README's demo script in 6.2 need Epics 1–5 complete (demo login, sleep, meals, AI draft in Mock Mode, overview and day view).
- 6.3 needs only Epic 1's Dockerfiles, the startup guard, the CLI and the identity work. It can start early, but daily use needs Epics 2–5 deployed.
- 6.4 needs Epic 4's guard, provider and fixtures plus a real key. Its result feeds the README (6.2) and `.env.example`.
- Open decision: the demo account is shared and writable by every visitor. One visitor's input, possibly a real name, is visible to everyone until the next `reset-demo`. This matters on the public Railway instance.
