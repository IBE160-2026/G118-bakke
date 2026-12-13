---
name: 'Barneloggen'
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: 'modular monolith in vertical slices (router → service → repository, pure domain rules), thin-client frontend'
scope: 'Barneloggen Tier 1 MVP, whole system (PRD FR-1…FR-18)'
status: final
created: '2026-12-12'
updated: '2026-12-13'
binds: [FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12, FR-13, FR-14, FR-15, FR-16, FR-17, FR-18]
sources:
  - .docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/prd.md
  - .docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/addendum.md
  - .docs/planning-artifacts/architecture/technology.md
  - PRODUCT.md
  - DESIGN.md
companions: []
---

# Architecture Spine: Barneloggen

## Design Paradigm

**Modular monolith in vertical slices.** There is one FastAPI backend. Each slice in `backend/app/modules/<slice>/` is layered as `router → service → repository`, with pure rules in `domain.py`. The Next.js frontend is a thin client: `frontend/src/modules/<slice>/` mirrors the backend slices, and all data flows through one fetch transport to `/api`.

Slices (the same names in the backend and the frontend): `identity`, `children`, `sleep`, `meals` (includes the Food Catalog), `ai_draft`, `overview`.

```mermaid
flowchart LR
  subgraph slice[any slice]
    R[router.py] --> S[service.py]
    S --> D[domain.py · pure]
    S --> Repo[repository.py]
    Repo --> M[models.py]
  end
  R --> Core[core: config, db, auth incl. require_owned_child, errors, ratelimit, text]
  S --> Core
  AIS[ai_draft service · stateless] --> G[guard.py + lexicon.py]
  AIS --> P[providers: openrouter, mock]
  G --> Core
  OV[overview service] --> SR[sleep repository]
  OV --> MR[meals repository]
  SEED[seed/demo.py] --> S
```

Dependency rules:

- `domain.py`, `guard.py` and `lexicon.py` import nothing from FastAPI, SQLAlchemy or other slices. Pure helpers they share live in `core/text.py`.
- Cross-slice reads go only through the other slice's repository, and only `overview` does this.
- `seed/demo.py` is the one writer across all slices, and it writes through their services.
- The `ai_draft` service never imports a repository or a DB session (AD-12).
- In the frontend, a module may import another module's `hooks.ts` and nothing else from it.

## Invariants & Rules

### AD-1: Trimmed technology.md stack [ADOPTED]

- **Binds:** all
- **Prevents:** builders pulling in platform services the course scope does not need.
- **Rule:**
  - Tier 1 runs exactly three services: `db` (Postgres), `backend` (FastAPI) and `frontend` (Next.js).
  - Not in Tier 1: Caddy, Redis, object storage, payments, email, accounting, capability tokens or a content service, the backup cron, the watchdog, the Cloudflare worker, `FEATURE_*` flags, plugins and CSP.
  - The deviations from technology.md are deliberate and are recorded in the memlog: newer runtime versions, Next rewrites instead of Caddy, real-Postgres tests, and wipe-and-regenerate demo data.

### AD-2: Single origin through Next.js rewrites

- **Binds:** all frontend data access
- **Prevents:** two fetch paths (SSR and client), auth-cookie forwarding, and a rewrite target fixed to the wrong value at build time.
- **Rule:**
  - The browser calls only relative `/api/*` URLs.
  - `next.config.ts` (`output: "standalone"`) rewrites `/api/:path*` to `${API_INTERNAL_URL}/api/:path*`. `API_INTERNAL_URL` is a Docker build arg that defaults to `http://backend:8000`.
  - FastAPI serves its docs at `/api/docs` and `/api/openapi.json`.
  - There is no CORS middleware and Tier 1 has no `NEXT_PUBLIC_*` variables.
  - Server components never fetch API data. All reads and writes go through TanStack Query on the client.

### AD-3: The backend owns persistence and every business rule

- **Binds:** FR-2…FR-18
- **Prevents:** rule logic duplicated in TypeScript and Python drifting apart.
- **Rule:**
  - Overlap checks, ownership, food normalization, AI guarding and the future-time check run only in the backend.
  - The frontend may pre-check for UX (zod is used for form validation only), but the server's answer decides.

### AD-4: API contract generated from the backend

