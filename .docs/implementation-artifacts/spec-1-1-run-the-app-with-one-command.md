---
title: 'Story 1.1: Run the app with one command'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '72de0692e0f1bca698b30c6dbe04b4fee7034cc7'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-1-context.md'
  - '{project-root}/.docs/planning-artifacts/architecture/architecture-G118-bakke-2026-12-12/ARCHITECTURE-SPINE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The repo has no application code. A grader must be able to clone it and run Barneloggen with `docker compose up`, with no `.env`, key or paid account, and every later story needs a working skeleton to build on.

**Approach:** Scaffold the three-service stack (Postgres 18, FastAPI backend, Next.js frontend) per the Architecture Spine Structural Seed, with health, single-origin rewrites, the error envelope, the fetch transport and bokmål error map, the generated API contract, config and `.env.example`, a dev setup and a test harness. No product features yet.

## Boundaries & Constraints

**Always:**
- Exactly three services; only the frontend port (3000) is published by `docker compose up`; compose works with no `.env` (inline `${VAR:-default}` defaults).
- Browser talks only to relative `/api/*`; Next rewrites to `${API_INTERNAL_URL}` (build arg, default `http://backend:8000`; `http://localhost:8000` under `next dev`). No CORS middleware, no `NEXT_PUBLIC_*`.
- Every non-2xx body is `{"error": {"code", "message", "fields"?, "details"?}}`; codes from the AD-16 registry plus `internal_error` (see Design Notes). `fields` maps flattened paths (`items[0].amount`) to English messages.
- `apiFetch` is the only `fetch` caller. Error-envelope and code types come from generated `schema.d.ts`, never hand-written.
- Request logs hold only method, route template, status, error code and duration.
- Pin versions from the spine Stack table; `uv sync --locked`, `npm ci`, multi-stage Dockerfiles.

**Never:**
- No tables, auth, Tailwind, shadcn, fonts or design tokens (Stories 1.2–1.3). No Caddy, Redis or extra services.
- No secrets in the repo; `.env` stays git-ignored.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Health | `GET :3000/api/health` | 200 `{status:"ok", ai_mode:"mock", model:null}` | N/A |
| Unknown route | `GET /api/nope` | 404 `{"error":{"code":"not_found",...}}` | envelope |
| Bad body | POST with invalid JSON field | 422 `validation_error`, `fields` with flattened paths | envelope |
| Unhandled exception | handler raises | 500 `internal_error`, no stack trace in body | logged with code only |
| DB unique violation | IntegrityError SQLSTATE 23505 | 409 `conflict` | envelope |
| Key set | `OPENROUTER_API_KEY` present | health `ai_mode:"openrouter"`, `model` = `OPENROUTER_MODEL` | N/A |
| Railway-style URL | `DATABASE_URL=postgresql://…` or `postgres://…` | rewritten to `postgresql+asyncpg://…` | N/A |
| Network failure (client) | fetch rejects | `ApiError(code:"network_error")` | caller shows bokmål text |
| 401 (client) | any API 401 | redirect to `/logg-inn`, then throw | N/A |

</frozen-after-approval>

## Code Map

Greenfield: only `README.md`, `.gitignore` (already ignores `.env`, `node_modules`, `.venv`, `.next`), docs and design exist. Toolchain verified on the dev machine: uv 0.12 (Python 3.14.7 available), Node 26.7, Docker 29.8 / Compose v5.5. All pinned spine versions resolve on PyPI/npm.

- `README.md` -- keep header and members; add a short "Kjør lokalt" section.
- `.docs/planning-artifacts/architecture/.../ARCHITECTURE-SPINE.md` -- AD-16 registry gets `internal_error` (one-line amendment, record in its `.memlog.md`); AD-27 dev command updated to the override file.

## Tasks & Acceptance

