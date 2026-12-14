---
stepsCompleted: [1, 2, 3, 4]
status: final
updated: '2026-12-14'
courseCorrections:
  - '2026-12-13: Epic 7 (diaper logging) moved from Tier 2 into this release at the author''s request; built on branch feature/bleier'
inputDocuments:
  - .docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/prd.md
  - .docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/addendum.md
  - .docs/planning-artifacts/architecture/architecture-G118-bakke-2026-12-12/ARCHITECTURE-SPINE.md
  - DESIGN.md
  - PRODUCT.md
  - .impeccable/surfaces/able-2026-12-12-dagsrytme-02-oversikt-svg-3b60e3de.md
  - .docs/planning-artifacts/ux-designs/impeccable-2026-12-12/dagsrytme/_generator.py
excludedDocuments:
  - .docs/planning-artifacts/ux-designs/ux-G118-bakke-2026-12-03/ (BMad UX, discarded 2026-12-12; root DESIGN.md is the authority)
---

# Barneloggen - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for Barneloggen, decomposing the requirements from the PRD, the Dagsrytme UX design (root `DESIGN.md`, `PRODUCT.md` and screens 01–25), and the Architecture Spine (AD-1…AD-28) into implementable stories.

Ground rules for every story:

- The Architecture Spine decides; stories cite AD ids and never re-decide them.
- Root `DESIGN.md` is the only visual authority. The screen SVGs in `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/dagsrytme/` (numbered 01–25) are the reference for layout and copy.
- Final delivery deadline is 2026-12-15. The PRD's ~10 December feature freeze (SM-5) no longer applies; SM-5's "three-minute error-free demo" still does.
- The repository has no application code yet (greenfield).

## Requirements Inventory

### Functional Requirements

FR-1: A parent can sign in to their Real Account, or use a one-tap Demo login into the seeded Demo Account, without any API key. Demo login needs no credentials beyond the tap and never grants access to a Real Account's data; Real and Demo sign-in are isolated server-side with no code path across them.
FR-2: A parent can create, view and edit a Child profile (name, birth date, optional nickname, optional comment). No photo in Tier 1. Every later Sleep and Meal Entry carries the `child_id` it was logged against. The data model supports more than one Child per account; the switching UI is Tier 2.
FR-3: A parent can start a Sleep Entry for a Child at any time, recording only the start time.
FR-4: A parent can add the end time to an open Sleep Entry later (including the next day). Duration is computed automatically once both exist. An open Sleep Entry is visibly distinguishable from a completed one.
FR-5: The system rejects any new or completed Sleep Entry whose interval overlaps another Sleep Entry of the same Child, including across midnight. Touching endpoints are allowed. 100% of overlap test cases are rejected. Rejection shows a clear message; nothing is silently modified or dropped.
FR-6: A parent can set a Sleep Entry's Sleep Quality to `calm`, `restless` or `not rated`, and change it again at any later time (the one in-place edit allowed). `not rated` is never computed or displayed as `calm`.
FR-7: A parent can delete a Sleep Entry. Timestamp mistakes are corrected by deleting and re-logging; in-place timestamp editing is Tier 2.
FR-8: A parent selects a Meal Type (`Breastfeeding`, `Bottle` or `Solids`) when logging a Meal Entry.
FR-9: A parent can log a Breastfeeding Meal Entry with a start time, a duration (or end time) and an optional side (left / right / both).
FR-10: A parent can log a Bottle Meal Entry with a time, an amount in ml and a Bottle Subtype (`expressed breast milk` or `formula`).
FR-11: A parent can log a Solids Meal Entry with a time and one or more MealItems, each a Food with an optional amount/unit. An unknown Food name is created in the Food Catalog automatically without blocking the entry. The Food Catalog shows when each Food was first logged and how many times it has been logged since.
FR-12: A parent can delete a Meal Entry of any type. Correction is delete and re-log; in-place editing is Tier 2.
FR-13: Given a parent's free-text sentence (typed or dictated via the keyboard), the system returns an editable AI Draft matching the relevant Meal Type's fields, shown beside the original text. Works for all three Meal Types. Drafts are correct, or need at most one correction, in at least 8 of 10 test sentences per Meal Type.
FR-14: An AI Draft is never saved until the parent explicitly confirms it. No code path persists an AI Draft without the parent's confirmation action.
FR-15: The AI never invents an amount, food or duration the sentence did not state; unclear or missing values are left blank for the parent. A fixed test set of ambiguous sentences never produces a fabricated quantity or food name.
FR-16: When `OPENROUTER_API_KEY` is not set, the system returns deterministic mock drafts, so the whole entry flow (including Demo login) works with no key, no paid account and no network call to the provider. A fresh checkout with no `.env` can complete UJ-1 end to end. `.env.example` at the repo root documents every variable and marks the key optional. A failed or timed-out live AI call falls back to an empty, manually fillable draft and never blocks logging.
FR-17: A parent sees Sleep and Meal Entries for the last 7 days (the 7 most recent local calendar days including today), grouped per local calendar day, in one view. A Sleep Entry crossing midnight appears under the day it started with its full duration, never split.
FR-18: A parent can delete a mis-logged Sleep or Meal Entry directly from the 7-Day Overview (same behavior as FR-7/FR-12).
FR-19 (added 2026-12-13, Epic 7): A parent can log a Diaper Entry for a Child with a time, a kind (`wet`, `dirty` or `both`), an optional colour and an optional consistency (only for `dirty` or `both`), and an optional comment. A Diaper Entry has no duration and never interacts with sleep overlap.
FR-20 (added 2026-12-13, Epic 7): A parent can delete a Diaper Entry, sees diapers in the 7-Day Overview (FR-17) next to sleeps and meals, and can delete one from the day view (FR-18). Correction is delete and re-log.

### NonFunctional Requirements

NFR1 (Performance, SM-1): A parent completes a Sleep or Meal Entry in under 10 seconds, one-handed, on a phone.
NFR2 (Accessibility): WCAG AA contrast; every tap target at least 44×44 px; logging works with no horizontal page scrolling or overlap at 360 px viewport width. The lecturer explicitly asked for checkable basic universal design.
NFR3 (Correctness): Sleep-overlap rejection holds in 100% of test cases, including cross-midnight (SM-C1: never relaxed for UX). AI Draft accuracy holds in ≥ 8/10 test sentences per Meal Type (SM-2).
NFR4 (Local runnability, SM-4): The full core flow, including Demo login and an AI Draft, runs after cloning and following the README, with zero API keys, zero paid accounts and zero network calls to the AI provider when no key is configured. Clarified 2026-12-14: that is Mock Mode; full AI functionality needs the grader's own OpenRouter API key (PRD SM-4).
NFR5 (Empty and error states): Every feature has a visible empty state and a visible error state (failed save, network error), not just the happy path.
NFR6 (Test coverage): Sleep-interval correctness (FR-5, incl. cross-midnight) and AI Draft safety (FR-15) are covered by automated tests before Tier 1 is complete. A guardrail test set of "is this normal?"-style input always gets a non-judgmental, descriptive result.
NFR7 (Safety, PRD §6.1): No medical advice, diagnosis or dosage guidance anywhere. Enforced by a fixed-schema AI output with no free-text advice path, not by a disclaimer alone.
NFR8 (Privacy, PRD §6.2): Demo and Real Accounts are separated by server-side access control. Real child data never appears in source code or seed data; development and demo run on fictional data only.
NFR9 (Secrets): API keys are never exposed to the frontend.
NFR10 (AI data minimization): AI calls go through OpenRouter and send only what a draft needs: never a name, photo, birth date or child id.
NFR11 (Platform): Responsive web app usable on mobile (primary), tablet and PC.
NFR12 (Language): All UI copy is Norwegian bokmål, sentence case, with no language switcher. Code, DB and API use the English Glossary terms.
NFR13 (Demo readiness, SM-5): A roughly three-minute demo runs error-free on Demo data by the 2026-12-15 deadline.
NFR14 (Counter-metric SM-C2): AI Draft confirmation is never auto-approved or skipped.

### Additional Requirements

From `ARCHITECTURE-SPINE.md`. Each item names the AD it comes from.

**Starter / scaffold (affects Epic 1 Story 1)**

- AR1: No starter template is named. The project is greenfield and is scaffolded to the Structural Seed: repo root holds `docker-compose.yml`, `.env.example`, `README.md`, `db/init/`; `backend/` is a uv project (`pyproject.toml`, `uv.lock`, `Dockerfile`, `alembic/`, `app/{main.py, cli.py, core/, modules/, seed/}`, `tests/{unit,api,fixtures}/`); `frontend/` is Next.js App Router (`package.json`, `Dockerfile`, `next.config.ts`, `src/{app, modules, lib, components}`, `tests/{unit,e2e}/`) with shadcn/ui initialised. Versions are pinned to the spine's Stack table.
- AR2 (AD-1): Exactly three services in Tier 1: `db` (Postgres 18), `backend` (FastAPI), `frontend` (Next.js). No Caddy, Redis, object storage, email, payments, backup cron, watchdog, Cloudflare worker, `FEATURE_*` flags, plugins or CSP.
- AR3 (Paradigm): Modular monolith in vertical slices `identity`, `children`, `sleep`, `meals` (incl. Food Catalog), `ai_draft`, `overview`, each `router → service → repository` with pure rules in `domain.py`. `domain.py`, `guard.py`, `lexicon.py` import nothing from FastAPI, SQLAlchemy or other slices; shared pure helpers live in `core/text.py`. Only `overview` reads another slice's repository. `seed/demo.py` writes through services. Frontend `src/modules/<slice>/` mirrors the backend; a module may import only another module's `hooks.ts`.

**Runtime, transport and contract**

- AR4 (AD-2): Single origin. The browser calls only relative `/api/*`; `next.config.ts` (`output: "standalone"`) rewrites `/api/:path*` to `${API_INTERNAL_URL}/api/:path*` (Docker build arg, default `http://backend:8000`). FastAPI docs at `/api/docs` and `/api/openapi.json`. No CORS middleware, no `NEXT_PUBLIC_*` variables. Server components never fetch API data; all reads and writes go through TanStack Query on the client.
- AR5 (AD-3): The backend owns persistence and every business rule (overlap, ownership, food normalization, AI guarding, future-time check). zod is used for form pre-validation only; the server's answer decides.
- AR6 (AD-4): Pydantic schemas are the contract source. `openapi-typescript` generates `frontend/src/lib/api/schema.d.ts` from `/api/openapi.json`; the file is committed and regenerated on every schema change. Hand-written request/response types are forbidden. JSON is snake_case end to end.
- AR7 (Conventions): `lib/api/client.ts` `apiFetch` is the only caller of `fetch`; it parses the error envelope, throws `ApiError(code, details)`, sends a 401 to `/logg-inn`, and turns a network failure into `network_error`. Query keys are `[slice, child_id, …]`; every mutation invalidates `overview` and its own slice.
- AR8 (AD-16): Every non-2xx response is `{"error": {"code", "message", "fields"?, "details"?}}` with an English debug `message`. Codes come only from the closed registry: `validation_error, unauthorized, invalid_credentials, not_found, rate_limited, conflict, sleep_overlap, sleep_end_before_start, sleep_already_completed, in_future, internal_error`, plus client-only `network_error`. `frontend/src/lib/errors.ts` maps every code to bokmål, including wording for a missing `details` and for an open conflict ("pågår").
- AR9 (AD-24): One `AsyncSession` per request; services never `rollback()` and keep using the session. A global handler maps SQLSTATE `23P01` to 409 `sleep_overlap` (no `details`) and `23505` to 409 `conflict`.
- AR10 (AD-26): Idempotent create. The client generates a UUID `id` at first submit, reuses it only for "Prøv igjen" with an unchanged payload, and drops it on success or after any edit. The server looks up `id` before validation, locking or overlap checks: same child → 200 with the stored entry; another child → 409 `conflict`.

**Identity, ownership and isolation**