- **Binds:** all API endpoints and frontend modules
- **Prevents:** hand-written TS types drifting from the Pydantic schemas.
- **Rule:**
  - The Pydantic schemas are the source. `openapi-typescript` generates `frontend/src/lib/api/schema.d.ts` from `/api/openapi.json`. The file is committed and regenerated whenever a schema changes.
  - Hand-written request or response types are forbidden.
  - JSON is snake_case end to end, with no camelCase mapping layer.

### AD-5: Ownership is the isolation boundary, with one active child

- **Binds:** FR-1, FR-2, every child-scoped route
- **Prevents:** any code path that reaches another account's data, and each frontend slice picking "the child" differently.
- **Rule:**
  - **Routes:** a User owns Children. Every child-scoped route is nested under `/api/children/{child_id}/…`, AI drafting included.
  - **Ownership:** every such handler resolves the child through `core/auth.py::require_owned_child`, which returns 404 when the child is not owned. Repository functions always take and filter by `child_id`.
  - **Demo:** the Demo Account is an ordinary user with `is_demo = true`. There is no admin role and no cross-account endpoint.
  - **Active child:** the frontend's active child is the earliest-created child from `GET /api/children`, exposed only through `useActiveChild()`. An account with no child is sent to `(app)/barn/ny`.

### AD-6: Cookie session, demo login and open signup

- **Binds:** FR-1, `identity`
- **Prevents:** a split between tokens in localStorage and tokens in cookies, and a signup path that differs from `create-user` in how accounts are stored.
- **Rule:**
  - **Session:** email and password (bcrypt) produce an HS256 JWT in an httpOnly cookie `bl_session` with SameSite=Lax. The cookie is Secure outside `APP_ENV=local`, and its lifetime is `ACCESS_TOKEN_EXPIRE_MINUTES` (default 43 200).
  - **Endpoints:** `POST /api/auth/demo` issues a session for the demo user only. `GET /api/auth/me` returns `is_demo`. `POST /api/auth/register` creates a Real Account (same normalisation and bcrypt as the CLI `create-user`, which stays), signs it in, is same-origin only and rate limited per IP plus a global cap (AD-20). Amended 2026-12-13 at the user's request: the original rule had no public signup; the user accepted open signup on the public URL.
  - **Startup guard:** the backend refuses to start when `APP_ENV != local` and `JWT_SECRET` is empty or the default.

### AD-7: UTC instants on the server, local days on the client only

- **Binds:** FR-4, FR-5, FR-17, every timestamp
- **Prevents:** two date helpers in two languages disagreeing about "today", midnight or the clock.
- **Rule:**
  - **Storage:** timestamps are `timestamptz` in UTC, serialized as ISO-8601 with `Z`. The backend never derives a local calendar day. The only exceptions are `birth_date` (a plain `date`) and the demo seed (AD-17).
  - **`lib/time.ts` owns local time:** `frontend/src/lib/time.ts` is the only place that computes:
    - `sevenDayWindow(localDate)` and `dayKey(started_at)`, the single grouping function;
    - `resolveDraftTime(hhmm, now)`, the latest local instant at or before now;
    - `axisOffset(dayKey, t)` for the 06→06 axis, which clamps entries before 06:00 to the left edge of their own day;
    - `nb-NO` date and duration formatting.
  - **Grouping:** both sleeps and meals are grouped by `started_at`. A sleep is never split at midnight.

### AD-8: Sleep interval semantics and a single overlap authority

- **Binds:** FR-3, FR-4, FR-5, `sleep`
- **Prevents:** create and complete checking overlap differently, and race-condition overlaps.
- **Rule:**
  - **Interval:** half-open `[started_at, ended_at)`, so touching endpoints are allowed. An open sleep counts as `[started_at, +∞)`. Each child has at most one open sleep, and `ended_at > started_at`.
  - **Single check:** `sleep/domain.py::overlaps()` is the only overlap test. Every write path checks the final interval once, after locking the child row (`SELECT … FOR UPDATE`).
  - **Backstop:** the migration adds `EXCLUDE USING gist (child_id WITH =, tstzrange(started_at, coalesce(ended_at, 'infinity'), '[)') WITH &&)` (btree_gist).
  - **Errors:** a violation returns 409 `sleep_overlap` with an optional `details.conflict {id, started_at, ended_at}`. `ended_at ≤ started_at` returns 422 `sleep_end_before_start`.
  - **Quality:** NOT NULL, default `not_rated`.
  - **Duration:** derived on read, floored to whole minutes, and never stored.

### AD-9: Entries are immutable, with two exceptions