**Execution:**
- [x] `docker-compose.yml` -- `db` (postgres:18, volume at `/var/lib/postgresql`, `pg_isready` healthcheck, `./db/init` mounted), `backend` (build `./backend`, env defaults, python-urllib healthcheck on `/api/health`, depends_on db healthy), `frontend` (build `./frontend` with arg `API_INTERNAL_URL`, port 3000, depends_on backend healthy) -- grading path.
- [x] `docker-compose.dev.yml` -- override: publish db `5432` and backend `8000`, bind-mount `./backend/app`, command `python -m app.cli dev` -- dev setup (see Design Notes).
- [x] `db/init/01-test-db.sql` -- `CREATE DATABASE barneloggen_test;`.
- [x] `.env.example` -- every variable with comment; `OPENROUTER_API_KEY` optional = Mock Mode.
- [x] `backend/pyproject.toml`, `uv.lock`, `.python-version`, `Dockerfile`, `.dockerignore` -- pinned deps, dev group (pytest, pytest-asyncio, httpx), multi-stage `python:3.14-slim`, entrypoint `python -m app.cli start`.
- [x] `backend/app/core/config.py` -- pydantic-settings `Settings` (app_env, database_url + scheme rewrite, test_database_url, jwt_secret, access_token_expire_minutes, openrouter_api_key/model, ai_timeout_seconds, demo_tz, host, port), `ai_mode`.
- [x] `backend/app/core/db.py` -- async engine, sessionmaker, `Base`, `get_session` (one session per request).
- [x] `backend/app/core/errors.py` -- `ErrorCode` enum, `ApiError`, Pydantic `ErrorEnvelope`, handlers (ApiError, validation → flattened fields, HTTP 401/404/405/409/429 mapping, IntegrityError 23505→conflict / 23P01→sleep_overlap, catch-all 500), `flatten_loc()`.
- [x] `backend/app/main.py` -- `create_app()`: docs `/api/docs`, openapi `/api/openapi.json`, redoc off, envelope registered as default error response, health route, logging middleware.
- [x] `backend/app/modules/health/router.py` -- `GET /api/health`.
- [x] `backend/app/cli.py` -- click group: `start` (alembic upgrade head → reset-demo → uvicorn), `dev` (same, uvicorn reload), `reset-demo`; startup logs `ai_mode`.
- [x] `backend/app/seed/demo.py` -- `reset_demo()` no-op until a demo user exists (Story 1.3).
- [x] `backend/alembic.ini`, `backend/alembic/env.py`, `script.py.mako`, `versions/` -- async env on `Base.metadata`.
- [x] `backend/tests/conftest.py`, `tests/api/test_health_and_errors.py`, `tests/api/test_db_smoke.py`, `tests/unit/test_config.py` -- rollback-per-test session on `TEST_DATABASE_URL`, ASGI client; cover the I/O matrix rows.
- [x] `frontend/package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `Dockerfile`, `.dockerignore`, `vitest.config.ts` -- pinned deps incl. TanStack Query, openapi-typescript override; scripts `dev`, `build`, `start`, `typecheck`, `test`, `gen:api`.
- [x] `frontend/scripts/gen-api.mjs` -- write `src/lib/api/schema.d.ts` from `${API_INTERNAL_URL:-http://localhost:8000}/api/openapi.json`.
- [x] `frontend/src/lib/api/schema.d.ts` -- generated, committed.
- [x] `frontend/src/lib/api/client.ts` -- `apiFetch`, `ApiError`.
- [x] `frontend/src/lib/errors.ts` -- bokmål map for every code (exhaustive over generated `ErrorCode` + `network_error`), `sleepOverlapMessage()` for detailed / generic / open ("pågår") wording.
- [x] `frontend/src/app/{layout.tsx, page.tsx, providers.tsx}` -- `lang="nb"`, QueryClientProvider, placeholder "Barneloggen" page.
- [x] `frontend/tests/unit/{client.test.ts, errors.test.ts}` -- envelope parsing, network_error, 401 redirect, every code mapped.
- [x] `README.md` -- quickstart and dev commands.

**Acceptance Criteria:**
- Given a fresh clone with no `.env`, when `docker compose up --build` runs, then db → backend → frontend start in healthcheck order and `http://localhost:3000` serves the placeholder page.
- Given the running stack, when `/api/docs` and `/api/openapi.json` are requested on `:3000`, then they load through the rewrite; and `grep -r "NEXT_PUBLIC_\|CORSMiddleware"` over `frontend/src backend/app` finds nothing.
- Given the dev override, when `uv run pytest` and `npm test` run on the host, then all tests pass against `barneloggen_test`.
- Given a backend schema change, when `npm run gen:api` runs, then `schema.d.ts` regenerates deterministically.

## Design Notes

- **Dev setup deviation (AD-27):** Compose profiles cannot add ports or mounts to an existing service, so "`--profile dev`" becomes `docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend` with the same behaviour (5432 and 8000 published, bind mount, `cli dev`). The frontend runs with `next dev` on the host.
- **`internal_error`:** AD-16's registry has no code for an unhandled 500, yet every non-2xx must carry a registry code. Add `internal_error` rather than misuse another code.
- **Host binding:** `HOST` default `0.0.0.0`; Railway sets `HOST=::` (AD-28) since `::` can fail where container IPv6 is disabled.

## Verification

**Commands:**
- `cd backend && uv run pytest` -- expected: all pass (dev db up via override).
- `cd frontend && npm run typecheck && npm test && npm run build` -- expected: success.
- `docker compose up --build -d` then `curl -s localhost:3000/api/health` -- expected: `{"status":"ok","ai_mode":"mock",...}`; `curl -s localhost:3000/api/nope` -- 404 envelope; `docker compose ps` shows only 3000 published.

## Implementation Notes

- Implemented inline (no subagent). Baseline `72de0692e0f1bca698b30c6dbe04b4fee7034cc7`.
- Backend: `app/core/{config,db,errors,logging}.py`, `app/main.py`, `app/modules/health/router.py`, `app/cli.py` (`start`, `dev`, `reset-demo`), `app/seed/demo.py` (no-op), async Alembic with an empty `versions/`. `core/logging.py` is new beside the spine's core list: pure-ASGI middleware logging method, route template, status, code and duration; `/api/health` 2xx logs at DEBUG so healthchecks do not flood the log; uvicorn access log off.
- `ErrorEnvelope` is the app-wide `default` response, so `ErrorEnvelope`/`ErrorCode` land in `schema.d.ts` and FastAPI's own `HTTPValidationError` is never documented. 405 maps to `not_found`.
- `cli._migrate` sets `configure_logger=False`, otherwise `alembic.ini` silenced the app's INFO logs (found when the reset-demo line was missing).
- Settings read the repo-root `.env` then the cwd `.env`; compose builds its own `DATABASE_URL` from `POSTGRES_*` so a host-oriented `.env` cannot point the container at localhost.
- Frontend: hand-written `package.json` (no create-next-app); `next.config.ts` defaults the rewrite to `localhost:8000` under `next dev`. Next 16.5 `next dev` writes `frontend/AGENTS.md` itself (agent hints; it says it re-creates on removal), so it is committed. Tailwind, shadcn and fonts left for Story 1.2.
- Spine amended: AD-16 adds `internal_error`; AD-27 dev setup is the override file (memlog entry added); epics AR8/AR28 and Story 1.1 ACs updated to match.
- Verified: pytest 17 passed (host, `barneloggen_test`); Vitest 9 passed; `tsc --noEmit` and `next build` clean; fresh-volume `docker compose up --build` with no `.env`: health `{"status":"ok","ai_mode":"mock","model":null}`, `/api/nope` 404 envelope, `/api/docs` and `/api/openapi.json` 200 via :3000, only 3000 published; dev override serves :8000 with reload; `next dev` on host rewrites to it; `gen:api` byte-identical on rerun; no `NEXT_PUBLIC_`/`CORSMiddleware` in sources.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter, Edge Case Hunter, Verification Gap). No intent_gap or bad_spec; patches applied inline.

