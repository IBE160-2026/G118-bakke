# Epic 1 Context: Sign in, demo and the child's profile

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

A grader clones the repo, runs `docker compose up` with no `.env` and no keys, taps "Prøv demo" and lands in an authenticated Barneloggen with the Dagsrytme look, the tab bar and a fictional demo child. The author signs in to a Real Account (created by CLI), adds their child, and can view and edit the profile and log out. The epic also lays the walking skeleton every later epic builds on: the three-service stack, the slice layout, the generated API contract, the error envelope, the design tokens and the shared components. The repo has no application code yet (greenfield). Final deadline 2026-12-15.

## Stories

- Story 1.1: Run the app with one command
- Story 1.2: Dagsrytme look and shared controls
- Story 1.3: Sign in and one-tap demo
- Story 1.4: Add the first child
- Story 1.5: View and edit the child's profile

## Requirements & Constraints

- Zero keys, zero paid accounts, zero network calls to the AI provider for the full local flow. `docker compose up` with no `.env` is the grading path.
- Demo login is one tap, never reaches a Real Account; isolation is server-side (ownership checks, not UI hiding).
- Real child data never appears in source or seed data. Demo data is fictional and regenerated on every start.
- API keys never reach the browser.
- Child profile: name, birth date, optional nickname and comment; no photo in Tier 1. Data model allows several children per account; the UI uses one.
- WCAG AA contrast, tap targets ≥ 44×44 px, no horizontal page scroll at 360 px. All UI copy is sentence-case Norwegian bokmål; code, DB and API use English glossary terms.
- Every feature has a visible empty state and a visible error state.

## Technical Decisions

- **Services:** exactly three — `db` (Postgres 18), `backend` (FastAPI, Python 3.14, uv), `frontend` (Next.js 16.5 App Router, React 19, TS 6, Tailwind 4, shadcn/ui, TanStack Query). No Caddy, Redis, object storage, email, CSP, feature flags.
- **Single origin:** browser calls only relative `/api/*`; `next.config.ts` (`output: "standalone"`) rewrites to `${API_INTERNAL_URL}/api/:path*` (Docker build arg, default `http://backend:8000`). No CORS, no `NEXT_PUBLIC_*`. Server components never fetch API data; all data via TanStack Query on the client. FastAPI docs at `/api/docs`, `/api/openapi.json`.
- **Layout:** backend `app/{main.py, cli.py, core/{config,db,auth,errors,ratelimit,text}.py, modules/<slice>/{router,service,repository,models,domain}.py, seed/demo.py}`, `tests/{unit,api,fixtures}`; frontend `src/{app, modules/<slice>/{api.ts,hooks.ts,components/}, lib/{api/schema.d.ts, api/client.ts, time.ts, errors.ts}, components/{ui/, pictograms.tsx}}`. Slices: `identity`, `children` (later `sleep`, `meals`, `ai_draft`, `overview`). Create files only when a story needs them.
- **Contract:** Pydantic schemas are the source; `openapi-typescript` generates the committed `schema.d.ts`; no hand-written API types; snake_case JSON end to end.
- **Errors:** every non-2xx is `{"error": {"code", "message", "fields"?, "details"?}}`, English message. Closed code registry: `validation_error, unauthorized, invalid_credentials, not_found, rate_limited, conflict, sleep_overlap, sleep_end_before_start, sleep_already_completed, in_future, internal_error` + client-only `network_error`. `lib/errors.ts` maps all to bokmål. `apiFetch` is the only `fetch` caller; throws `ApiError(code, details)`; 401 → `/logg-inn`.
- **DB:** async SQLAlchemy 2.1 + asyncpg, one `AsyncSession` per request, Alembic only (migration ships with every schema change). UUIDv4 ids. Global handler maps SQLSTATE `23505` → 409 `conflict`.
- **Auth:** email + bcrypt password → HS256 JWT in httpOnly cookie `bl_session` (SameSite=Lax, Secure outside `APP_ENV=local`, lifetime `ACCESS_TOKEN_EXPIRE_MINUTES`, default 43 200). `/api/auth/{login,logout,demo,me}`; `me` returns `is_demo`. No registration endpoint; `cli create-user`. Backend refuses to start outside local with empty/default `JWT_SECRET`. Demo account is an ordinary user with `is_demo = true`.
- **Ownership:** child-scoped routes nested under `/api/children/{child_id}/…`, resolved through `core/auth.py::require_owned_child` (404 when not owned). Frontend active child = earliest-created from `GET /api/children`, only via `useActiveChild()`; no child → `/barn/ny`.
- **Rate limits:** in-memory, identity-keyed: login per normalized email + global cap; `/api/auth/demo` global cap; no IP limiting.
- **Config:** pydantic-settings; `.env.example` lists every variable, `OPENROUTER_API_KEY` optional (absent = Mock Mode). Startup logs each integration's mode.
- **Compose:** works with no `.env`; healthchecks (`pg_isready`, `/api/health`) with `depends_on: service_healthy`; only frontend port published; backend entrypoint `python -m app.cli start` = `alembic upgrade head` → `reset-demo` → uvicorn. Postgres volume at `/var/lib/postgresql`. Dev setup (`docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend`): db `5432` + backend `8000` published, `backend/app` and `backend/alembic` bind-mounted, `cli dev` (migrate, reset-demo, uvicorn `--reload`); `db/init` creates `barneloggen_test`; pytest on host against `TEST_DATABASE_URL` with per-test rollback; `next dev` on host with `API_INTERNAL_URL=http://localhost:8000`.
- **Builds:** `uv sync --locked`, `npm ci`, multi-stage Dockerfiles (`python:3.14-slim`; `node:26-alpine` → standalone). `package.json` override `{"openapi-typescript": {"typescript": "$typescript"}}`.
- **Logging:** only route, status, error code, duration; never bodies, names or values.
- **Demo seed:** `seed/demo.py` via `cli reset-demo`: deletes the demo user's children and foods (FK cascade) and regenerates them through services in one transaction, in `DEMO_TZ=Europe/Oslo` with a fixed RNG seed; never touches Real Accounts.