- **Binds:** FR-4, FR-6, FR-7, FR-12, FR-18
- **Prevents:** Tier 2 in-place editing creeping in, and partial-update ambiguity.
- **Rule:**
  - **Sleep create:** `POST …/sleeps` accepts `started_at`, an optional `ended_at` (a sleep logged after the fact) and an optional `quality`.
  - **Sleep update:** `PATCH …/sleeps/{id}` accepts only `ended_at` (when it is null) and `quality`, applied with `exclude_unset`.
    - An explicit `null` returns 422.
    - `quality` can be patched on open and completed sleeps.
    - Patching `ended_at` on a completed sleep returns 200 if the value is equal and 409 `sleep_already_completed` otherwise.
  - **Meals:** `POST` and `DELETE` only. Correcting an entry means deleting it and logging it again.
  - **Delete:** deleting a missing entry under an owned child returns 204.
  - **Future times:** any `started_at` or `ended_at` more than 5 minutes ahead of the server clock returns 422 `in_future`.

### AD-10: One meal table with one shared create contract

- **Binds:** FR-8…FR-11, FR-13, FR-14
- **Prevents:** the manual form and the AI-draft confirm sending different payloads, three table shapes, or a JSON blob.
- **Rule:**
  - **Table:** `meal_entries` holds `meal_type` (`breastfeeding | bottle | solids`), `started_at NOT NULL` (always the start) and nullable type-specific columns, with one CHECK constraint per type. `meal_items` (solids only) reference `foods`.
  - **Create schemas:** the create body is a discriminated union on `meal_type`:
    - `BreastfeedingCreate {started_at, ended_at | duration_minutes, side?}`. The server normalizes to `ended_at`.
    - `BottleCreate {started_at, amount_ml, bottle_subtype}`.
    - `SolidsCreate {started_at, items[1..]{name, amount?, unit?}}`. `unit` is one of `ml, g, dl, ss, ts, stk`. Items are sent by `name`, never by `food_id`.
  - **Draft schema:** `MealDraft` uses the same field names, all optional, with `time` in place of `started_at`.
  - **Frontend:** one meal form component and one `toCreatePayload()` in `modules/meals` serve both the manual and the draft path. When breastfeeding has no time, the form pre-fills `now − duration`.
  - **Validation paths:** 422 field paths are flattened without the union tag (`items[0].amount`), the same form as the draft's `missing[]`.

### AD-11: One food normalizer, a derived catalog

- **Binds:** FR-11, `meals`, `ai_draft`
- **Prevents:** two normalizers drifting apart, counters drifting after deletes, an upsert that returns no id, and two meanings of "ny".
- **Rule:**
  - **Normalizer:** `core/text.py::normalize_name()` (NFC, trim, casefold, collapse whitespace) is the only normalizer, used by `meals` and `guard`.
  - **Storage:** `foods` are unique on `(user_id, normalized_name)`, and the display name is the first spelling typed. A food is upserted in the meal-create transaction with `ON CONFLICT (user_id, normalized_name) DO UPDATE SET name = foods.name RETURNING id`.
  - **Derived stats (per child, at read time, never stored):**
    - `first_logged_at` = `min(meal_entries.started_at)`.
    - `times_logged` = the number of `meal_items`.
    - `first_for_child` = the item with the minimum `(started_at, meal_entry.id, meal_item.id)`.
    - The catalog "Ny" badge means `first_logged_at` falls inside the current 7-day window.
    - A food with 0 items for the child is hidden from that child's catalog but kept in the table.

### AD-12: The AI Draft can never reach storage on its own

- **Binds:** FR-13, FR-14, SM-C2, `ai_draft`
- **Prevents:** any path that saves an unconfirmed AI Draft, and a refetch overwriting the parent's edits.
- **Rule:**
  - **Route:** `POST /api/children/{child_id}/ai/meal-draft`. Its router resolves the child and passes only the name and nickname, as plain strings, into the stateless `ai_draft` service, which imports no repository and no DB session.
  - **Persistence:** only through `POST …/meals` (AD-10), after the parent's explicit confirm tap. The frontend never auto-submits a draft.
  - **Frontend:** the draft is a `useMutation` whose response seeds local form state once, and it is never cached as a query. Sentence → draft → confirm are steps inside one page (`mat/ny`).

### AD-13: Fixed draft schema and a deterministic guard