| # | Finding | Verdict | Evidence / route |
|---|---------|---------|------------------|
| 1 | Unhandled exceptions re-raised to uvicorn, traceback may log SQL params (BH, ECH) | medium | Starlette ServerErrorMiddleware re-raises; patch: RequestLogMiddleware answers with the envelope and logs the exception type only; test added |
| 2 | `cli dev` reload worker never runs `configure_logging`, INFO request logs lost (ECH) | medium | reload spawns a fresh process; patch: `create_app` calls idempotent `configure_logging`; verified in dev logs |
| 3 | Windows bind mount may not deliver file events, reload never fires (ECH) | low | patch: `WATCHFILES_FORCE_POLLING=true`; verified reload on edit |
| 4 | Request-log privacy rule untested (VG) | medium | no caplog test existed; patch: `tests/api/test_request_logging.py` |
| 5 | `ApiError` path and details passthrough untested (VG) | medium | patch: route + test |
| 6 | Committed `schema.d.ts` can drift from backend `ErrorCode` (VG) | medium | patch: `tests/unit/test_schema_sync.py` |
| 7 | Non-envelope error fallback in `apiFetch` untested; reversed mapping claimed (BH, VG) | low | mapping intended (5xx proxy failure → network_error); patch: tests for 502, 404, non-JSON 2xx |
| 8 | 23P01 and other IntegrityError branches untested; 23503 FK race → 500 (VG, ECH) | low | patch: 23503 → 409 conflict; parametrized test over 23P01/23505/23503/23502 |
| 9 | Malformed JSON yields field path `[17]` (ECH) | low | patch: json_invalid / index-only paths → `body`; test |
| 10 | 403 maps to validation_error (ECH) | low | patch: 403 → unauthorized; test |
| 11 | Whitespace-only `OPENROUTER_API_KEY` selects openrouter (ECH) | low | patch: strip; test |
| 12 | Health test depends on developer's root `.env` (VG, ECH) | low | patch: tests use `Settings(_env_file=None)` |
| 13 | Rollback test order-dependent (BH, VG) | low | patch: single self-contained test |
| 14 | 2xx non-JSON returned as null T; FormData gets JSON content-type (ECH) | low | patch: throw internal_error; content-type only for string bodies; tests |
| 15 | QueryClient retries 4xx (ECH) | low | patch: retry predicate skips 4xx |
| 16 | Empty or trailing-slash `API_INTERNAL_URL` breaks rewrite / gen-api (ECH) | low | patch: `||` default and trailing-slash strip |
| 17 | README dev block `cd` chaining; test DB only on fresh volume (BH, ECH) | low | patch: subshells, root note, `down -v` note |
| 18 | Dev bind-mount differs from documented "backend/" (BH, ECH) | low | mounting all of backend/ would hide the image `.venv`; patch: spine AD-27 and epics wording, comment in compose |
| 19 | Engine never disposed; commit ownership unclear (BH, ECH) | low | patch: lifespan `dispose_engine`; `get_session` docstring states services commit |
| 20 | `JWT_SECRET` startup guard missing (BH, ECH) | medium | real, but auth is excluded by this story's Never list and the guard is a Story 1.3 AC; rejected as out of scope here |
| 21 | Lock files missing from diff (BH) | false | excluded from the review diff on purpose; both files exist and are committed |
| 22 | Base images not fully pinned (BH) | low | tags match spine Stack majors (`postgres:18`, `python:3.14`, `node:26`, uv `0.13`); rejected, digest pinning adds churn |
| 23 | sprint-status says in-progress while spec is in-review (BH) | false | the workflow moves sprint status to review at step 5 |
| 24 | `/api/health` does not check the DB (BH) | low | startup waits on db health; no reachable user harm shown; rejected |
| 25 | Special characters in `POSTGRES_PASSWORD` break the URL (ECH) | low | unlikely for a local default; rejected |
| 26 | Path without leading slash goes to `/apihealth` (ECH) | false | fails loudly as 404 on first use; not a silent defect |
| 27 | Grading path only verified by hand (VG) | medium | defer: Playwright against compose is Story 6.1 |