## UX & Interaction Patterns

- Root `DESIGN.md` frontmatter is the single token source; tokens declared once in `globals.css` `@theme`, shadcn variables mapped onto them; no shadows, no `.dark`, `tabular-nums` on body, Lexend via `@fontsource-variable/lexend`. A token-drift test guards it.
- Rules: role colours only for the four roles; one navy primary per screen; control boundaries in Control Edge `#7d7699`; dashed = provisional only; flat tonal depth.
- Shell: single column, 16 px gutter, 24 px inset; from 640 px viewport the column centres at ≤ 640 px with form content in a ≤ 480 px block. 70 px tab bar (Oversikt, Søvn, Mat, Profil), hidden on `logg-inn` and `barn/ny`. Visible 2 px navy focus ring.
- Screens: Logg inn (01, 18: wordmark, "Logg inn", "Prøv demo", error banner "Feil e-post eller passord"); Legg til barnet (22–25: live preview card, always-enabled "Lagre og start", validation on tap, save-error banner + "Prøv igjen", "Feil konto? Logg ut"); Profil (09: profile card with initial avatar, age in months, Demo badge, fields, "Lagre endringer", "Logg ut" text link). Screen SVGs live in `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/dagsrytme/`.

## Cross-Story Dependencies

- 1.1 provides the stack, error envelope, `apiFetch`, `lib/errors.ts`, config and test harness used by every later story.
- 1.2 provides tokens, pictograms and shared components used by 1.3–1.5 and all later UI.
- 1.3 creates `users`, sessions and the demo user; 1.4 adds `children`, ownership checks, `useActiveChild()` and the demo child; 1.5 edits the child.
- Epics 2–5 extend the demo seed, the overview endpoint and the `(app)` shell built here; Epic 6 deploys the same Dockerfiles to Railway.