- **Binds:** FR-13, FR-15, PRD §6.1
- **Prevents:** invented amounts, foods, times or enum values, an advice path, and the mock and real providers drifting apart.
- **Rule:**
  - **Schema:** providers fill `MealDraft` (AD-10), which has no free-text field. `time` is a local `"HH:MM"` or null.
  - **Guard:** `ai_draft/guard.py` runs on every provider output, the mock included. It uses the shared bokmål lexicon in `ai_draft/lexicon.py` (number words, `halv`, `kvart`, clock phrases such as `klokka N`, `halv N`, `kvart over/på N`, and enum words). It:
    1. keeps a number only if it appears in the lexicon-normalized sentence;
    2. keeps a food name only if it matches a normalized token span, optionally with the definite suffix `-en/-et/-a/-ene` removed;
    3. keeps an enum value (`side`, `bottle_subtype`) only if its lexicon word appears;
    4. keeps `time` only if it matches a clock reading in the sentence. For a 12-hour reading it chooses the most recent past occurrence, judged from the client's local time;
    5. turns vague quantities (`litt`, `noe`) into null and lists every blank field path in `missing[]`;
    6. treats a stated end time ("ferdig klokka …") as missing, because a draft `time` is always a start.
  - **Meal type:** a meal type found in the sentence overrides the hint.
  - **Status:**
    - `ok`: at least one field other than `meal_type` and `time` was filled.
    - `empty`: nothing extracted.
    - `declined`: question or advice input, detected by a fixed lexicon, with nothing extracted. The frontend shows one fixed descriptive bokmål text.
    - `fallback`: provider failure (AD-14).
    - When there is a question and also extracted data, the status is `ok` with `question_ignored: true`.

### AD-14: Provider selection and failure fallback

- **Binds:** FR-16, `ai_draft`
- **Prevents:** a missing key or a provider outage blocking the parent from logging.
- **Rule:**
  - A `DraftProvider` protocol has two implementations:
    - `OpenRouterProvider`: pydantic-ai, `OPENROUTER_MODEL`, provider routing `zdr: true`, `data_collection: "deny"`, `allow_fallbacks: false`. Used when `OPENROUTER_API_KEY` is set.
    - `MockProvider`: deterministic, over `lexicon.py` plus a fixed food list. Used otherwise.
  - A timeout (`AI_TIMEOUT_SECONDS`, default 10) or any provider error returns HTTP 200 with `status: fallback` and an empty draft.
  - `/api/health` reports `ai_mode` (`mock | openrouter`) and the model.

### AD-15: AI data minimization

- **Binds:** FR-13, PRD §6.2
- **Prevents:** personal data leaving the backend.
- **Rule:**
  - The provider receives only:
    - the sentence, with the child's name and nickname replaced by "barnet" (case-insensitive, on word boundaries, including the genitive `-s`);
    - an optional `meal_type` hint;
    - the client's current local time.
  - It never receives a `child_id`, birth date, photo or comment.
  - Sentences and drafts are never logged.

### AD-16: One error envelope and a closed code registry

- **Binds:** all endpoints; PRD §5 error states
- **Prevents:** mixed error shapes, unmapped codes, and bokmål strings in the backend.
- **Rule:**
  - **Envelope:** every non-2xx response is `{"error": {"code", "message", "fields"?, "details"?}}`. `message` is English and meant for debugging.
  - **Registry:** codes come only from this list:
    - `validation_error`, `unauthorized`, `invalid_credentials`, `not_found`, `rate_limited`, `conflict`
    - `sleep_overlap`, `sleep_end_before_start`, `sleep_already_completed`, `in_future`
    - `internal_error` (any unhandled 500)
    - `network_error` (created client-side only)
  - **Frontend:** `frontend/src/lib/errors.ts` maps every code to bokmål. It also has wording for a missing `details` and for an open conflict ("pågår").

### AD-17: The demo seed is safe, regenerated and the only local-time writer

- **Binds:** FR-1, SM-4, SM-5
- **Prevents:** a seed that breaks the domain rules and aborts startup at grading, a stale or empty overview, demo edits persisting, and real data in the seed.
- **Rule:**
  - **Generation:** `seed/demo.py` is the one documented exception to AD-7. It generates in `DEMO_TZ=Europe/Oslo` with a fixed RNG seed, and every generated time is at or before now − 1 min.
  - **Writes:** it writes through `overlaps()` and `normalize_name()` in one transaction.
  - **Reset:** `cli reset-demo` deletes the demo user's children and foods in one transaction (child- and user-owned FKs are `ON DELETE CASCADE`) and regenerates them. Real Accounts are never touched.
  - **Tests:** the generator is run at 00:05, 06:00, 23:55 and on both DST change days, and a test asserts that non-demo rows are untouched.