- AR11 (AD-5): A User owns Children. Every child-scoped route is nested under `/api/children/{child_id}/…` (AI included) and resolves the child through `core/auth.py::require_owned_child`, which returns 404 when not owned. Repository functions always take and filter by `child_id`. The Demo Account is an ordinary user with `is_demo = true`; no admin role, no cross-account endpoint. The frontend's active child is the earliest-created child from `GET /api/children`, exposed only via `useActiveChild()`; an account with no child is sent to `(app)/barn/ny`.
- AR12 (AD-6): Email + password (bcrypt) produce an HS256 JWT in an httpOnly cookie `bl_session`, SameSite=Lax, Secure outside `APP_ENV=local`, lifetime `ACCESS_TOKEN_EXPIRE_MINUTES` (default 43 200). Endpoints `/api/auth/{login, logout, demo, me}`; `demo` issues a session for the demo user only; `me` returns `is_demo`. No registration endpoint; Real Accounts are created with `cli create-user`. The backend refuses to start when `APP_ENV != local` and `JWT_SECRET` is empty or default.
- AR13 (AD-20): In-memory rate limits keyed on identity (one backend instance): AI drafts per user (all demo visitors share the demo user's bucket), login per normalized email plus a global cap, `/api/auth/demo` under a global cap; `/api/auth/register` per client IP plus a global cap (Story 1.6). No other IP-based limiting. Exceeding returns `rate_limited`. The OpenRouter key has a credit cap (15 USD, set by the user 2026-12-13; planned 5 USD).
- AR14 (AD-21): No child photo field, table or endpoint. The avatar is the child's initial on Quiet Lilac.

**Time and domain rules**

- AR15 (AD-7): Timestamps are `timestamptz` UTC, serialized ISO-8601 with `Z`. The backend never derives a local day (exceptions: `birth_date` as plain `date`, and the demo seed). `frontend/src/lib/time.ts` is the only place computing `sevenDayWindow(localDate)`, `dayKey(started_at)`, `resolveDraftTime(hhmm, now)`, `axisOffset(dayKey, t)` (06→06 axis, entries before 06:00 clamp to the left edge of their own day) and `nb-NO` date/duration formatting. Sleeps and meals are grouped by `started_at`; a sleep is never split at midnight.
- AR16 (AD-8): Sleep interval is half-open `[started_at, ended_at)`; an open sleep counts as `[started_at, +∞)`; at most one open sleep per child; `ended_at > started_at`. `sleep/domain.py::overlaps()` is the only overlap test; every write path checks the final interval once after `SELECT … FOR UPDATE` on the child row. Migration adds `EXCLUDE USING gist (child_id WITH =, tstzrange(started_at, coalesce(ended_at, 'infinity'), '[)') WITH &&)` (btree_gist). Errors: 409 `sleep_overlap` with optional `details.conflict {id, started_at, ended_at}`; 422 `sleep_end_before_start`. Quality NOT NULL default `not_rated`. Duration is derived on read, floored to whole minutes, never stored.
- AR17 (AD-9): `POST …/sleeps` accepts `started_at`, optional `ended_at` (after-the-fact sleep) and optional `quality`. `PATCH …/sleeps/{id}` accepts only `ended_at` (when null) and `quality` with `exclude_unset`; explicit `null` → 422; patching `ended_at` on a completed sleep → 200 if equal, else 409 `sleep_already_completed`. Meals are `POST` and `DELETE` only. Deleting a missing entry under an owned child → 204. Any `started_at`/`ended_at` more than 5 minutes ahead of the server clock → 422 `in_future`.
- AR18 (AD-10): One `meal_entries` table (`meal_type`, `started_at NOT NULL`, nullable type-specific columns, one CHECK per type) and `meal_items` (solids only) referencing `foods`. The create body is a discriminated union on `meal_type`: `BreastfeedingCreate {started_at, ended_at | duration_minutes, side?}` (server normalizes to `ended_at`), `BottleCreate {started_at, amount_ml, bottle_subtype}`, `SolidsCreate {started_at, items[1..]{name, amount?, unit?}}` with `unit ∈ {ml, g, dl, ss, ts, stk}`, items sent by name. `MealDraft` uses the same names, all optional, with `time` instead of `started_at`. The frontend has one meal form component and one `toCreatePayload()` in `modules/meals` serving both the manual and the draft path; breastfeeding with no time pre-fills `now − duration`. 422 field paths are flattened without the union tag (`items[0].amount`), matching the draft's `missing[]`.
- AR19 (AD-11): `core/text.py::normalize_name()` (NFC, trim, casefold, collapse whitespace) is the only normalizer, used by `meals` and `guard`. `foods` are unique on `(user_id, normalized_name)`; display name is the first spelling; upsert in the meal-create transaction with `ON CONFLICT … DO UPDATE SET name = foods.name RETURNING id`. Per-child stats are derived at read time: `first_logged_at = min(started_at)`, `times_logged = count(meal_items)`, `first_for_child` = item with minimum `(started_at, meal_entry.id, meal_item.id)`. The "Ny" badge means `first_logged_at` falls in the current 7-day window. Foods with 0 items for the child are hidden but kept.
- AR20 (AD-25): `GET /api/children/{child_id}/overview?from=&to=` (`from` inclusive, `to` exclusive, local midnights from `sevenDayWindow()`) returns `{open_sleep, last_sleep_ended_at, last_meal_started_at, sleeps[], meals[]}`. `sleeps[]` holds completed sleeps only; `open_sleep` and the `last_*` fields are returned regardless of the window; each meal item carries `first_for_child`. Oversikt, Søvn, Mat and the day view share one query keyed on the local date, refetched on focus and at midnight. The client sums the server's `duration_minutes`; the live timer floors to whole minutes.

**AI Draft**

- AR21 (AD-12): `POST /api/children/{child_id}/ai/meal-draft`. The router resolves the child and passes only name and nickname as plain strings into the stateless `ai_draft` service, which imports no repository and no DB session. Persistence happens only through `POST …/meals` after the explicit confirm tap; the frontend never auto-submits. The draft is a `useMutation` whose response seeds local form state once and is never cached as a query. Sentence → draft → confirm are steps inside one page (`mat/ny`).
- AR22 (AD-13): Providers fill `MealDraft` (no free-text field; `time` is local `"HH:MM"` or null). `ai_draft/guard.py` runs on every provider output, mock included, using the shared bokmål lexicon `ai_draft/lexicon.py` (number words, `halv`, `kvart`, `klokka N`, `halv N`, `kvart over/på N`, enum words). It keeps a number only if present in the normalized sentence; a food only if it matches a normalized token span (optionally minus `-en/-et/-a/-ene`); an enum only if its word appears; `time` only if it matches a clock reading (12-hour readings resolve to the most recent past occurrence by client local time); turns `litt`/`noe` into null and lists every blank path in `missing[]`; treats a stated end time as missing. A meal type found in the sentence overrides the hint. Status: `ok` (≥ 1 field beyond `meal_type`/`time`), `empty`, `declined` (question/advice input by fixed lexicon with nothing extracted; the frontend shows one fixed descriptive bokmål text), `fallback` (provider failure); question plus data → `ok` with `question_ignored: true`.
- AR23 (AD-14): `DraftProvider` protocol with `OpenRouterProvider` (pydantic-ai, `OPENROUTER_MODEL`, provider routing `zdr: true`, `data_collection: "deny"`, `allow_fallbacks: false`; used when `OPENROUTER_API_KEY` is set) and deterministic `MockProvider` (lexicon + fixed food list). Timeout `AI_TIMEOUT_SECONDS` (default 10) or any provider error → HTTP 200 `status: fallback` with an empty draft. `/api/health` reports `ai_mode` (`mock | openrouter`) and the model. Model `mistralai/mistral-small-2603` [ASSUMPTION, confirm with `cli ai-eval`].
- AR24 (AD-15): The provider receives only the sentence with the child's name and nickname replaced by "barnet" (case-insensitive, word boundaries, incl. genitive `-s`), an optional `meal_type` hint and the client's local time. Never a `child_id`, birth date or comment. Sentences and drafts are never logged.

**Seed, configuration, environments and operations**

- AR25 (AD-17 + Conventions): `seed/demo.py` generates in `DEMO_TZ=Europe/Oslo` with a fixed RNG seed; every generated time ≤ now − 1 min; it writes through `overlaps()` and `normalize_name()` in one transaction. Contents: one fictional child with ~28 days of entries; the last 7 days include at least one first-time food and one day with no entries; no open sleep at reset. `cli reset-demo` deletes the demo user's children and foods in one transaction (`ON DELETE CASCADE`) and regenerates; Real Accounts are never touched. Tests run the generator at 00:05, 06:00, 23:55 and both DST change days, and assert non-demo rows are untouched.
- AR26 (AD-18): All configuration from the environment via pydantic-settings. `.env.example` lists every variable and marks `OPENROUTER_API_KEY` optional. Missing optional key → mock mode; missing required secret blocks startup outside local. The backend logs each integration's mode at startup.
- AR27 (AD-19): `docker compose up` works with no `.env` (compose carries local defaults). `db` (`pg_isready`) and `backend` (`/api/health`) have healthchecks; later services use `depends_on: condition: service_healthy`. Only the frontend port is published. Backend entrypoint `python -m app.cli start` runs `alembic upgrade head`, then `reset-demo`, then uvicorn. Postgres 18 volume at `/var/lib/postgresql`.
- AR28 (AD-27): `docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend` publishes db `5432` and backend `8000`, bind-mounts `backend/app` and `backend/alembic`, runs `cli dev` (migrate + `reset-demo` once, then uvicorn `--reload`). `db/init` creates `barneloggen_test`; `TEST_DATABASE_URL` points at it. `next dev` runs on the host with `API_INTERNAL_URL=http://localhost:8000`. pytest runs on the host against the dev db; Playwright runs against the default compose stack on `:3000`.
- AR29 (AD-28): One Railway project: Postgres template plus `backend` (root `/backend`, no public domain, `PORT=8000`, uvicorn `--host ::`, healthcheck `/api/health`) and `frontend` (root `/frontend`, public domain, build arg `API_INTERNAL_URL=http://backend.railway.internal:8000`), each auto-deploying from `main` with its own watch path. Variables `APP_ENV=production`, required `JWT_SECRET`, `DATABASE_URL=${{Postgres.DATABASE_URL}}` (config rewrites the scheme to `postgresql+asyncpg`). The Real Account is created once via `railway ssh` + `python -m app.cli create-user`; local compose holds demo data only. `cli backup` (pg_dump against `DATABASE_PUBLIC_URL`, run from the laptop) is the guaranteed backup.
- AR30 (Conventions): CLI commands live in `app/cli.py` (click): `start`, `dev`, `reset-demo`, `create-user`, `ai-eval`, `backup`.
- AR31 (Conventions): Tables snake_case plural (`users`, `children`, `sleep_entries`, `meal_entries`, `meal_items`, `foods`); every entry table has `id`, `child_id`, `started_at`, `created_at`. IDs are UUIDv4, server-generated unless client-supplied (AD-26). Enum strings: `breastfeeding, bottle, solids` · `calm, restless, not_rated` · `left, right, both` · `expressed_breast_milk, formula` · units `ml, g, dl, ss, ts, stk`. Alembic only; every schema change ships its migration in the same change.
- AR32 (Conventions): Frontend routes: `/` → `/oversikt` (or `/logg-inn` on 401); `(auth)/logg-inn`, `(app)/oversikt`, `(app)/oversikt/[dato]`, `(app)/sovn`, `(app)/sovn/ny`, `(app)/mat` (incl. Matkatalog), `(app)/mat/ny?type=`, `(app)/profil`, `(app)/barn/ny`. API routes: `/api/auth/{login,logout,demo,me}`, `/api/children[/{child_id}]`, `/api/children/{child_id}/{sleeps,meals,foods,overview}`, `/api/children/{child_id}/ai/meal-draft`, `/api/health`, `/api/docs`.
- AR33 (Conventions): Logging records only route, status, error code and duration; never sentences, child names or entry values.
- AR34 (Conventions): Builds use `uv sync --locked`, `npm ci`, multi-stage Dockerfiles (`python:3.14-slim`; `node:26-alpine` → standalone). `package.json` has `"overrides": {"openapi-typescript": {"typescript": "$typescript"}}`.

**Testing (AD-22)**

- AR35: Pure functions (`overlaps`, `guard`, `lexicon`, `normalize_name`, seed generator) are unit-tested without a DB. Fixtures `backend/tests/fixtures/{sleep_overlap_cases, ai_sentences, ai_ambiguous, ai_guardrail}.json` hold cross-midnight, touching-endpoint, retry-of-committed-sleep and design draft sentences, and run in default pytest through guard + MockProvider; `cli ai-eval` reruns them against the real model (opt-in, SM-2). API tests run against `TEST_DATABASE_URL` with per-test transaction rollback; the concurrency test uses two connections and truncates. Vitest covers `lib/time.ts` incl. cross-midnight and DST. Playwright runs UJ-1…UJ-3 in Mock Mode at 360 px and asserts no horizontal scroll. A DESIGN.md token-drift test runs on the host.

### UX Design Requirements

From root `DESIGN.md`, `PRODUCT.md`, the surface brief and screens 01–25 (`dagsrytme/NN-*.svg`, generated by `_generator.py`). Copy in quotes is the designed bokmål text.

**Foundation**

- UX-DR1 (Tokens, AD-23): Declare every token in the `DESIGN.md` frontmatter (colors, typography scale, `rounded`, `spacing`, component sizes) once in `globals.css` `@theme`, and map the shadcn CSS variables onto them. `--shadow-*` set to none, no `.dark` block, `tabular-nums` on `body`, Lexend from `@fontsource-variable/lexend` (weights 400–700). A drift test fails when `globals.css` and the `DESIGN.md` frontmatter disagree.
- UX-DR2 (Design rules, enforceable in review): Roles Only (role fills/inks mean Søvn, Amming, Flaske, Fast føde and nothing else; navigation selection, avatar, badges and info surfaces use Quiet Lilac + navy); One Navy (exactly one navy filled action per screen); Control Edge (every control boundary uses `control-edge` #7d7699, ≥ 3:1; `line` is decorative only); Dashed Means Provisional (dashed only for the live sleep, an unsaved AI draft, a missing draft value, an empty slot); Flat Board (no shadows, tonal depth only); Tabular Time; Sentence Case bokmål with no uppercase or eyebrows; light mode only.
- UX-DR3 (Pictograms, AD-23): `components/pictograms.tsx` ports the generator's line icons (24 px grid, 2 px stroke, round caps/joins, never filled): moon (søvn), sun, breast, bottle, spoon (fast føde), pen, mic, plus, check, x, trash, clock, retry, alert, info, back chevron, chevron, and the four tab icons. Role glyphs render in role ink.
- UX-DR4 (Layout shell): Single mobile column designed at 390×844 and verified at 360×844 with no horizontal page scroll. Gutter 16 px, inset 24 px. Screen header: 24/600 title on an 88 px baseline with a subline; an optional 44 px white back circle shifts the title to 68 px; optional avatar at the right. Wider viewports (tablet/PC) use the wide column from UX-GAP3 (no separate wide layout is designed).
- UX-DR5 (Tab bar): White, 70 px, hairline top edge, fixed bottom, four equal items Oversikt / Søvn / Mat / Profil with a 24 px pictogram over a 12 px label. Inactive Dusk Violet; active navy 600 label on a 60×32 Quiet Lilac pill. Hidden on `logg-inn` and `barn/ny`.

**Components**

- UX-DR6 (Buttons): Primary: navy, full-width (16 px gutters), 56 px pill, white 17/600 label, optional leading 24 px white pictogram; disabled = 45% opacity plus a helper line below explaining why. Secondary: white, 1.5 px Control Edge, ink 15/600, 52 px (48 px for "Skriv en setning" in the add row and "Skriv en setning i stedet"; 44 px in compact empty states), optional 22 px pictogram. Danger: Warning Red, white label, 44 px, only inside inline delete confirmation. Text link: navy 15/600 underlined, only "Logg ut". Back: 44 px white circle with 24 px chevron.
- UX-DR7 (Delete control + inline confirm): A visible 44 px round target with a 22 px trash (1.8 px stroke), 6 px from the row's right edge. On a role-coloured row: white at 55% with trash in role ink; on a white card: Quiet Lilac with trash in Dusk Violet. Tapping turns the row into a white inline confirmation with Error Rose Edge: "Slette {rolle} kl. {tt:mm}?" / "Kan ikke angres." with secondary "Avbryt" and danger "Slett".
- UX-DR8 (Choice chips): 44 px pills sharing one row and filling its width with 8 px gaps. Unselected: white, 1.5 px Control Edge, ink 13.5/500. Selected: role fill of the form's role, 2 px role-ink edge, leading check mark, 600 text in role ink. Used for sleep quality ("Rolig", "Urolig", "Ikke vurdert"), breastfeeding side ("Venstre", "Høyre", "Begge") and bottle content ("Morsmelk", "Morsmelkerstatning").
- UX-DR9 (Fields): Label above (13/500), 52 px white field, 14 px radius, 1.5 px Control Edge, 16 px inset, body 16/400 value. Focus: 2 px navy outline and navy caret. Error: 2 px Warning Red outline with help text below in Error Wine 12/500. Missing (AI draft): 2 px dashed role-ink outline with a role-ink note saying the value was not in the sentence; never auto-filled.
- UX-DR10 (Banners): 18 px radius, 1.5 px edge, 24 px alert/info pictogram, 15/600 title, 13 px lines. Error: Error Blush / Error Rose Edge / Error Wine. Info: Quiet Lilac / Control Edge / navy. Copy always says what is kept and what to do next. On a draft save failure, a compact one-line error banner sits at the top above "Du skrev".
- UX-DR11 (Day tile, signature): 94×104 px, 16 px radius, role fill; 26 px role pictogram, start time 16/700, role name 12/500, one detail 11/400, all in role ink. The live sleep tile adds a 2 px dashed role-ink edge. Tiles sit in a full-bleed white day band at a 104 px stride, newest on the right, earlier tiles clipped off the left edge; the band scrolls horizontally inside itself ("← sveip for tidligere") without scrolling the page.
- UX-DR12 (Add tiles): Three equal tiles (Amming, Flaske, Fast føde) in one row with 8 px gaps: 76 px tall, 18 px radius, solid role fill, pictogram top-left, "+" top-right, role name 14/600 at the bottom, each opening `mat/ny?type=…`. Below them a full-width 48 px secondary "Skriv en setning" (pen).
- UX-DR13 (Type picker): Three role tiles (104 px on the sentence screen, 84 px above manual forms), 18 px radius; the selected tile has a 2.5 px role-ink edge and a filled role-ink check disc top-right. Prompt label "Hva slags måltid?".
- UX-DR14 (Entry row, day view): Full-width 56 px row in role fill, 16 px radius: pictogram, time 14/700, role + value 14/600, detail line 12/400, trailing delete control (UX-DR7). Rows step at 62 px.
- UX-DR15 (Week row + legend): White 56 px row, 16 px radius, stepping 60 px. Top line: day label 13/600, totals in Caption on the right, chevron (whole row opens that day). Two lanes on the same 06→06 axis via `axisOffset()`: meal lane centred 33 px from the top with shape marks (amming 10 px circle, flaske 7×14 tall pill, fast føde 10 px square, each with a 1.2–1.5 px role-ink edge), pushed right so centres stay ≥ 13 px apart; sleep lane 42 px from the top on an 8 px Quiet Lilac track with 10 px periwinkle bands (1.2 px sleep-ink edge, ≥ 20 px wide). Meals and sleep never overlap. The legend sits on its own line under the "Siste 7 dager" heading.
- UX-DR16 (Avatar and profile card): Avatar = the child's initial in navy on Quiet Lilac (44 px in headers, 64 px/18 px radius in the profile card). Profile card: white 22 px card with avatar, name 20/600, age line ("9 måneder") 14/400 Dusk Violet, and a Quiet Lilac "Demo" badge when `is_demo`.
- UX-DR17 (Live sleep card): Dashed 2 px sleep-ink edge on sleep fill, 22 px radius: moon + "Sover nå", running duration in Display 44/600 ("1 t 25 min", the only Display use), "Startet kl. {tt:mm}". The timer floors to whole minutes.

**Screens** (each must render without horizontal scroll at 360 px)

- UX-DR18 (Logg inn, screens 01 and 18): Four role squares, wordmark "Barneloggen" (34/600), tagline "Søvn og måltider, logget på sekunder.", fields "E-post" / "Passord", primary "Logg inn", divider "eller", secondary "Prøv demo" (sun, 56 px), note "Fiktive data. Ingen konto eller nøkkel trengs.". Error state: banner "Feil e-post eller passord" / "Prøv igjen, eller bruk demo-kontoen." above the fields and the password field in error.
- UX-DR19 (Legg til barnet, screens 22–25, `barn/ny`): No tab bar. Title "Hvem skal du logge for?" / "Navn og fødselsdato er nok for å starte.". A live preview card (dashed "?" avatar, "Barnet", "Alder vises her" until filled; then initial, name and age). Fields: "Navn" (placeholder "For eksempel Emma", note "Vises bare i appen. KI-en får aldri navnet."), "Fødselsdato" ("dd.mm.åååå"), "Kallenavn (valgfritt)", "Kommentar (valgfritt)". Primary "Lagre og start" is always enabled; validation runs on tap ("Skriv inn navnet til barnet.", "Datoen kan ikke være frem i tid."). Save failure: banner "Fikk ikke lagret – sjekk nettet" and primary "Prøv igjen". Footer "Feil konto?" + "Logg ut".
- UX-DR20 (Oversikt, screens 02 and 03): Header = status line as title ("Emma sover nå" / subline "{ukedag dato} · siden 13:05"; when awake the child's name and date) with avatar. Then the day band "I dag" (UX-DR11), the contextual primary ("Emma våknet" with sun when a sleep is open, "Start søvn" with moon otherwise), "Legg til" (UX-DR12), "Siste 7 dager" with legend and week rows (UX-DR15). Empty state: two dashed empty tile slots with "Første hendelse havner her, i rekkefølge." and a week card "Uka fylles opp etter hvert som du logger." / "Hver dag får sin egen rad på en klokkeakse.".
- UX-DR21 (Dag, screens 04 and 20, `oversikt/[dato]`): Back header with "{Ukedag} {d}. {måned}" and subline "Søvn {varighet} · {n} måltider"; entry rows (UX-DR14) in time order with delete (UX-DR7). Empty state: card with three dashed slots, "Ingen hendelser denne dagen." / "Du kan legge inn søvn og måltider i ettertid." and compact secondary buttons "Søvn" and "Måltid".
- UX-DR22 (Søvn while sleeping, screen 05): Header "Søvn" + date; live sleep card (UX-DR17); field "Våknet kl." pre-set to now with note "Satt til nå. Trykk for å endre."; "Hvordan var søvnen?" chips; primary "Lagre oppvåkning" (sun); "Tidligere i dag" cards (sleep icon square, range "09:30 – 10:15", duration, delete, quality chips editable in place).
- UX-DR23 (Søvn while awake, screen 19): Subline "Emma har vært våken i {varighet}"; primary "Start søvn" (moon); secondary "Legg inn søvn i ettertid" (clock) → `sovn/ny`; "I dag" with total "{varighet} søvn" and one card per completed sleep (range, duration, delete, editable quality chips); footnotes "Søvnkvalitet kan endres når som helst." / "Tidspunkter rettes ved å slette og legge inn på nytt.".
- UX-DR24 (Legg inn søvn + overlap, screen 06, `sovn/ny`): Back header "Legg inn søvn"; fields "Sovnet" / "Våknet" side by side; quality chips; primary "Lagre søvn". On overlap: error banner "Overlapper med en annen søvn" / "Emma sov 09:30–10:15. Endre tidene, eller slett den andre søvnen først." (from `details.conflict`; generic wording when absent, "pågår" wording for an open conflict), the offending field in error with "Må være 09:30 eller tidligere", primary disabled with helper "Lagres når tidene ikke overlapper." until the times change.
- UX-DR25 (Nytt måltid, sentence step, screen 07, `mat/ny`): Back header "Nytt måltid" + date and time; type picker (UX-DR13, 104 px); label "Beskriv det med en setning"; a 132 px sentence input with 2 px navy focus outline; mic hint "Du kan også diktere med tastaturet."; primary "Lag utkast" (pen); note "Ingenting lagres før du har sjekket utkastet."; secondary "Fyll ut selv i stedet".
- UX-DR26 (Manual meal forms, screens 11–13): Type picker (84 px) then the role's fields: Amming "Startet kl." + "Varighet" side by side and "Side" chips; Flaske "Tid" + "Mengde" and "Innhold" chips; Fast føde "Tid" (130 px) and "Matvarer" rows (52 px: name or placeholder "Hva spiste {navn}?", a 64×36 amount chip "mengde", an x to remove) plus "Legg til matvare". Primary "Lagre måltid" (check), secondary "Skriv en setning i stedet" (pen, 48 px).
- UX-DR27 (KI-utkast, screens 08, 14, 15, 17): Back header "Sjekk utkastet" / "{rolle} · ikke lagret ennå"; Quiet Lilac quote block "Du skrev" + the sentence; a draft card in role fill with a 2 px dashed role-ink edge, role icon + "Utkast", and the role's fields (labels in role ink); missing values shown per UX-DR9 with notes ("Starttid står ikke i setningen. Fyll inn.", "Mengden for {matvare} står ikke i setningen. Fyll inn, eller la den stå tom."); primary "Lagre måltid" (check) beside a 120 px secondary "Forkast". Save failure: compact banner "Fikk ikke lagret" / "Utkastet er tatt vare på. Sjekk nettet." and the primary becomes "Prøv igjen" (retry).
- UX-DR28 (Utkast feilet / declined, screen 16): On `fallback` (and `empty`): info banner "Fikk ikke laget utkast nå" / "Fyll ut feltene selv. Setningen din står under, så ingenting er tapt.", the "Du skrev" block, the role's empty manual fields, primary "Lagre måltid". On `declined`: one fixed descriptive bokmål text (not designed; uses the info banner) and no fields are filled.
- UX-DR29 (Mat, screens 10 and 21): Header "Mat" + date; primary "Nytt måltid" (plus); a "Siste måltid kl. {tt:mm}" card ("{rolle} · {varighet} siden"); "Matkatalog" (17/600) with "{n} matvarer · nyeste først" and 56 px rows: name 15/600, "Første gang {d. mnd}", "{n} gang/ganger", and an apricot "Ny" badge per AD-11. Empty: dashed card "Matkatalogen er tom." / "Hver ny matvare du logger under fast føde havner her, med datoen den ble smakt første gang.".
- UX-DR30 (Profil, screen 09): Header "Profil"; profile card (UX-DR16); fields Navn, Fødselsdato, "Kallenavn (valgfritt)", "Kommentar (valgfritt)"; primary "Lagre endringer" (check); for the demo user the note "Du er logget inn i demo-kontoen." / "Alle data her er fiktive."; "Logg ut" text link.

**UX gaps (not designed; implement the stated default and keep it visible in review)**

- UX-GAP1: Hover, focus and pressed states are not designed. Default: a visible 2 px navy focus ring (offset 2 px) on every interactive element for keyboard users (WCAG), pressed = slight tone change, no shadows.
- UX-GAP2: Motion for the signature moment (a new tile landing in the day band) is not specified. Default: none or a short fade/slide that respects `prefers-reduced-motion`.
- UX-GAP3: Layout above 390 px is not designed. Decided 2026-12-13: a wide column. From a 640 px viewport, the column is centred at up to 640 px on the lilac ground. Forms, chips, buttons and the add row keep mobile proportions in a centred block of up to 480 px. Day tiles keep 94×104. The day band and the week rows use the full 640 px, so the band shows more tiles and the 06→06 axis gets more room. The tab bar spans the viewport with its four items centred within 640 px. A separate tablet/PC design is Tier 2.
- UX-GAP4: The text arrow in "← sveip for tidligere" is to be replaced by a drawn icon (open item); use the back chevron pictogram.

### FR Coverage Map

FR-1: Epic 1 - Sign-in and one-tap Demo login, server-side isolation
FR-2: Epic 1 - Create, view and edit the Child profile
FR-3: Epic 2 - Start a sleep
FR-4: Epic 2 - Complete an open sleep, computed duration, open vs completed
FR-5: Epic 2 - Reject overlapping sleep incl. cross-midnight (100%)
FR-6: Epic 2 - Set and change Sleep Quality
FR-7: Epic 2 - Delete a sleep (Søvn tab, Story 2.4; also from the day view, Story 5.3)
FR-8: Epic 3 - Select a Meal Type
FR-9: Epic 3 - Log breastfeeding
FR-10: Epic 3 - Log bottle
FR-11: Epic 3 - Log solids and build the Food Catalog
FR-12: Epic 3 - Delete a meal (API in Story 3.1; the designed delete surface is the day view, Story 5.3)
FR-13: Epic 4 - Structured AI Draft from a sentence, all three Meal Types
FR-14: Epic 4 - Explicit confirmation before saving
FR-15: Epic 4 - Never invent data (deterministic guard)
FR-16: Epic 4 - Mock Mode and failure fallback (`.env.example` itself starts in Epic 1)
FR-17: Epic 5 - 7-Day Overview grouped per local day
FR-18: Epic 5 - Delete from the overview / day view
FR-19: Epic 7 - Log a diaper change (Bleie tab)
FR-20: Epic 7 - Diapers in the overview and day view, delete

NFR coverage: NFR1, NFR2, NFR5, NFR12 apply to every UI story. NFR3/NFR6 land in Epic 2 (overlap) and Epic 4 (guard, ai-eval). NFR4/NFR13 are proven in Epic 1 (compose up + demo) and closed in Epic 6. NFR7, NFR10, NFR14 land in Epic 4. NFR8, NFR9 land in Epic 1 and Epic 6.

## Epic List

### Epic 1: Sign in, demo and the child's profile
A grader runs `docker compose up` with no `.env`, taps "Prøv demo" and lands in an authenticated Barneloggen with the Dagsrytme look, the tab bar and the demo child. The author signs in to a Real Account (created by CLI), creates the first child on `barn/ny`, and can view and edit the profile and log out. This epic also lays the walking skeleton every later epic builds on: the three-service compose stack, the slice layout, the generated API contract, the error envelope, the design tokens and the shared components.
**FRs covered:** FR-1, FR-2

### Epic 2: Sleep logging
The parent starts a sleep when the child falls asleep, sees it running, completes it later (also across midnight), logs a sleep after the fact, rates it calm / restless / not rated (changeable any time), and deletes a mistake. Overlaps are rejected in 100% of cases with a clear message. Delivered on the Søvn tab and `sovn/ny`, reading from the shared overview endpoint that this epic introduces (sleep part).
**FRs covered:** FR-3, FR-4, FR-5, FR-6, FR-7

### Epic 3: Meal logging and the Food Catalog
The parent logs breastfeeding, bottle or solids with the manual form, picks the type by tile, deletes a mistake, and sees on the Mat tab the last meal and a Food Catalog that grows by itself (first time, times logged, "Ny" badge). Extends the overview endpoint with meals.
**FRs covered:** FR-8, FR-9, FR-10, FR-11, FR-12

### Epic 4: AI-assisted meal entry
The parent describes a meal in one typed or dictated sentence, gets an editable AI Draft beside the sentence, fixes anything missing, and confirms; nothing is saved before that tap, nothing is invented, and questions never get advice. It works with no key (Mock Mode) and falls back to empty fields when the provider fails.
**FRs covered:** FR-13, FR-14, FR-15, FR-16

### Epic 5: The Dagsrytme overview and day view
The parent opens the app to the Oversikt board: a status line, today's tiles in time order, the one contextual primary action (start sleep / child woke), the add tiles, and the last 7 days as week rows on a 06→06 axis. Tapping a day opens its entries, where a mis-logged entry can be deleted. Empty and error states included.
**FRs covered:** FR-17, FR-18

### Epic 6: Daily use on Railway and grading handoff
The author uses Barneloggen every day on their phone with real data on Railway, with a working backup, while the grader gets a README that runs the full core flow locally with zero keys. The three user journeys pass end to end at 360 px, and the real model is checked with `cli ai-eval`.
**FRs covered:** none new (verifies FR-1…FR-18 end to end; NFR4, NFR8, NFR13; AR29)

### Epic 7: Diaper logging (course correction 2026-12-13)
The PRD cut diaper logging to Tier 2 (§8.2) as a low-regret cut. With Epics 1–6 done and accepted two days before the deadline, the author moved it back in: the brainstorm had it in Tier 1, and daily use showed it was missed. The parent logs a diaper change on its own Bleie tab (time, wet / dirty / both, optional colour and consistency, comment), and diapers appear in the band, the week rows and the day view like any other role, with delete. Built on the branch `feature/bleier` and merged to `main` only when every test is green, with a production backup before the migration rolls out.
**FRs covered:** FR-19, FR-20 (and extends FR-17, FR-18)

File churn, considered and kept: the overview service (Stories 2.2, 3.1), the demo seed (1.4, 2.6, 3.4) and `mat/ny` (3.2, 4.4, 4.5) are extended across epics on purpose, so each epic ships a working slice and the deadline-critical flows land first.

Dependencies: each epic needs only earlier epics. Epic 2 and Epic 3 are independent of each other but both extend the overview read endpoint, so build them in order. Epic 4 needs Epic 3's meal create contract (AD-10). Epic 5 needs Epics 2 and 3 for content and degrades to its empty states without them. Epic 6 can start as soon as Epic 1 has Dockerfiles. Epic 7 needs Epics 1–6 (it extends the overview, the seed, the tab bar and the journeys).

## Epic 1: Sign in, demo and the child's profile

A grader runs `docker compose up` with no `.env`, taps "Prøv demo" and lands in an authenticated Barneloggen with the Dagsrytme look, the tab bar and the demo child. The author signs in to a Real Account, creates the first child and can view and edit the profile. The epic also lays the walking skeleton every later epic builds on.

### Story 1.1: Run the app with one command

As a grader,
I want to start Barneloggen with `docker compose up` on a fresh clone with no `.env` and no keys,
So that I can run and grade it without any setup or paid account.

**Covers:** AR1–AR4, AR6–AR9, AR26–AR28, AR30, AR33, AR34; NFR4, NFR9; FR-16 (`.env.example`).

**Acceptance Criteria:**

**Given** a fresh clone with no `.env` file
**When** I run `docker compose up`
**Then** exactly three services start, `db` (Postgres 18) then `backend` then `frontend`, each waiting on the previous one's healthcheck (`pg_isready`, `/api/health`) with `depends_on: condition: service_healthy`
**And** only the frontend port (3000) is published, and `http://localhost:3000` serves a Next.js page

**Given** the stack is running
**When** I request `http://localhost:3000/api/health`
**Then** the Next.js rewrite forwards it to the backend and it returns 200 with `ai_mode: "mock"` and the model value (null in mock mode)
**And** `/api/docs` and `/api/openapi.json` are reachable through the same origin, with no CORS middleware and no `NEXT_PUBLIC_*` variable anywhere (AD-2)

**Given** the backend
**When** any request fails (unknown route, invalid body)
**Then** the response body is `{"error": {"code", "message", "fields"?, "details"?}}` with a code from the closed AD-16 registry (`not_found`, `validation_error` with field paths, …)
**And** request logging records only route, status, error code and duration, never bodies

**Given** the frontend
**When** code needs API data
**Then** it calls `lib/api/client.ts` `apiFetch`, the only caller of `fetch`, which throws `ApiError(code, details)` from the envelope, turns a network failure into `network_error`, and redirects to `/logg-inn` on 401
**And** `lib/errors.ts` maps every AD-16 code (including `internal_error` and the client-only `network_error`) to bokmål, including wording for a missing `details` and for an open conflict ("pågår")
**And** `npm run gen:api` regenerates `src/lib/api/schema.d.ts` from `/api/openapi.json`, and the generated file is committed (AD-4)

**Given** the repo root
**When** I open `.env.example`
**Then** it lists every variable the app reads (incl. `APP_ENV`, `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `AI_TIMEOUT_SECONDS`, `DEMO_TZ`, `API_INTERNAL_URL`) and marks `OPENROUTER_API_KEY` optional with "absent means Mock Mode"
**And** all backend config is read through pydantic-settings, and the backend logs each integration's mode at startup

**Given** a developer
**When** they run `docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend`
**Then** db `5432` and backend `8000` are published, `backend/app` and `backend/alembic` are bind-mounted and `python -m app.cli dev` runs migrations then uvicorn `--reload`
**And** `db/init` has created `barneloggen_test`, and `uv run pytest` on the host runs a smoke test against `TEST_DATABASE_URL` with per-test transaction rollback
**And** `next dev` on the host works with `API_INTERNAL_URL=http://localhost:8000`

**Given** the Dockerfiles
**When** images build
**Then** they are multi-stage (`python:3.14-slim` with `uv sync --locked`; `node:26-alpine` with `npm ci` → Next `output: "standalone"`), versions follow the spine's Stack table, `package.json` carries the `openapi-typescript` TypeScript override, and the backend entrypoint is `python -m app.cli start` (`alembic upgrade head`, then `reset-demo`, which does nothing until a demo user exists, then uvicorn)
**And** the backend follows the slice layout `app/{main.py, cli.py, core/, modules/, seed/}` and the frontend `src/{app, modules, lib, components}`; only files this story needs are created

### Story 1.2: Dagsrytme look and shared controls

As a parent,
I want every screen to use the same calm Dagsrytme look and the same large, clear controls,
So that I can use the app one-handed and tired without relearning anything.

**Covers:** UX-DR1–UX-DR10, UX-DR16 (avatar only), UX-GAP1, UX-GAP3, UX-GAP4; AD-23 (shadcn restyled to DESIGN.md); NFR2, NFR11, NFR12.

**Acceptance Criteria:**

**Given** root `DESIGN.md`
**When** the frontend builds
**Then** every frontmatter token (colors, typography scale, `rounded`, `spacing`, component sizes) is declared once in `globals.css` `@theme`, the shadcn CSS variables map onto them, `--shadow-*` is none, there is no `.dark` block, `body` has `tabular-nums`, and Lexend is loaded from `@fontsource-variable/lexend`
**And** a Vitest token-drift test parses the `DESIGN.md` frontmatter and fails if any token in `globals.css` is missing or different

**Given** `components/pictograms.tsx`
**When** a screen needs an icon
**Then** it uses a ported line pictogram (24 px grid, 2 px stroke, round caps and joins, never filled) for moon, sun, breast, bottle, spoon, pen, mic, plus, check, x, trash, clock, retry, alert, info, back chevron, chevron and the four tab icons; `lucide-react` appears only inside shadcn internals

**Given** the shared components in `components/ui/`
**When** they render
**Then** PrimaryButton (navy, full width, 56 px pill, 17/600, optional pictogram, disabled at 45% with a helper line), SecondaryButton (white, 1.5 px Control Edge, 52/48/44 px), DangerButton (44 px), TextLink, BackButton (44 px circle), DeleteControl (44 px, on-role and on-surface variants), ChoiceChips (44 px, role-aware selected state with check), Field (default, 2 px navy focus, 2 px red error with Error Wine help, dashed role-ink "missing"), Banner (error, info, compact one-line), ScreenHeader (title, subline, optional back and right slot) and Avatar (initial in navy on Quiet Lilac) match the sizes, radii and colours in `DESIGN.md`
**And** every interactive element is at least 44×44 px and shows a visible 2 px navy focus ring (offset 2 px) on keyboard focus, with no shadow (UX-GAP1)

**Given** the route groups
**When** a page renders in `(app)`
**Then** the layout is one column (16 px gutter, 24 px inset), with the 70 px tab bar fixed at the bottom (Oversikt, Søvn, Mat, Profil; active item navy on a 60×32 Quiet Lilac pill)
**And** from a 640 px viewport the column is centred at up to 640 px on the lilac ground, form content (fields, chips, primary and secondary buttons, banners) sits in a centred block of up to 480 px, and the tab bar spans the viewport with its items centred within 640 px (UX-GAP3)
**And** the shell exposes a full-width slot so later screens can let the day band and the week rows use the whole 640 px column
**And** pages in `(auth)` and `barn/ny` have no tab bar
**And** at 360 px width no page scrolls horizontally

**Given** all copy in components
**When** it renders
**Then** it is sentence-case bokmål with no uppercase or eyebrow labels, and a role colour is never used for navigation, badges, avatars or decoration (Roles Only Rule)

### Story 1.3: Sign in and one-tap demo

As a grader or parent,
I want to sign in with email and password, or tap "Prøv demo" with no account,
So that I can reach the app quickly while real and demo data stay apart.

**Covers:** FR-1; AR11 (demo user), AR12, AR13 (login and demo limits), AR32 (`/`, `/logg-inn`); UX-DR18; NFR8.

**Acceptance Criteria:**

**Given** the `users` table (migration: `id` UUID, unique normalized `email`, `password_hash`, `is_demo`, `created_at`)
**When** I run `python -m app.cli create-user`
**Then** it prompts for email and password, stores a bcrypt hash and creates a non-demo user; there is no registration endpoint
**And** `python -m app.cli reset-demo` (run by `start` and `dev`) ensures exactly one demo user with `is_demo = true` exists and never touches other users

**Given** the login screen (screen 01)
**When** I enter valid credentials and tap "Logg inn"
**Then** `POST /api/auth/login` sets the httpOnly cookie `bl_session` (HS256 JWT, SameSite=Lax, Secure outside `APP_ENV=local`, lifetime `ACCESS_TOKEN_EXPIRE_MINUTES`) and I land on `/oversikt`

**Given** wrong credentials
**When** I tap "Logg inn"
**Then** the API returns 401 `invalid_credentials` and the screen shows screen 18: banner "Feil e-post eller passord" / "Prøv igjen, eller bruk demo-kontoen." with the password field in error
**And** repeated attempts are limited per normalized email and by a global cap, returning 429 `rate_limited` with its bokmål message

**Given** the login screen
**When** I tap "Prøv demo"
**Then** `POST /api/auth/demo` issues a session for the demo user only (under a global cap) and I land on `/oversikt`
**And** no request parameter can make the demo endpoint issue a session for another user

**Given** any session
**When** the client calls `GET /api/auth/me`
**Then** it returns the user's `id`, `email` and `is_demo`; without a valid cookie it returns 401 `unauthorized` and the frontend sends me to `/logg-inn`
**And** `/` redirects to `/oversikt`, or to `/logg-inn` when not signed in
**And** `POST /api/auth/logout` clears the cookie

**Given** `APP_ENV` is not `local`
**When** the backend starts with an empty or default `JWT_SECRET`
**Then** it refuses to start with a clear log line

**Given** the signed-in app before any feature epic
**When** I land on `/oversikt`, `/sovn`, `/mat` or `/profil`
**Then** each renders inside the `(app)` shell with its header and the tab bar, so navigation works end to end

### Story 1.4: Add the first child

As a parent with a new Real Account,
I want to add my child with just a name and birth date,
So that everything I log from now on belongs to that child.

**Covers:** FR-2 (create, view); AR11, AR14, AR25 (demo child); UX-DR19, UX-DR16; NFR5, NFR8.

**Acceptance Criteria:**

**Given** the `children` table (migration: `id`, `user_id` FK `ON DELETE CASCADE`, `name`, `birth_date` date, nullable `nickname` and `comment`, `created_at`; no photo column, AD-21)
**When** I call `POST /api/children` and `GET /api/children`
**Then** a child is created for the signed-in user, and the list returns only my children ordered by `created_at`
**And** `GET /api/children/{child_id}` resolves through `core/auth.py::require_owned_child` and returns 404 `not_found` for a child I do not own

**Given** the demo user and a Real Account each with a child
**When** an API test calls every child-scoped route of one account with the other account's `child_id`
**Then** every call returns 404, and no endpoint lists or reaches another account's data (FR-1 isolation)

**Given** a signed-in account with no child
**When** any `(app)` page loads
**Then** `useActiveChild()` finds no child and sends me to `/barn/ny`, which has no tab bar (screen 22): title "Hvem skal du logge for?", the dashed "?" preview card, fields "Navn" (with the note "Vises bare i appen. KI-en får aldri navnet."), "Fødselsdato" (dd.mm.åååå), "Kallenavn (valgfritt)", "Kommentar (valgfritt)", and an always-enabled "Lagre og start"

**Given** the form on `/barn/ny`
**When** I type a name and a birth date
**Then** the preview card updates live with the initial avatar, the name and the age (screen 23)
**And** when I tap "Lagre og start" with an empty name or a future birth date, the fields show "Skriv inn navnet til barnet." / "Datoen kan ikke være frem i tid." (screen 24), and the server enforces the same rules with 422 `validation_error`

**Given** a valid form
**When** the save fails (network or server)
**Then** the banner "Fikk ikke lagret – sjekk nettet" appears, my input is kept and the primary becomes "Prøv igjen" (screen 25)
**And** on success I land on `/oversikt`, whose header shows the child's name and avatar initial

**Given** `/barn/ny`
**When** I tap "Logg ut" next to "Feil konto?"
**Then** I am logged out and sent to `/logg-inn`

**Given** `reset-demo`
**When** it runs
**Then** it deletes the demo user's children (cascade) and creates one fictional child through the `children` service in one transaction, so "Prøv demo" never lands on `/barn/ny`
**And** an API test asserts that rows belonging to non-demo users are untouched

**Given** `useActiveChild()`
**When** an account has several children
**Then** the active child is the earliest-created one, and every frontend module gets the child only through this hook (AD-5)

### Story 1.5: View and edit the child's profile

As a parent,
I want to see and correct my child's profile and log out,
So that the name, birth date and notes stay right.

**Covers:** FR-2 (edit); UX-DR30, UX-DR16; NFR5.

**Acceptance Criteria:**

**Given** `PATCH /api/children/{child_id}`
**When** I send any of `name`, `birth_date`, `nickname`, `comment`
**Then** only the sent fields change, ownership is enforced through `require_owned_child`, and an empty name or future birth date returns 422 `validation_error` with field paths

**Given** the Profil tab (screen 09)
**When** it loads
**Then** I see the profile card (avatar initial, name, age such as "9 måneder" computed by `lib/time.ts`) and the fields Navn, Fødselsdato, "Kallenavn (valgfritt)", "Kommentar (valgfritt)" pre-filled, with the primary "Lagre endringer"

**Given** I edit a field
**When** I tap "Lagre endringer"
**Then** the change is saved, the card updates, and validation errors show under the field in Error Wine
**And** a failed save shows an error banner that says my edits are kept, with "Prøv igjen"

**Given** I am signed in to the demo account
**When** Profil loads
**Then** the card shows the Quiet Lilac "Demo" badge and the note "Du er logget inn i demo-kontoen." / "Alle data her er fiktive."
**And** demo edits are wiped by the next `reset-demo`

**Given** Profil
**When** I tap the "Logg ut" text link
**Then** the session cookie is cleared and I land on `/logg-inn`

### Story 1.6: Create an account in the app

As a new parent,
I want to create my own account from the sign-in screen,
So that I can start logging without anyone running a command for me.

**Covers:** FR-1 (account creation); AD-6 (amended 2026-12-13: open signup), AD-20 (rate limits); NFR5. Added 2026-12-13 at the user's request; the user accepted open signup on the public URL.

**Acceptance Criteria:**

**Given** `POST /api/auth/register` with `email` and `password`
**When** the email is valid and new and the password has at least 8 characters
**Then** a non-demo user is created with the same normalisation and bcrypt hashing as `create-user`, the response sets the `bl_session` cookie like `/api/auth/login`, and the body matches `/api/auth/me`
**And** an email that already exists (after normalisation, demo included) returns 409 `conflict` with a field error on `email`, and invalid input returns 422 `validation_error` with field paths
**And** the endpoint uses `require_same_origin` and an in-memory rate limit per client IP plus a global cap (AD-20), returning 429 `rate_limited`

**Given** the sign-in screen
**When** it renders
**Then** it has a secondary text link "Opprett konto" to `/registrer`, and `/registrer` links back with "Har du konto? Logg inn"

**Given** `/registrer`
**When** I enter E-post, Passord and "Gjenta passord" and tap "Opprett konto"
**Then** mismatched or short passwords show field errors without a request, a taken email shows the error under E-post, a failed request shows an error banner with "Prøv igjen", and success lands me on the add-child screen (Story 1.4) signed in

**Given** a signed-in session
**When** I open `/registrer`
**Then** I am sent to the app like `/logg-inn` does

**Given** the README and the spine
**When** they are read
**Then** they say accounts can be created in the app (and still with `create-user`)

## Epic 2: Sleep logging

The parent starts a sleep, sees it running, completes it later (also across midnight), logs a sleep after the fact, rates it and deletes a mistake. Overlaps are rejected in 100% of cases with a clear message.

### Story 2.1: Sleep entries that can never overlap

As a parent,
I want the app to store my child's sleeps with rules that never allow two sleeps at the same time,
So that the sleep history is always trustworthy, also across midnight.

**Covers:** FR-3, FR-4, FR-5, FR-6, FR-7 (API); AR9, AR10, AR16, AR17, AR35 (sleep part); NFR3, NFR6.

**Acceptance Criteria:**

**Given** the migration
**When** it runs
**Then** it creates `sleep_entries` (`id`, `child_id` FK cascade, `started_at` timestamptz, nullable `ended_at`, `quality` NOT NULL default `not_rated`, `created_at`), enables `btree_gist`, and adds `EXCLUDE USING gist (child_id WITH =, tstzrange(started_at, coalesce(ended_at, 'infinity'), '[)') WITH &&)`

**Given** `sleep/domain.py::overlaps()`
**When** it compares intervals
**Then** it treats them as half-open `[started_at, ended_at)`, an open sleep as `[started_at, +∞)`, and touching endpoints as not overlapping; it imports nothing from FastAPI, SQLAlchemy or other slices
**And** unit tests run every case in `tests/fixtures/sleep_overlap_cases.json` (cross-midnight, touching endpoints, contained, containing, open vs completed, two open sleeps) with 100% expected results

**Given** `POST /api/children/{child_id}/sleeps` with `started_at`, optional `ended_at`, optional `quality`
**When** the final interval overlaps another sleep of the same child
**Then** the service, after `SELECT … FOR UPDATE` on the child row, calls `overlaps()` once and returns 409 `sleep_overlap` with `details.conflict {id, started_at, ended_at}`
**And** `ended_at ≤ started_at` returns 422 `sleep_end_before_start`, any time more than 5 minutes after the server clock returns 422 `in_future`, and a valid sleep returns 201 with derived `duration_minutes` (floored, null while open)

**Given** `PATCH /api/children/{child_id}/sleeps/{id}`
**When** the body contains anything other than `ended_at` and `quality`
**Then** those fields are rejected; `ended_at` is accepted only when the sleep is open (overlap-checked like create), an explicit `null` returns 422, patching `ended_at` on a completed sleep returns 200 when equal and 409 `sleep_already_completed` otherwise, and `quality` can be patched on open and completed sleeps

**Given** `DELETE /api/children/{child_id}/sleeps/{id}`
**When** the entry exists or is already gone under an owned child
**Then** it returns 204

**Given** a create with a client-generated `id` (AD-26)
**When** the same `id` is sent again for the same child
**Then** the server finds it before validation, locking and the overlap check and returns 200 with the stored entry; the same `id` under another child returns 409 `conflict`
**And** a retry of an already committed sleep never reports an overlap with itself (fixture case)

**Given** two concurrent creates of overlapping sleeps on two DB connections
**When** both commit
**Then** exactly one succeeds and the other gets 409 `sleep_overlap`; a raw `23P01` from the constraint is mapped to 409 `sleep_overlap` by the global handler (AD-24)

### Story 2.2: One shared read of the day and week

As a parent,
I want every screen to show the same up-to-date picture of today and the last 7 days,
So that what I see on Søvn, Mat and Oversikt always agrees.

**Covers:** FR-4 (open vs completed), FR-17 (sleep part); AR7, AR15, AR20; AR35 (Vitest).

**Acceptance Criteria:**

**Given** `GET /api/children/{child_id}/overview?from=&to=` (`from` inclusive, `to` exclusive)
**When** it is called
**Then** it returns `{open_sleep, last_sleep_ended_at, last_meal_started_at, sleeps[], meals[]}`, where `sleeps[]` holds only completed sleeps whose `started_at` is in the window, with `duration_minutes`, and `open_sleep` and `last_sleep_ended_at` are returned whatever the window
**And** `meals[]` is empty and `last_meal_started_at` null until meals exist (Epic 3); the `overview` service reads sleeps only through the `sleep` repository

**Given** `frontend/src/lib/time.ts`
**When** a module needs local time
**Then** it uses `sevenDayWindow(localDate)` (local midnights for the 7 days ending today), `dayKey(started_at)` (local calendar date), and `nb-NO` formatting for dates ("Lørdag 12. desember"), clock times ("09:30") and durations ("45 min", "1 t 25 min"); no other file computes local days
**And** Vitest covers cross-midnight sleeps (grouped under the start day, never split) and both DST change days in Europe/Oslo

**Given** `modules/overview/hooks.ts` `useOverview()`
**When** Søvn, Mat, Oversikt or the day view mount
**Then** they share one TanStack query keyed `['overview', child_id, localDate]`, refetched on window focus and at local midnight
**And** every sleep or meal mutation invalidates `overview` and its own slice, and the client sums the server's `duration_minutes` instead of recomputing from timestamps

### Story 2.3: Start a sleep and record the wake-up

As a parent,
I want to start a sleep with one tap and record the wake-up later,
So that I log sleep in seconds, even when the child wakes the next morning.

**Covers:** FR-3, FR-4, FR-6 (at wake-up); UX-DR17, UX-DR22, UX-DR23 (top part); AR10, AR15 (`resolveDraftTime`); NFR1, NFR5.

**Acceptance Criteria:**

**Given** no open sleep (screen 19)
**When** I open the Søvn tab
**Then** the subline reads "Emma har vært våken i {varighet}" from `last_sleep_ended_at` (or the date when no sleep exists), with primary "Start søvn" (moon) and secondary "Legg inn søvn i ettertid" (clock)

**Given** the awake Søvn tab
**When** I tap "Start søvn"
**Then** a sleep is created with `started_at` = now and a client-generated `id`, and the screen switches to the sleeping state without any other input (one tap)

**Given** an open sleep (screen 05)
**When** the Søvn tab shows it
**Then** the dashed live sleep card shows "Sover nå", the running duration in Display type floored to whole minutes and updated every minute, and "Startet kl. {tt:mm}"
**And** below it the field "Våknet kl." is pre-set to now with the note "Satt til nå. Trykk for å endre.", the chips "Rolig / Urolig / Ikke vurdert" (default "Ikke vurdert"), and the primary "Lagre oppvåkning" (sun)

**Given** a sleep started at 22:40 and it is now 07:10
**When** I set "Våknet kl." to 03:15 and tap "Lagre oppvåkning"
**Then** the time resolves through `lib/time.ts` `resolveDraftTime` to the latest local 03:15 at or before now, the PATCH sends `ended_at` (and `quality` if chosen), and the sleep is completed with a 4 t 35 min duration

**Given** saving the wake-up
**When** the server returns 422 `sleep_end_before_start`, 422 `in_future` or 409 `sleep_overlap`
**Then** the matching bokmål message from `lib/errors.ts` shows on the field or as a banner, and nothing is changed silently
**And** on a network failure an error banner says the wake-up time is kept, and "Prøv igjen" resends the same request

### Story 2.4: Rate and delete today's sleeps

As a parent,
I want to set or change how a sleep went and remove a sleep I logged by mistake,
So that today's sleep list is correct without retyping everything.

**Covers:** FR-6, FR-7; UX-DR7, UX-DR8, UX-DR23 (list part); NFR5.

**Acceptance Criteria:**

**Given** completed sleeps today (by `dayKey`)
**When** the Søvn tab renders (screens 05 and 19)
**Then** each sleep is a white card with the sleep icon square, the range ("09:30 – 10:15"), the duration, a delete control and the quality chips with its current quality selected, under "Tidligere i dag" (while sleeping) or "I dag" with the total "{varighet} søvn" (while awake)
**And** the footnotes "Søvnkvalitet kan endres når som helst." / "Tidspunkter rettes ved å slette og legge inn på nytt." appear below the list

**Given** a sleep card or the live sleep card
**When** I tap a quality chip
**Then** `PATCH …/sleeps/{id}` sends only `quality`, the chip shows as selected, and "Ikke vurdert" is never shown or counted as "Rolig"
**And** if the PATCH fails, the chip returns to its previous value and an error banner explains it

**Given** a sleep card
**When** I tap its delete control
**Then** it turns into the inline confirmation "Slette søvn kl. {tt:mm}?" / "Kan ikke angres." with "Avbryt" and "Slett"; "Slett" calls `DELETE` and the card disappears; "Avbryt" restores it
**And** a failed delete restores the card with an error banner

**Given** no sleeps today
**When** the Søvn tab renders
**Then** the list area shows a short empty line ("Ingen søvn logget i dag.") instead of an empty gap

### Story 2.5: Log a sleep after the fact

As a parent,
I want to log a sleep I forgot to start, with both times at once,
So that the record is complete, and I am told clearly if it clashes with another sleep.

**Covers:** FR-3 (after the fact), FR-5 (UI), FR-6; UX-DR24; AR8, AR10; NFR5.

**Acceptance Criteria:**

**Given** the Søvn tab
**When** I tap "Legg inn søvn i ettertid"
**Then** `/sovn/ny` opens with a back header "Legg inn søvn", the fields "Sovnet" and "Våknet" side by side, the quality chips and the primary "Lagre søvn"
**And** an optional `?dato=YYYY-MM-DD` (used by the day view in Epic 5) puts the times on that local date, shown in the subline

**Given** "Sovnet" 22:40 and "Våknet" 03:15 with no date parameter
**When** I tap "Lagre søvn"
**Then** "Våknet" resolves to the latest local 03:15 at or before now and "Sovnet" to the latest 22:40 before that, the sleep is created across midnight with a client `id`, and I return to the Søvn tab

**Given** the times overlap an existing sleep
**When** the server returns 409 `sleep_overlap` with `details.conflict`
**Then** screen 06 shows: banner "Overlapper med en annen søvn" / "Emma sov {start}–{slutt}. Endre tidene, eller slett den andre søvnen først.", the clashing field in error with "Må være {start} eller tidligere" (or "… eller senere"), and the primary disabled with "Lagres når tidene ikke overlapper."
**And** without `details` the banner uses the generic wording, an open conflicting sleep uses the "pågår" wording, and the primary becomes enabled again as soon as I change a time
**And** the other sleep is never changed

**Given** "Våknet" is not after "Sovnet", or a time is in the future
**When** I save
**Then** the field shows the bokmål message for `sleep_end_before_start` or `in_future`

**Given** the save fails on the network
**When** I tap "Prøv igjen" without editing
**Then** the same `id` is resent; after any edit a new `id` is used (AD-26)

### Story 2.6: Demo sleeps for four weeks

As a grader,
I want the demo account to have about four weeks of realistic fictional sleep,
So that the Søvn tab and later the overview show patterns right after "Prøv demo".

**Covers:** AR25 (sleep part), AR35 (seed tests); NFR8, NFR13.

**Acceptance Criteria:**

**Given** `seed/demo.py`
**When** `reset-demo` runs
**Then** it generates about 28 days of naps and night sleeps (several crossing midnight) for the demo child in `DEMO_TZ=Europe/Oslo` with a fixed RNG seed, with a mix of `calm`, `restless` and `not_rated`, every time at or before now − 1 min, and no open sleep
**And** every sleep is written through the `sleep` service (so `overlaps()` applies) in the same transaction as the demo child

**Given** the generator as a pure function
**When** unit tests run it with "now" at 00:05, 06:00 and 23:55 and on both DST change days
**Then** it never produces an overlap, a future time or an open sleep, and the output is identical for the same "now"

**Given** a Real Account with sleeps
**When** `reset-demo` runs
**Then** the Real Account's rows are untouched (API test)

## Epic 3: Meal logging and the Food Catalog

The parent logs breastfeeding, bottle or solids with the manual form, picks the type by tile, and sees on the Mat tab the last meal and a Food Catalog that grows by itself.

### Story 3.1: Meal entries with one create contract

As a parent,
I want every meal I log to be stored the same way, whether I type it in or confirm an AI draft,
So that meals are consistent and foods are recognised however I spell them.

**Covers:** FR-8, FR-9, FR-10, FR-11, FR-12 (API); AR10, AR17, AR18, AR19 (storage), AR20 (meal part), AR31; NFR6.

**Acceptance Criteria:**

**Given** the migration
**When** it runs
**Then** it creates `meal_entries` (`id`, `child_id` FK cascade, `meal_type`, `started_at` NOT NULL, nullable `ended_at`, `side`, `amount_ml`, `bottle_subtype`, `created_at`, one CHECK constraint per meal type), `foods` (`id`, `user_id` FK cascade, `name`, `normalized_name`, unique `(user_id, normalized_name)`) and `meal_items` (`id`, `meal_entry_id` FK cascade, `food_id`, nullable `amount`, nullable `unit`)

**Given** `POST /api/children/{child_id}/meals`
**When** the body is a discriminated union on `meal_type`
**Then** `BreastfeedingCreate {started_at, ended_at | duration_minutes, side?}` is stored with `ended_at` (normalized from the duration), `BottleCreate {started_at, amount_ml, bottle_subtype}` requires both fields, and `SolidsCreate {started_at, items[1..]{name, amount?, unit?}}` requires at least one item with `unit` in `ml, g, dl, ss, ts, stk`
**And** 422 field paths are flattened without the union tag (for example `items[0].amount`), times more than 5 minutes ahead return 422 `in_future`, and a client `id` makes the create idempotent (AD-26)

**Given** a solids item name
**When** the meal is created
**Then** `core/text.py::normalize_name()` (NFC, trim, casefold, collapse whitespace) normalizes it, and the food is upserted in the same transaction with `ON CONFLICT (user_id, normalized_name) DO UPDATE SET name = foods.name RETURNING id`, so "Banan", " banan " and "BANAN" are one food whose display name is the first spelling
**And** unit tests cover `normalize_name()` without a DB

**Given** `DELETE /api/children/{child_id}/meals/{id}`
**When** the meal exists or is already gone under an owned child
**Then** it returns 204, its items are deleted, and the food row is kept; there is no PATCH for meals

**Given** the overview endpoint
**When** meals exist
**Then** `meals[]` holds the window's meals with their type fields and items (food name, amount, unit, `first_for_child` = the item with the minimum `(started_at, meal_entry.id, meal_item.id)` for that food and child), and `last_meal_started_at` is returned whatever the window

### Story 3.2: Log a meal by hand

As a parent,
I want to pick breastfeeding, bottle or solids by tile and fill in only what that meal needs,
So that I log any meal in a few taps with one hand.

**Covers:** FR-8, FR-9, FR-10, FR-11; UX-DR13, UX-DR26, UX-DR8, UX-DR9; AR5, AR10, AR18 (frontend); NFR1, NFR5.

**Acceptance Criteria:**

**Given** the Mat tab
**When** I tap the primary "Nytt måltid" (plus)
**Then** `/mat/ny` opens with the back header "Nytt måltid" + date and time, "Hva slags måltid?" and the three-tile type picker (84 px); `?type=breastfeeding|bottle|solids` pre-selects a tile, and without it no tile is selected and no fields show

**Given** I select Amming (screen 11)
**When** the fields show
**Then** I see "Startet kl." and "Varighet" side by side and the "Side" chips "Venstre / Høyre / Begge" (optional, none selected by default); when I enter only a duration, the start is pre-filled with now − duration (AD-10)

**Given** I select Flaske (screen 12)
**When** the fields show
**Then** I see "Tid" (pre-filled with now) and "Mengde" (ml) and the "Innhold" chips "Morsmelk / Morsmelkerstatning", and the form requires an amount and a content choice

**Given** I select Fast føde (screen 13)
**When** the fields show
**Then** I see "Tid" (pre-filled with now) and "Matvarer" rows, each with the name field (placeholder "Hva spiste {navn}?"), an optional amount chip ("mengde", amount plus an optional unit from `ml, g, dl, ss, ts, stk`; "½" is accepted as 0.5) and an x to remove, plus "Legg til matvare"; at least one named food is required

**Given** a filled form
**When** I tap "Lagre måltid" (check)
**Then** one `toCreatePayload()` in `modules/meals` builds the create body from the one meal form component, zod pre-checks it, the POST carries a client `id`, and on success I return to where I came from with `overview` and `meals` invalidated
**And** a server 422 puts each message on its field via the flattened path, and `in_future` shows on the time field
**And** a network failure shows an error banner that says the form is kept, with "Prøv igjen" resending the same `id`; any edit drops the `id`

**Given** an optional `?dato=YYYY-MM-DD` (used by the day view in Epic 5)
**When** the form opens with it
**Then** the times resolve on that local date and the subline shows that date

### Story 3.3: The Mat tab and the Food Catalog

As a parent,
I want to see when my child last ate and every food they have tried, how often and since when,
So that I can follow food introductions without keeping notes.

**Covers:** FR-11 (catalog); UX-DR29; AR19 (derived stats); NFR5.

**Acceptance Criteria:**

**Given** `GET /api/children/{child_id}/foods`
**When** it is called
**Then** it returns the user's foods with per-child stats derived at read time (`first_logged_at` = earliest `started_at`, `times_logged` = number of items), sorted newest first by `first_logged_at`, and foods with 0 items for this child are left out but kept in the table

**Given** the Mat tab with meals (screen 10)
**When** it renders
**Then** it shows the primary "Nytt måltid", the card "Siste måltid kl. {tt:mm}" with "{type} · {varighet} siden" (type taken from the overview's meals when the last meal is in the window), and "Matkatalog" with "{n} matvarer · nyeste først"
**And** each catalog row shows the name, "Første gang {d. mnd}", "1 gang" or "{n} ganger", and an apricot "Ny" badge when `first_logged_at` falls inside the current `sevenDayWindow()`

**Given** a child with no solids logged (screen 21)
**When** the Mat tab renders
**Then** the dashed empty card says "Matkatalogen er tom." / "Hver ny matvare du logger under fast føde havner her, med datoen den ble smakt første gang."

**Given** the foods request fails
**When** the Mat tab renders
**Then** an error banner says what failed with "Prøv igjen", and the "Nytt måltid" button still works

**Given** I delete the only meal containing a food (via the API or, later, the day view)
**When** the catalog refetches
**Then** that food no longer appears and the other foods' counts are correct

### Story 3.4: Demo meals for four weeks

As a grader,
I want the demo account to have about four weeks of fictional meals of all three types,
So that the Mat tab, the Food Catalog and the overview are full right after "Prøv demo".

**Covers:** AR25 (meal part and seed contents), AR35 (seed tests); NFR8, NFR13.

**Acceptance Criteria:**

**Given** `reset-demo`
**When** it runs
**Then** the demo child gets about 28 days of breastfeeding, bottle and solids meals with foods introduced gradually, written through the `meals` service (so `normalize_name()` applies) in the same transaction as the demo child and sleeps, and every time is at or before now − 1 min

**Given** the last 7 days of the seed
**When** I open the demo account
**Then** at least one food is logged for the first time inside the window (so the catalog shows "Ny"), and exactly one day in the window has no sleeps and no meals

**Given** the generator tests from Story 2.6
**When** they run at 00:05, 06:00, 23:55 and on both DST days
**Then** the meal output also holds the rules above and is deterministic for the same "now"

## Epic 4: AI-assisted meal entry

The parent describes a meal in one sentence, gets an editable AI Draft beside the sentence, fixes anything missing and confirms. Nothing is saved before that tap, nothing is invented, questions never get advice, and it works with no key.

### Story 4.1: A guard that only keeps what the sentence says

As a parent,
I want every AI suggestion checked against my own words,
So that the draft never contains an amount, food, side or time I did not say, and never gives advice.

**Covers:** FR-15, FR-13 (schema); AR22, AR19 (`normalize_name`), AR35 (AI fixtures); NFR3, NFR6, NFR7.

**Acceptance Criteria:**

**Given** `ai_draft/lexicon.py`
**When** a bokmål sentence is normalized
**Then** it recognises number words, digits, "halv", "kvart", "½", clock phrases ("klokka 10", "klokken 10", "halv tre", "kvart over/på N"), duration phrases ("et kvarter", "ti minutter"), and the enum words for side (venstre, høyre, begge), bottle content (morsmelk, morsmelkerstatning) and meal type (amming/ammet, flaske, spiste and food words)
**And** `lexicon.py` and `guard.py` import nothing from FastAPI, SQLAlchemy or other slices

**Given** `ai_draft/guard.py` and a provider's `MealDraft`
**When** the guard runs
**Then** it keeps a number only if it appears in the normalized sentence; a food only if it matches a normalized token span (optionally minus `-en/-et/-a/-ene`); `side`/`bottle_subtype` only if its word appears; `time` only if it matches a clock reading (12-hour readings resolve to the most recent past occurrence from the client's local time); it turns "litt"/"noe" into null, treats a stated end time ("ferdig klokka …") as missing, and lists every blank field path in `missing[]`
**And** a meal type found in the sentence overrides the hint

**Given** the guarded draft
**When** the status is computed
**Then** it is `ok` if at least one field other than `meal_type` and `time` is filled, `empty` if nothing was extracted, `declined` for question or advice input (fixed lexicon, e.g. "er det normalt", "bør", "skal jeg") with nothing extracted, and `ok` with `question_ignored: true` when there is both a question and data
**And** `MealDraft` has no free-text field anywhere

**Given** the fixtures `ai_sentences.json` (at least 10 per meal type, including the design sentences "Emma spiste en halv banan og litt havregrøt klokken 10", "Ammet på venstre side i et kvarter" and "Ga 150 ml morsmelk klokka tre"), `ai_ambiguous.json` and `ai_guardrail.json`
**When** the pure unit tests run with no DB and no network
**Then** an ambiguous sentence never yields a fabricated quantity or food, every guardrail input yields `declined` or `question_ignored`, and the design sentences produce the drafts shown on screens 08, 14 and 15 (with "havregrøt" amount missing)

### Story 4.2: Draft endpoint in Mock Mode

As a grader,
I want the AI draft to work with no API key,
So that I can try the whole AI flow locally without a paid account or any network call.

**Covers:** FR-13, FR-16; AR13 (AI limit), AR21, AR23 (mock), AR24; NFR4, NFR10.

**Acceptance Criteria:**

**Given** `POST /api/children/{child_id}/ai/meal-draft` with `{sentence, meal_type?, client_local_time}`
**When** it is called for an owned child
**Then** the router resolves the child through `require_owned_child` and passes only the name and nickname as plain strings into the stateless `ai_draft` service
**And** a test asserts that `ai_draft/service.py` and the providers import no repository and no DB session (AD-12)

**Given** the service
**When** it builds the provider input
**Then** the child's name and nickname are replaced by "barnet" (case-insensitive, on word boundaries, including the genitive `-s`), and the provider gets only that sentence, the optional `meal_type` hint and the client's local time; never a `child_id`, birth date or comment (unit-tested)
**And** sentences and drafts are never logged

**Given** `OPENROUTER_API_KEY` is not set
**When** a draft is requested
**Then** the deterministic `MockProvider` (over `lexicon.py` plus a fixed food list) answers, the guard runs on its output, and the response is `{status, draft: MealDraft, missing[], question_ignored}`
**And** no network call is made, and `/api/health` reports `ai_mode: "mock"`

**Given** the fixtures from Story 4.1
**When** default pytest runs them through the endpoint path (guard + MockProvider)
**Then** the design sentences pass and no ambiguous sentence produces invented data

**Given** many draft requests from one user
**When** the per-user AI limit is exceeded (all demo visitors share the demo user's bucket)
**Then** the endpoint returns 429 `rate_limited`

### Story 4.3: Real model with a safe fallback

As a parent using the real app,
I want the AI to use a real model when a key is set, and to fall back quietly when it fails,
So that I get good drafts and am never blocked from logging.

**Covers:** FR-13, FR-16 (fallback); AR23, AR35 (`cli ai-eval`); NFR3, NFR10.

**Acceptance Criteria:**

**Given** `OPENROUTER_API_KEY` is set
**When** a draft is requested
**Then** `OpenRouterProvider` (pydantic-ai, `OPENROUTER_MODEL`, provider routing `zdr: true`, `data_collection: "deny"`, `allow_fallbacks: false`) fills `MealDraft`, the same guard runs on its output, and `/api/health` reports `ai_mode: "openrouter"` and the model

**Given** the provider times out after `AI_TIMEOUT_SECONDS` (default 10) or raises any error
**When** the draft is requested
**Then** the endpoint returns HTTP 200 with `status: "fallback"` and an empty draft, verified by tests with a fake slow and a fake failing provider (no real network in default tests)

**Given** `python -m app.cli ai-eval`
**When** the author runs it with a real key
**Then** it runs the three AI fixture sets against the real model through the guard, prints the score per meal type and the ambiguous/guardrail results, and exits non-zero when any meal type scores below 8 of 10 (SM-2)

### Story 4.4: From sentence to confirmed meal

As a parent,
I want to type or dictate one sentence, check the draft beside it and confirm,
So that I log a meal without filling fields by hand, and nothing is saved before I say so.

**Covers:** FR-13, FR-14, FR-15 (UI); UX-DR25, UX-DR27, UX-DR9 (missing); AR12 (AD-12 frontend), AR15 (`resolveDraftTime`), AR18 (`toCreatePayload`); NFR1, NFR14.

**Acceptance Criteria:**

**Given** `/mat/ny` (screen 07)
**When** it opens
**Then** the sentence step shows the type picker (104 px, optional hint; `?type=` pre-selects), "Beskriv det med en setning", a large sentence input with a 2 px navy focus outline, the hint "Du kan også diktere med tastaturet.", the primary "Lag utkast" (pen), the note "Ingenting lagres før du har sjekket utkastet." and the secondary "Fyll ut selv i stedet", which switches to the manual form from Story 3.2
**And** the Mat tab's "Nytt måltid" now opens this step, and the manual form shows "Skriv en setning i stedet" to switch back

**Given** a sentence
**When** I tap "Lag utkast"
**Then** a `useMutation` (never a cached query) sends it with my local time and the type hint, and its response seeds the form state once; refetches or re-renders never overwrite my edits

**Given** a draft with `status: ok` (screens 08, 14, 15)
**When** the "Sjekk utkastet" step shows inside the same page
**Then** I see the subline "{type} · ikke lagret ennå", the "Du skrev" quote with my sentence, and the dashed role-fill draft card "Utkast" with the type's fields filled from the draft, `time` resolved through `resolveDraftTime`
**And** every path in `missing[]` shows as a dashed missing field with its note ("Starttid står ikke i setningen. Fyll inn.", "Mengden for {matvare} står ikke i setningen. Fyll inn, eller la den stå tom."); for breastfeeding with no time the start is pre-filled with now − duration but stays marked missing until I touch or confirm it

**Given** the draft step
**When** I tap "Lagre måltid" (check)
**Then** the same `toCreatePayload()` as the manual form builds the body and `POST …/meals` saves it with a client `id`; this tap is the only path to storage
**And** a test asserts that no `POST …/meals` happens before the tap, whatever the draft status

**Given** the draft step
**When** I tap "Forkast" or the back button
**Then** nothing is saved; "Forkast" returns me to where I came from, and back returns to the sentence step with my sentence kept

### Story 4.5: When the draft or the save fails

As a parent,
I want a failed draft or a failed save to keep my sentence and let me finish by hand,
So that I never lose what I wrote and can always log the meal.

**Covers:** FR-16 (fallback UI), FR-13 (declined); UX-DR28, UX-DR27 (save failure), UX-DR10; AR8, AR10; NFR5, NFR7.

**Acceptance Criteria:**

**Given** the draft response has `status: fallback` or `empty`, or the draft request fails on the network (screen 16)
**When** the result shows
**Then** the info banner "Fikk ikke laget utkast nå" / "Fyll ut feltene selv. Setningen din står under, så ingenting er tapt." appears, the "Du skrev" block keeps my sentence, and the empty manual fields of the hinted type show (or the type picker when no type is known), with the primary "Lagre måltid"

**Given** the draft response has `status: declined`
**When** the result shows
**Then** one fixed, descriptive bokmål text appears in an info banner (for example "Barneloggen beskriver bare det du logger, og gir ikke råd. Skriv hva barnet spiste eller drakk, så lager vi et utkast."), no field is filled, and the sentence stays editable
**And** no screen anywhere renders model-generated free text

**Given** the draft request returns 429 `rate_limited`
**When** the result shows
**Then** the bokmål message appears with the manual form offered, and my sentence is kept

**Given** I tap "Lagre måltid" on a draft and the save fails (screen 17)
**When** the error shows
**Then** a compact error banner "Fikk ikke lagret" / "Utkastet er tatt vare på. Sjekk nettet." sits above "Du skrev", my edits are kept, and the primary becomes "Prøv igjen" (retry), which resends the same `id`; any edit drops the `id`

## Epic 5: The Dagsrytme overview and day view

The parent opens the app to the Oversikt board: a status line, today's tiles in time order, the one contextual primary action, the add tiles and the last 7 days as week rows on a 06→06 axis. Tapping a day opens its entries, where a mis-logged entry can be deleted.

### Story 5.1: Today on the board

As a parent,
I want the home screen to show what is happening now and today's events as tiles in time order, with the next action one tap away,
So that I see the day at a glance and log the next thing in seconds.

**Covers:** FR-17 (today); UX-DR11, UX-DR12, UX-DR20 (top part), UX-GAP2, UX-GAP3; AR20; NFR1, NFR5.

**Acceptance Criteria:**

**Given** an open sleep (screen 02)
**When** Oversikt loads
**Then** the header title is "{navn} sover nå" with the subline "{ukedag dato} · siden {tt:mm}" and the avatar at the right, and the primary is "{navn} våknet" (sun), which opens the Søvn tab's wake-up form

**Given** no open sleep
**When** Oversikt loads
**Then** the title is the child's name with the date (and "våken i {varighet}" when `last_sleep_ended_at` exists), and the primary is "Start søvn" (moon), which creates a sleep at now with one tap; its dashed live tile appears in the band

**Given** today's entries from the shared overview query (open sleep included)
**When** the white day band "I dag" renders
**Then** each entry is a day tile (role fill, pictogram, start time 16/700, role name, one detail: sleep duration or "pågår", amming minutes and side, flaske ml, fast føde the first food and "+{n}") in `started_at` order at a 104 px stride, newest on the right and initially scrolled into view
**And** earlier tiles are clipped at the left edge, the band scrolls horizontally inside itself with the hint "sveip for tidligere" (drawn back-chevron, UX-GAP4), and the page itself never scrolls horizontally at 360 px
**And** from a 640 px viewport the band spans the full 640 px column and shows more tiles, while the primary action and the add row stay in the centred block of up to 480 px (UX-GAP3)
**And** the heading "I dag" is a link (with a chevron) to today's day view `/oversikt/{today}`, so a mistake logged today can be deleted (added 2026-12-13, user-approved)
**And** with a mouse or trackpad (`pointer: fine`, the grader's laptop) the hint is replaced by "tidligere" and "nyere" buttons (44 px tall) that page the band by its width less one tile and are disabled at either end; a touch screen keeps "sveip for tidligere" (added 2026-12-13, user request)

**Given** the "Legg til" row
**When** I tap Amming, Flaske or Fast føde
**Then** `/mat/ny?type=…&steg=skjema` opens on the manual form for that type (plain `?type=` only pre-selects the hint on the sentence step, Story 4.4), and the full-width "Skriv en setning" opens the sentence step

**Given** a day with no entries yet (screen 03, top part)
**When** the band renders
**Then** it shows two dashed empty tile slots and "Første hendelse havner her, i rekkefølge."

**Given** the overview request fails
**When** Oversikt renders
**Then** an error banner says the data could not be loaded with "Prøv igjen", and the primary and add actions still work
**And** the query refetches on focus and at local midnight, so "I dag" rolls over without a reload

**Given** I log a new entry and return to Oversikt
**When** its tile lands in the band
**Then** it appears with a short fade-and-slide (at most 200 ms) that is switched off under `prefers-reduced-motion` (UX-GAP2 default)

### Story 5.2: The last week as rows on a clock axis

As a parent,
I want each of the last days drawn as a row of sleep bands and meal marks on the same clock,
So that I can spot patterns in sleep and meals before a health-nurse check-in.

**Covers:** FR-17; UX-DR15, UX-DR20 (week part), UX-GAP3; AR15 (`axisOffset`); NFR2, NFR3, NFR11.

**Acceptance Criteria:**

**Given** the 7-day window from `sevenDayWindow()`
**When** "Siste 7 dager" renders under the band
**Then** the legend sits on its own line under the heading, and there is one week row for each of the 6 days before today, newest first (today is the band), so together they cover the 7 most recent local calendar days

**Given** a week row
**When** it renders
**Then** the top line shows the day label, the totals (sleep from summed `duration_minutes`, number of meals) and a chevron, and tapping anywhere on the row opens `/oversikt/{dato}`

**Given** entries on a day
**When** they are placed with `lib/time.ts` `axisOffset(dayKey, t)` on the 06→06 axis
**Then** sleeps are 10 px periwinkle bands on the 8 px Quiet Lilac track, as long as their real duration with a 20 px minimum, and meals are shape marks in the meal lane (amming circle, flaske tall pill, fast føde square, each with a role-ink edge) pushed right so their centres are at least 13 px apart
**And** a night sleep from 22:40 to 03:15 is drawn whole under the day it started; an entry before 06:00 clamps to the left edge of its own day, and a sleep running past the next 06:00 clamps at the right edge
**And** Vitest covers `axisOffset` for these cases and both DST days

**Given** a viewport of 640 px or wider (UX-GAP3)
**When** the week rows render
**Then** they span the full 640 px column, `axisOffset` returns a fraction of the day so positions scale with the row width, and marks, band heights, the 20 px band minimum and the 13 px mark spacing stay the same as on mobile

**Given** no entries at all in the window (screen 03)
**When** the week section renders
**Then** it shows the card "Uka fylles opp etter hvert som du logger." / "Hver dag får sin egen rad på en klokkeakse."; a single empty day inside a filled week shows an empty row with zero totals

### Story 5.3: Open a day and delete a mistake

As a parent,
I want to open any of the last 7 days, see its entries and delete one I logged wrong,
So that the history is correct and I can re-log it properly.

**Covers:** FR-18, FR-7, FR-12 (delete UI); UX-DR14, UX-DR7, UX-DR21; AR17; NFR5.

**Acceptance Criteria:**

**Given** `/oversikt/{dato}` inside the 7-day window (screen 04)
**When** it opens
**Then** the back header shows "{Ukedag} {d}. {måned}" with the subline "Søvn {varighet} · {n} måltider", read from the shared overview query (no new endpoint)
**And** each entry is a 56 px entry row in its role fill in time order (pictogram, time, role and value, detail line such as quality, side, ml or foods), with a delete control; a cross-midnight sleep appears under the day it started with its full duration
**And** a date outside the window redirects to `/oversikt`

**Given** an entry row
**When** I tap its delete control
**Then** the row becomes the inline confirmation "Slette {rolle} kl. {tt:mm}?" / "Kan ikke angres." with "Avbryt" and "Slett"; "Slett" calls `DELETE …/sleeps/{id}` or `DELETE …/meals/{id}`, the row disappears, and the band, week rows, Søvn tab and Food Catalog update through the invalidated queries
**And** a failed delete restores the row with an error banner; "Avbryt" restores it unchanged

**Given** a day with no entries (screen 20)
**When** it opens
**Then** the card shows three dashed slots, "Ingen hendelser denne dagen." / "Du kan legge inn søvn og måltider i ettertid.", and the compact secondary buttons "Søvn" (→ `/sovn/ny?dato={dato}`) and "Måltid" (→ `/mat/ny?dato={dato}`)

## Epic 6: Daily use on Railway and grading handoff

The author uses Barneloggen every day on their phone with real data on Railway, with a working backup, while the grader gets a README that runs the full core flow locally with zero keys. The three user journeys pass end to end at 360 px.

### Story 6.1: The three journeys pass end to end

As a grader,
I want automated end-to-end runs of the three user journeys at phone width,
So that I can trust the core flows and the accessibility basics work together, not just in parts.

**Covers:** UJ-1, UJ-2, UJ-3; AR35 (Playwright); UX-GAP3; NFR1, NFR2, NFR3, NFR5, NFR11, NFR14.

**Acceptance Criteria:**

**Given** the default compose stack on `:3000` in Mock Mode and a 360×800 viewport
**When** Playwright runs UJ-1 (demo login → "Skriv en setning" → the design solids sentence → fill the missing amount or leave it → "Lagre måltid")
**Then** the meal appears as a tile in the day band, and the test asserts that no `POST …/meals` was sent before the confirm tap

**When** Playwright runs UJ-2 (start a sleep, wake it up; then log 22:40–03:15 after the fact; then try an overlapping interval)
**Then** the completed sleeps show with their durations, and the overlap is rejected with the banner from screen 06 and nothing else changes

**When** Playwright runs UJ-3 (open Oversikt → tap a week row → delete one entry)
**Then** the entry is gone from the day view, the band or week row, and after a reload

**Given** every screen the journeys visit
**When** each one renders
**Then** the test asserts there is no horizontal page scroll (`scrollWidth ≤ clientWidth`) and that every visible button, link, chip and input is at least 44×44 px
**And** the same journeys also run at 1280×800, asserting no horizontal scroll, a centred column of at most 640 px, and form content of at most 480 px
**And** the Vitest suites (`lib/time.ts`, token drift) and the full pytest suite pass in the same run documented in the README

### Story 6.2: README and the grading path

As a grader,
I want a README that gets me from clone to an AI draft on demo data in a few minutes,
So that I can grade the project with zero keys, accounts or guesswork.

**Covers:** NFR4, NFR13; FR-16 (`.env.example`), AR26–AR28; SM-4, SM-5.

**Acceptance Criteria:**

**Given** the README
**When** a grader follows it on a fresh clone with only Docker installed
**Then** `docker compose up`, opening `http://localhost:3000` and tapping "Prøv demo" reaches a full demo, and "Skriv en setning" produces a mock draft, with no `.env`, key or account
**And** (clarified 2026-12-14) the README gives the key path as the way to test full AI functionality: the grader puts their own `OPENROUTER_API_KEY` in `.env`, and `/api/health` then shows `ai_mode: "openrouter"`; without a key the app still starts, in Mock Mode

**Given** the README
**When** a developer reads it
**Then** it documents the dev profile, how to run pytest (incl. `TEST_DATABASE_URL`), Vitest and Playwright, `npm run gen:api`, the CLI commands (`start`, `dev`, `reset-demo`, `create-user`, `ai-eval`, `backup`), Mock Mode vs OpenRouter, and every variable in `.env.example`
**And** it states plainly that the AI never gives medical advice and that demo data is fictional

**Given** the demo script in the README (about three minutes: login, sleep, meal by sentence, catalog, overview, day delete)
**When** it is run on a fresh `reset-demo`
**Then** it runs without errors (SM-5)

### Story 6.3: Real daily use on Railway with a backup

As the author,
I want Barneloggen deployed on Railway with my Real Account and a backup I can run from my laptop,
So that I can log my own child every day without real data ever living in the local demo stack.

**Covers:** AR29, AR12 (startup guard), AR30 (`backup`); NFR8, NFR9.

**Acceptance Criteria:**

**Given** one Railway project with the Postgres template and two services built from this repo
**When** `main` is pushed
**Then** `backend` (root `/backend`, no public domain, `PORT=8000`, uvicorn on `--host ::`, healthcheck `/api/health`) and `frontend` (root `/frontend`, public domain, build arg `API_INTERNAL_URL=http://backend.railway.internal:8000`) each auto-deploy with their own watch path

**Given** the backend variables `APP_ENV=production`, `JWT_SECRET` and `DATABASE_URL=${{Postgres.DATABASE_URL}}`
**When** the backend starts
**Then** config rewrites the URL scheme to `postgresql+asyncpg`, migrations and `reset-demo` run, the session cookie is Secure, and the backend refuses to start without a non-default `JWT_SECRET`

**Given** the deployed instance
**When** the author runs `railway ssh` into `backend` and `python -m app.cli create-user`
**Then** they can sign in with that account on their phone, add their child on `barn/ny`, and log; "Prøv demo" on the same instance still reaches only the demo account

**Given** `python -m app.cli backup` on the laptop with `DATABASE_PUBLIC_URL`
**When** it runs
**Then** it writes a timestamped `pg_dump` file outside the repo, and the README describes how to restore it into a local database

### Story 6.4: Confirm the real AI model

As the author,
I want to check the chosen OpenRouter model against the test sentences before relying on it,
So that real drafts meet the 8-of-10 bar and the key cannot run up costs.

**Covers:** SM-2, FR-13; AR13 (credit cap), AR23 (model assumption).

**Acceptance Criteria:**

**Given** an OpenRouter key with a credit cap (15 USD, set by the user; planned 5 USD)
**When** the author runs `python -m app.cli ai-eval` with `OPENROUTER_MODEL=mistralai/mistral-small-2603`
**Then** each meal type scores at least 8 of 10, and no ambiguous or guardrail sentence produces invented data or advice

**Given** the model scores below the bar
**When** the author switches `OPENROUTER_MODEL` to `google/gemini-3.5-flash-lite` and reruns `ai-eval`
**Then** the model that passes is recorded in `.env.example`, the spine's Stack table and the README, and the `[ASSUMPTION]` markers for the model and the credit cap are resolved

## Epic 7: Diaper logging

Course correction 2026-12-13 (see the Epic List). Glossary: **Diaper Entry** (`diaper_entries`, API `diapers`), **Diaper Kind** (`wet`, `dirty`, `both`; UI "Våt", "Skitten", "Begge"), **Diaper Colour** (`yellow`, `brown`, `green`, `black`, `other`; UI "Gul", "Brun", "Grønn", "Svart", "Annen"), **Diaper Consistency** (`runny`, `soft`, `firm`; UI "Rennende", "Myk", "Fast"). Role name "Bleie". The rules of AD-5 (ownership), AD-21 (time), AD-25 (one overview read) and AD-26 (client id, idempotent create) apply unchanged; no AD is re-decided.

### Story 7.1: Diaper entries in the API

As a parent,
I want each diaper change stored for my child with what kind it was,
So that the app can show diapers next to sleep and meals.

**Covers:** FR-19, FR-20 (API); AD-5, AD-21, AD-25, AD-26; NFR6.

**Acceptance Criteria:**

**Given** migration `0005_diapers`
**When** it runs
**Then** it creates `diaper_entries` (`id` uuid PK, `child_id` FK cascade, `changed_at` timestamptz NOT NULL, `kind` with CHECK `wet|dirty|both`, nullable `colour` with CHECK on the five values, nullable `consistency` with CHECK on the three values, nullable `comment` text, `created_at` default `clock_timestamp()`), an index on `(child_id, changed_at)`, and a CHECK that `colour` and `consistency` are NULL when `kind = 'wet'`; downgrade drops the table

**Given** `POST /api/children/{child_id}/diapers` with `{id?, changed_at, kind, colour?, consistency?, comment?}`
**When** the body is valid
**Then** it returns 201 with `DiaperResponse {id, child_id, changed_at, kind, colour, consistency, comment}` (instants in UTC with `Z`), the comment is trimmed, an empty comment becomes null, and a comment over 500 characters is 422
**And** `colour` or `consistency` with `kind = wet` is 422 on that field, `changed_at` more than 5 minutes ahead is 422 `in_future`, and a naive time without offset is 422 (AD-21)
**And** a client `id` makes the create idempotent (AD-26): the same id from the same user returns 200 with the stored entry, an id owned by another user is 409 `conflict`
**And** a child the user does not own is 404, without a session it is 401, and the demo account can only reach the demo child (AD-5)

**Given** `DELETE /api/children/{child_id}/diapers/{id}`
**When** the entry exists or is already gone under an owned child
**Then** it returns 204; there is no PATCH

**Given** the overview endpoint (AD-25)
**When** diapers exist
**Then** `diapers[]` holds the window's diapers ordered by `(changed_at, id)`, and `last_diaper_changed_at` is returned whatever the window, read through `app.modules.diapers.repository` only
**And** `frontend/src/lib/api/schema.d.ts` is regenerated from the new OpenAPI

**Given** the backend test suite
**When** it runs
**Then** API tests cover create, replay, conflict, validation (wet with colour, future, naive time, long comment), ownership, delete and the overview fields, and the existing sleep and meal tests still pass

### Story 7.2: Demo diapers for four weeks

As a grader,
I want the demo child to have about four weeks of fictional diaper changes,
So that the Bleie tab, the band and the week rows show diapers right after "Prøv demo".

**Covers:** AR25 (seed), AR35 (seed tests); NFR8, NFR13.

**Acceptance Criteria:**

**Given** `reset-demo`
**When** it runs
**Then** the demo child gets 5–8 diaper changes per day for about 28 days, mostly wet with some dirty and both (dirty and both with a plausible colour and consistency, a few with a short comment), written through the `diapers` service in the same transaction as the rest of the seed, every time at or before now − 1 min

**Given** the seed rules from Stories 2.6 and 3.4
**When** the generator tests run at 00:05, 06:00, 23:55 and on both DST days
**Then** the one day in the window with no sleeps and no meals also has no diapers, today has at least one diaper, and the output is deterministic for the same "now"

### Story 7.3: The Bleie role in Dagsrytme

As a parent,
I want diapers to have their own colour, pictogram and tab,
So that I can tell them apart from sleep and meals at a glance.

**Covers:** UX (DESIGN.md roles, tab bar); NFR2, NFR12.

**Acceptance Criteria:**

**Given** root `DESIGN.md`
**When** the role section is read
**Then** it lists a fifth role pair, **Lemon Bleie** (`diaper-fill` / `diaper-ink`), distinct from the other four fills, with ink on fill at least 4.5:1 (WCAG AA), used for diaper tiles and the droplet mark on the week axis; the prose that says "four roles" says five

**Given** the frontend tokens and `components/ui/roles.ts`
**When** a diaper is drawn
**Then** the role `diaper` exists in `ROLES`, `ROLE_NAME` ("Bleie"), `ROLE_PICTOGRAM` (a new `diaper` pictogram drawn in the same line style as the others) and `ROLE_CLASS`, with the tokens defined once in `globals.css`

**Given** the tab bar
**When** it renders
**Then** it has five tabs in the order Oversikt, Søvn, Mat, Bleie, Profil, where Bleie links to `/bleier` and owns `/bleier/*`; at 360 px every tab is at least 44 px wide and tall, the labels do not wrap or overlap, and the page does not scroll horizontally

### Story 7.4: Log a diaper change on the Bleie tab

As a parent,
I want a Bleie tab where I log a diaper change with a couple of taps,
So that logging a diaper takes under 10 seconds with one hand.

**Covers:** FR-19; UX-DR8, UX-DR9 (form controls), UX-DR26; NFR1, NFR2, NFR5.

**Acceptance Criteria:**

**Given** the Bleie tab `/bleier`
**When** it renders
**Then** it shows the header "Bleie", the primary "Nytt bleieskift" (plus) to `/bleier/ny`, the card "Siste bleie kl. {tt:mm}" with "{kind} · {varighet} siden" from the overview, and "I dag" with today's count and kinds ("4 bleier · 3 våte, 1 skitten"); with no diapers it shows a dashed empty card "Ingen bleier logget ennå." / "Hvert bleieskift du logger havner her."
**And** a failed overview request shows an error banner with "Prøv igjen", and the primary still works

**Given** `/bleier/ny`
**When** it opens
**Then** the back header is "Nytt bleieskift" with the date and time, "Tid" is pre-filled with now, the "Type" chips are "Våt / Skitten / Begge" (required, none selected), and when Skitten or Begge is selected the optional "Farge" and "Konsistens" chips appear; "Kommentar" is an optional text field (at most 500 characters)
**And** `?dato=YYYY-MM-DD` (validated with `isIsoDate`) counts only when it is before today: the subline shows that date, "Tid" starts empty and is required (a pre-filled current clock on a past day would be a guess), and the typed time is saved on that date; today, a future date or an invalid value is ignored and gives the normal form, as on `/mat/ny` (reconciled with the build 2026-12-14, Epic 7 retro action 5)

**Given** a filled form
**When** I tap "Lagre bleieskift" (check)
**Then** the POST carries a client `id` (AD-26), on success I return to where I came from (`fra=` or `/bleier`) with `overview` invalidated, a missing type shows a field error, a server 422 lands on its field, and `useFocusFirstInvalid` moves focus to the first invalid field
**And** a network failure keeps the form with an error banner and "Prøv igjen" resends the same id; any edit drops it

### Story 7.5: Diapers on the board, the week and the day view

As a parent,
I want diapers in the day band, in the week rows and in the day view where I can delete them,
So that the whole day is in one place and a mistake can be fixed.

**Covers:** FR-20, FR-17, FR-18; UX-DR11, UX-DR14, UX-DR15; NFR2, NFR5.

**Acceptance Criteria:**

**Given** today's diapers
**When** the "I dag" band renders
**Then** each diaper is a day tile in `changed_at` order among the other tiles (Lemon fill, diaper pictogram, time, "Bleie", the kind as the detail), and the "Legg til" row gets a Bleie add tile to `/bleier/ny?fra=/oversikt` without the page scrolling horizontally at 360 px

**Given** a week row
**When** diapers exist that day
**Then** each diaper is a droplet mark in the meal lane (same 13 px spacing rule) and the totals include "{n} bleier"; tests that count meal marks count only `[data-role]` values for meals

**Given** `/oversikt/{dato}`
**When** the day has diapers
**Then** each is an entry row in time order (kind and, when set, colour, consistency and comment as the detail) with the delete control; "Slett" calls `DELETE …/diapers/{id}` with the same confirm, error and restore behaviour as Story 5.3
**And** the subline counts diapers ("Søvn {varighet} · {n} måltider · {m} bleier"), and the empty day offers a third compact button "Bleie" (→ `/bleier/ny?dato={dato}`)

### Story 7.6: Journeys, README and demo script with diapers

As a grader,
I want the diaper flow tested end to end and described in the README,
So that I can check it on my laptop without guessing.

**Covers:** FR-19, FR-20; NFR13; CLAUDE.md "UI-endringer: Playwright før push".

**Acceptance Criteria:**

**Given** the Playwright suite (Mock Mode, own compose project)
**When** it runs
**Then** a new journey UJ-4 logs a diaper (Skitten with colour and consistency) from the Bleie tab, sees it in the band and the day view, and deletes it; the existing journeys still pass at 360 px and 390 px, and the five-tab bar is checked at 360 px

**Given** the README and the demo script
**When** a grader reads them
**Then** they describe the Bleie tab and the course correction in one short section, and the feature list and FR table include FR-19 and FR-20