### AD-18: Configuration and secrets

- **Binds:** FR-16, PRD §6.2
- **Prevents:** undocumented variables, and keys leaking to the browser.
- **Rule:**
  - All configuration comes from the environment through pydantic-settings.
  - `.env.example` at the repo root lists every variable and marks `OPENROUTER_API_KEY` as optional.
  - A missing optional key means mock mode. A missing required secret blocks startup outside local. The backend logs each integration's mode at startup.

### AD-19: `docker compose up` is the grading path

- **Binds:** SM-4, PRD §5 local runnability
- **Prevents:** the grader's setup drifting from the developer's, and a cold start racing the database.
- **Rule:**
  - `docker compose up` works with no `.env`, because the compose file carries local defaults.
  - `db` and `backend` have healthchecks, and later services wait for them with `depends_on: condition: service_healthy`.
  - Only the frontend port is published.
  - The backend entrypoint `python -m app.cli start` runs `alembic upgrade head`, then `reset-demo`, then uvicorn.

### AD-20: Rate limits keyed on identity

- **Binds:** `identity`, `ai_draft`
- **Prevents:** a public demo burning the AI key, and brute-force login. Next rewrites do not add `X-Forwarded-For`, so an IP key would be global or spoofable.
- **Rule:**
  - In-memory buckets (this assumes one backend instance):
    - AI drafts per user. All demo visitors share the demo user's bucket.
    - Login per normalized email, plus a global cap.
    - `/api/auth/demo` under a global cap.
    - `/api/auth/register` (AD-6, added 2026-12-13): 10 attempts per hour per client IP plus 50 per hour globally; every attempt counts. The IP is `X-Real-IP` (Railway's edge overwrites it with the client's address; verified on the deployed app 2026-12-13), else the last `X-Forwarded-For` entry (client-controlled on Railway), else the peer; IPv6 per /64. Locally there is no edge, so the headers are spoofable and only the global cap binds.
  - No other endpoint is limited by IP.
  - The OpenRouter key has a credit cap of 15 USD (set by the user, confirmed 2026-12-13).

### AD-21: No child photo in Tier 1 (retired 2026-12-13)

- **Binds:** FR-2
- **Prevents:** a story building photo upload, storage or serving that was dropped from scope.
- **Rule:** Tier 1 has no photo field, no photo table and no photo endpoint. The avatar is the child's initial on Quiet Lilac. Photo upload is Tier 2.

### AD-22: Required tests run against real Postgres

- **Binds:** PRD §5 test coverage and accessibility, FR-5, FR-15, SM-2
- **Prevents:** overlap tests passing on SQLite while the Postgres-only constraint goes unexercised, and safety test sets existing only on paper.
- **Rule:**
  - **Pure functions:** `overlaps`, `guard`, `lexicon`, `normalize_name` and the seed generator are unit-tested without a DB.
  - **Fixtures:** `backend/tests/fixtures/{sleep_overlap_cases, ai_sentences, ai_ambiguous, ai_guardrail}.json` hold the cross-midnight, touching-endpoint, retry-of-committed-sleep and design draft sentences. They run in the default pytest through guard + MockProvider. `cli ai-eval` reruns them against the real model (opt-in, SM-2).
  - **API tests:** against `TEST_DATABASE_URL`, with a per-test transaction rollback. The concurrency test uses two connections and truncates.
  - **Frontend:**
    - Vitest covers `lib/time.ts`, including cross-midnight and DST.
    - Playwright runs UJ-1…UJ-3 in Mock Mode at 360 px width and asserts no horizontal scroll.
    - The DESIGN.md token-drift test runs on the host or in CI.

### AD-23: shadcn/ui restyled to DESIGN.md

- **Binds:** all UI
- **Prevents:** components drifting from the Dagsrytme design.
- **Rule:**
  - Root `DESIGN.md` (its frontmatter) is the single token source. The tokens are declared once in `globals.css` `@theme`, and the shadcn variables are mapped onto them.
  - A drift test enforces this (AD-22).
  - Pictograms come from `components/pictograms.tsx`, ported from the design generator.

### AD-24: DB session discipline

- **Binds:** all backend services
- **Prevents:** the expired-identity-map / `MissingGreenlet` failure described in technology.md, and constraint errors leaking out as 500s.
- **Rule:**
  - Each request gets one `AsyncSession`. Services never call `rollback()` and then keep using the session.
  - A global handler maps SQLSTATE `23P01` to 409 `sleep_overlap` (without `details`) and `23505` to 409 `conflict`.

### AD-25: Overview read contract

- **Binds:** FR-17, FR-18, the Oversikt/Søvn/Mat tabs and the day view
- **Prevents:** each screen inventing its own window, cache key or shape, and an open sleep appearing twice.
- **Rule:**
  - **Endpoint:** `GET /api/children/{child_id}/overview?from=&to=`. `from` is inclusive and `to` exclusive, both local midnights taken from `sevenDayWindow()`.
  - **Response:** `{open_sleep, last_sleep_ended_at, last_meal_started_at, sleeps[], meals[]}`.
    - `sleeps[]` holds completed sleeps only.
    - `open_sleep` and the two `last_*` fields are returned whatever the window.
    - Each meal item carries `first_for_child` (AD-11).
  - **Client:**
    - All four screens share one query, keyed on the local date and refetched on focus and at midnight.
    - The client sums the server's `duration_minutes` and never recomputes from timestamps.
    - The live timer floors to whole minutes.

### AD-26: Idempotent create

- **Binds:** FR-2 (create child), FR-3, FR-8…FR-14, the "Prøv igjen" path
- **Prevents:** a retried save creating a duplicate, colliding with itself as an overlap, or silently dropping an edit.
- **Rule:**
  - **Client id:** the client generates a UUID `id` at the first submit. It reuses the id only for "Prøv igjen" with an unchanged payload, and drops it on success or after any edit.
  - **Server lookup:** the server looks up `id` before validation, locking or the overlap check.
    - If it exists for the same child, the server returns 200 with the stored entry and ignores the payload.
    - If it exists for another child, the server returns 409 `conflict`.
  - **Children (added 2026-12-13, retro action 7):** the owner takes the place of the child. The same id from the same user returns 200 with the stored child; another user's id is 409 `conflict`. Body validation runs before the lookup, as for sleeps.

### AD-27: Dev and test environment

- **Binds:** all stories, AD-22
- **Prevents:** each story inventing its own way to run, reload or test against the database.
- **Rule:**
  - **Dev setup:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend` publishes db `5432` and backend `8000`, bind-mounts `backend/app` and `backend/alembic` (not all of `backend/`, which would hide the image's `.venv`), and runs `cli dev` (migrate and `reset-demo` once, then uvicorn `--reload`). An override file replaces the earlier "--profile dev", because compose profiles cannot add ports or mounts to an existing service.
  - **Test database:** `db/init` creates `barneloggen_test`, and `TEST_DATABASE_URL` points at it.
  - **Frontend:** `next dev` runs on the host with `API_INTERNAL_URL=http://localhost:8000`.
  - **Test runs:** pytest runs on the host against the dev db. Playwright runs against the default compose stack on `:3000`.

### AD-28: Real-use environment on Railway [ADOPTED]

- **Binds:** PRD §6.2, the author's daily use, deployment
- **Prevents:** real child data living on a laptop compose stack that `reset-demo` and grading also use, and the two Railway services failing to find each other.
- **Rule:**
  - **Project:** one Railway project with the Postgres template and two services built from this repo's Dockerfiles. Each service auto-deploys from `main` with its own watch path.
    - `backend`: root `/backend`, no public domain, `PORT=8000`, uvicorn bound to `--host ::`, healthcheck at `/api/health`.
    - `frontend`: root `/frontend`, public domain, build arg `API_INTERNAL_URL=http://backend.railway.internal:8000`.
  - **Variables:** `APP_ENV=production`, a required `JWT_SECRET`, and `DATABASE_URL=${{Postgres.DATABASE_URL}}`. Config rewrites the URL scheme to `postgresql+asyncpg`.
  - **Real Account:** created in the app at `/registrer` (AD-6, since 2026-12-13), or with `railway ssh` into `backend` running `python -m app.cli create-user`. Local compose holds demo data only.
  - **Backup:** `cli backup` (pg_dump against `DATABASE_PUBLIC_URL`, run from the laptop) is the guaranteed backup, because Hobby-plan volume backups are unconfirmed.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Language | Code, DB and API use the English Glossary terms from PRD §3. All UI copy is bokmål and lives only in the frontend. |
| DB naming | Tables are snake_case plural (`users`, `children`, `sleep_entries`, `meal_entries`, `meal_items`, `foods`). Every entry table has `id`, `child_id`, `started_at`, `created_at`. |
| IDs | UUIDv4, generated server-side unless the client supplies one (AD-26). |
| Enums (string values) | `breastfeeding, bottle, solids` · `calm, restless, not_rated` · `left, right, both` · `expressed_breast_milk, formula` · units `ml, g, dl, ss, ts, stk` |
| API routes | `/api/auth/{login,logout,demo,me}` · `/api/children[/{child_id}]` · `/api/children/{child_id}/{sleeps,meals,foods,overview}` · `/api/children/{child_id}/ai/meal-draft` · `/api/health` · `/api/docs` |
| Frontend routes | `/` redirects to `/oversikt` (or to `/logg-inn` on 401). Others: `(auth)/logg-inn` · `(app)/oversikt` · `(app)/oversikt/[dato]` · `(app)/sovn` · `(app)/sovn/ny` · `(app)/mat` (includes Matkatalog) · `(app)/mat/ny?type=` · `(app)/profil` · `(app)/barn/ny` |
| Fetch transport | `lib/api/client.ts` `apiFetch` is the only caller of `fetch`. It works same-origin, parses the envelope and throws `ApiError(code, details)`. A 401 sends the user to `/logg-inn`, and a network failure becomes `network_error`. |
| Frontend module | `src/modules/<slice>/{api.ts, hooks.ts, components/}`. Query keys are `[slice, child_id, …]`. Every mutation invalidates `overview` and its own slice. |
| Demo seed contents | One fictional child with about 28 days of entries. The last 7 days include at least one first-time food and one day with no entries. No open sleep at reset. |
| Styling details | `--shadow-*` is set to none, there is no `.dark` block, and `tabular-nums` is set on `body`. Lexend comes from `@fontsource-variable/lexend`. `lucide-react` is used only inside shadcn internals. |
| Compose | Postgres 18 volume at `/var/lib/postgresql`. Healthchecks: `pg_isready` for db and `/api/health` for backend. |
| Logging | Log no sentences, child names or entry values. Log only route, status, error code and duration. |
| Migrations | Alembic only. Every schema change ships with a migration in the same change. |
| Builds | `uv sync --locked`, `npm ci`, multi-stage Dockerfiles (python:3.14-slim; node:26-alpine → standalone). `package.json` has `"overrides": {"openapi-typescript": {"typescript": "$typescript"}}`. |

## Stack

| Name | Version |
| --- | --- |
| Python | 3.14 |
| uv | 0.13.x |
| FastAPI | 0.168.0 |
| Uvicorn | 0.56.0 |
| SQLAlchemy (async) | 2.1.10 |
| asyncpg | 0.32.0 |
| Alembic | 1.20.1 |
| Pydantic / pydantic-settings | 2.14.4 / 2.16.4 |
| pydantic-ai-slim[openrouter] | 2.81.0 |
| PyJWT / bcrypt | 2.15.1 / 5.1.0 |
| click | 8.5.1 |
| pytest / pytest-asyncio / httpx | 9.2.0 / 1.5.0 / 0.29.0 |
| PostgreSQL | 18 |
| Node.js | 26 LTS |
| Next.js | 16.5.1 (bump to the 16.5.x security patch after 2026-12-15) |
| React | 19.3.1 |
| TypeScript | 6.0.3 |
| Tailwind CSS | 4.3.5 |
| shadcn (CLI) | 4.24.1 |
| lucide-react | 1.91.0 |
| TanStack Query | 5.108.7 |
| zod | 4.6.7 |
| openapi-typescript | 7.13.0 |
| @fontsource-variable/lexend | 5.3.1 |
| Vitest / Playwright | 5.1.2 / 1.66.0 |
| OpenRouter model | `mistralai/mistral-small-2603` (confirmed by `ai-eval` 2026-12-13: 12/12, 12/12, 11/11 per type; ambiguous 18/18; guardrail 13/13) |

## Structural Seed

```mermaid
flowchart LR
  B[Browser] -->|/ and /api/*| F[frontend · Next.js]
  F -->|rewrite /api/* to API_INTERNAL_URL| BE[backend · FastAPI]
  BE --> DB[(Postgres 18)]
  BE -->|only if OPENROUTER_API_KEY · ZDR| OR[OpenRouter]
  BE -.->|otherwise| MK[MockProvider]
```

```mermaid
flowchart TB
  subgraph local[Local · docker compose · demo only]
    c1[db · healthcheck] --> c2[backend · healthcheck] --> c3[frontend · only published port]
  end
  subgraph dev[Profile dev]
    d1[db :5432] --> d2[backend :8000 · reload] --> d3[next dev on host]
  end
  subgraph deployed[Railway · Real Account + demo]
    r1[(Postgres template)] --> r2[backend · backend.railway.internal:8000] --> r3[frontend · public domain]
  end
```

```mermaid
erDiagram
  USER ||--o{ CHILD : owns
  USER ||--o{ FOOD : owns
  CHILD ||--o{ SLEEP_ENTRY : has
  CHILD ||--o{ MEAL_ENTRY : has
  MEAL_ENTRY ||--o{ MEAL_ITEM : "solids only"
  FOOD ||--o{ MEAL_ITEM : "referenced by"
```

```text
/
  docker-compose.yml   .env.example   README.md   db/init/
  backend/
    pyproject.toml  uv.lock  Dockerfile  alembic/
    app/
      main.py  cli.py  core/{config,db,auth,errors,ratelimit,text}.py
      modules/{identity,children,sleep,meals,ai_draft,overview}/
      seed/demo.py
    tests/{unit,api,fixtures}/
  frontend/
    package.json  Dockerfile  next.config.ts
    src/
      app/              # routes per Consistency Conventions
      modules/{identity,children,sleep,meals,ai_draft,overview}/
      lib/{api/schema.d.ts, api/client.ts, time.ts, errors.ts}
      components/{ui/, pictograms.tsx}
    tests/{unit,e2e}/
```

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1 Sign-in and Demo login | `identity` | AD-5, AD-6, AD-17, AD-20 |
| FR-2 Child profile | `children` | AD-5, AD-21, AD-26 |
| FR-3, FR-4 Start, complete or after-the-fact sleep | `sleep` | AD-7, AD-8, AD-9, AD-26 |
| FR-5 Overlap rejection | `sleep/domain.py` + DB constraint | AD-8, AD-22, AD-24 |
| FR-6 Sleep quality | `sleep` | AD-8, AD-9 |
| FR-7, FR-12, FR-18 Delete | `sleep`, `meals`, overview UI | AD-9 |
| FR-8…FR-10 Meal types | `meals` | AD-10, AD-26 |
| FR-11 Solids and Food Catalog | `meals`, `core/text.py` | AD-10, AD-11 |
| FR-13…FR-15 AI Draft | `ai_draft` | AD-10, AD-12, AD-13, AD-15 |
| FR-16 Mock Mode and fallback | `ai_draft/providers`, config | AD-14, AD-18, AD-19 |
| FR-17 7-Day Overview | `overview` + `lib/time.ts` | AD-7, AD-25 |
| FR-19, FR-20 Diapers (added 2026-12-13, Epic 7 course correction) | `diapers` (same slice shape as `sleep`), overview UI | AD-5, AD-7, AD-9, AD-25, AD-26 |
| PRD §5 error and empty states | all slices | AD-16, AD-26 |
| PRD §5 360 px, WCAG AA | frontend | AD-22, AD-23 |
| PRD §6.2 privacy and deployment | `ai_draft`, `identity`, Railway | AD-5, AD-15, AD-28 |
| Visual design | `frontend/components` | AD-23, DESIGN.md |

## Deferred

- **Multi-child switching UI** (Tier 2): the data model supports several children, and AD-5 fixes the active child until then.
- **Feature flags**: Tier 1 has no optional features. Reintroduce the technology.md `FEATURE_*` pattern when Tier 2 adds one.
- **Object storage, Redis, email, backup service, CSP, IP-based rate limiting beyond signup**: revisit when the deployed instance grows beyond one user (AD-1, AD-20).
- **CI pipeline**: Railway auto-deploys from `main` (AD-28). Tests run locally per AD-27 before each push.
- **Child photo upload** (Tier 2): dropped from Tier 1 on 2026-12-13 (AD-21). The create-child screen is designed as `22-barn-ny`.
- **Tier 2 statistics handling of `not_rated`** (PRD open question 3): Tier 1 has no statistics.
- **Password reset and account management**: there is one Real Account, created by CLI (AD-6).
