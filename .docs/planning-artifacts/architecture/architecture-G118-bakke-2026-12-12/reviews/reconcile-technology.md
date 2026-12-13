---
review: reconcile-technology
target: ARCHITECTURE-SPINE.md (Barneloggen, draft 2026-12-12)
against: .docs/planning-artifacts/architecture/technology.md (pytagoras-website-v2, user's stated MVP preference)
date: 2026-12-12
mode: read-only (spine not edited)
---

# Reconciliation: spine vs. technology.md

## Verdict

**The trim is sound.** The spine keeps the core of technology.md: FastAPI with async SQLAlchemy, Alembic, Pydantic and uv on the backend; Next.js 16 App Router with Tailwind v4, shadcn, TanStack Query and zod on the frontend; vertical slices mirrored front to back; a single origin with relative `/api` and no CORS; HS256 cookie JWT with bcrypt; refusing to start on a default `JWT_SECRET`; per-IP rate limits; pydantic-ai on OpenRouter with a mock fallback; no secrets in `NEXT_PUBLIC_*`; Docker Compose locally and Railway as an option. AD-1 names the platform services it drops, and AD-22 names the aiosqlite deviation. Both are justified for a solo, one-week, zero-key course MVP.

There are two gaps:

1. **Some changes are not declared.** These are Postgres 16 to 18, Python 3.12 to 3.13, Node 22 to 24, TypeScript 5 to 6, `seed_if_empty` to wipe-and-regenerate, Alembic `preDeployCommand` to the container start command, and `/docs` plus `/openapi.json` losing their proxy route.
2. **Some technology.md patterns were lost without comment**, and they still matter at MVP scale. In order of risk:
   - the rule against calling `rollback()` on the shared session
   - per-IP rate limiting, which silently becomes global behind the Next rewrite proxy
   - compose healthchecks and startup ordering
   - the build-time nature of Next config (rewrites)
   - `uv --locked` and multi-stage/standalone Docker
   - the mock-fallback principle as a *general* convention, not an AI-only rule

None of these change a decision. All of them can be fixed by adding to AD-1, AD-19, AD-20 and AD-22 and adding three rows to Consistency Conventions.

---

## 1. Kept (faithful to technology.md)

| technology.md choice / pattern | Spine | Note |
| --- | --- | --- |
| FastAPI + Uvicorn, SQLAlchemy 2 async + asyncpg, Alembic, Pydantic 2 + pydantic-settings | Stack, AD-18 | Kept as is. |
| uv + `uv.lock` | Stack, seed tree | Kept, but `--locked` is not stated (see §4.5). |
| PyJWT + bcrypt, HS256 app JWT signed with `JWT_SECRET` | AD-6 | Kept, and the cookie is now specified more tightly (httpOnly, SameSite=Lax, Secure outside local). |
| Refuse to start when not local and `JWT_SECRET` is empty or the default | AD-6 | Kept verbatim. |
| `APP_ENV` drives startup guards | AD-6 | Kept. |
| Per-IP rate limiting on auth and AI routes | AD-20 | Kept, but it breaks behind the Next proxy (see §4.2). |
| pydantic-ai → OpenRouter, mock reply when key is empty | AD-14 | Kept and improved: a `DraftProvider` protocol, ZDR routing, a timeout that falls back. |
| Single origin, relative `/api`, no CORS in the normal path | AD-2 | Kept. The mechanism changed (see §3). |
| Never put secrets in `NEXT_PUBLIC_*` | AD-18 | Kept. |
| Vertical slices in `app/modules/<slice>/`, with the frontend `modules/<slice>/` mirroring them | Paradigm, conventions | Kept. `types.ts` is replaced by generated `schema.d.ts` (AD-4), which is better. `pages/` is dropped because routes live in App Router `app/`, which is fine. |
| Frontend `lib/` fetch transport | Paradigm, `lib/api/client.ts` | Kept in name, but its behaviour is not specified (see §4.8). |
| `INSERT … ON CONFLICT DO NOTHING` | AD-11 | Kept, but only for foods. The general reason for it (never rollback the shared session) is lost (see §4.1). |
| Seeding at startup, demo account | AD-17 | Changed in semantics (see §3). |
| Next.js 16 App Router, React 19, Tailwind v4, shadcn/ui, TanStack Query v5, zod | Stack, AD-23 | Kept. |
| Vitest + Playwright | AD-22 | Kept. |
| pytest, pytest-asyncio, httpx | AD-22 | Kept. |
| Docker Compose locally | AD-19 | Kept. The `pyt` CLI wrapper is dropped, which is fine. |
| Railway Dockerfile services | Structural Seed (optional bonus) | Kept as optional, which is justified. |
| `.env.example` with every variable listed | AD-18 | Kept. |
| click CLI (`app.cli`) | `cli.py` in the seed | Kept implicitly, but click (or typer) is missing from the Stack table. |
| `FEATURE_*` flags | Deferred | Explicitly deferred with a reintroduction trigger. Good. |

## 2. Dropped — justified for the MVP

All of these are named in AD-1 or are implied by the scope. None loses a pattern Barneloggen needs in Tier 1.

| Dropped | Why it is fine |
| --- | --- |
| Caddy proxy | Replaced by Next rewrites (see §3). One container fewer and no TLS-internal certificates to trust locally. |
| Redis cache | There is no catalog projection to cache. Data volume is tiny. |
| Supabase Storage + `supabase` client, bucket-creation rules | One optional photo per child. Replaced by bytea (AD-21). |
| Stripe, Vipps, Resend, Fiken, WeasyPrint, Jinja2 | No commerce, email or receipts in scope. |
| Ed25519 capability tokens, JWKS, `cryptography`, content service, cross-services, video | There is no service split. |
| Supabase JWT acceptance (`SUPABASE_JWT_SECRET`) and auto-provisioning | No hosted auth. The Real Account comes from the CLI (AD-6). |
| `ADMIN_EMAILS` / admin role | There is no admin surface (AD-5). Dropping it narrows the attack surface. |
| `CORS_ORIGINS`, `FRONTEND_URL` | Single origin means no CORS. No email or checkout redirects need `FRONTEND_URL`. |
| Backup cron, watchdog, Cloudflare worker, cutover modes, `proxy.ts` | Operations for a production shop. Deferred with a trigger ("a deployed instance with real users"). |
| Plugin system | Not needed. |
| TipTap, Univer, ace, KaTeX, markdown stack, dnd-kit, Recharts, qrcode, fflate | No rich content. The week view is custom per DESIGN.md. |
| DOMPurify | React escapes output and no user HTML is rendered. Not needed. |
| `geist` font, `next-themes` | Replaced by self-hosted Lexend and light-only (AD-23, DESIGN.md). |
| pytest-xdist | The suite is small. Parallel runs against one real Postgres would need a database per worker, which is not worth it. |
| `NEXT_PUBLIC_DEV_AUTOLOGIN` / `DEV_PREFILL_*` | Demo login (AD-6) covers this. |

**Small silent drop worth one line:** technology.md sets a **CSP in `next.config.ts`**. It is not essential for the MVP, but a baseline `headers()` block costs about 10 lines: `default-src 'self'`, `img-src 'self' blob: data:`, `frame-ancestors 'none'`, plus `X-Content-Type-Options: nosniff`. Because the photo is uploaded, serve it with `X-Content-Type-Options: nosniff` and the stored, validated MIME type in any case. **Suggest:** add the CSP to the Deferred list, or add a one-line convention. Do not leave it unmentioned.

## 3. Changed — judged

| Change | Stated in spine? | Judgement |
| --- | --- | --- |
| **Caddy → Next.js rewrites** (AD-2) | Yes (memlog; AD-2 says "single origin" but not "instead of Caddy") | **Justified.** It has three consequences the spine should state: (a) the rate-limit client IP (§4.2), (b) the rewrite destination is resolved at `next build` (§4.4), and (c) Caddy also routed `/docs` and `/openapi.json`. With only `/api/*` rewritten, FastAPI's default `/docs` and `/openapi.json` cannot be reached through the frontend. **Fix:** in the FastAPI constructor, set `openapi_url="/api/openapi.json"` and `docs_url="/api/docs"`, then point `openapi-typescript` at that URL. |
| **aiosqlite → real Postgres in tests** (AD-22) | Yes, explicitly | **Justified and correct.** `EXCLUDE USING gist`, `SELECT … FOR UPDATE` and `tstzrange` do not exist in SQLite, so FR-5 would be tested falsely. What it loses is technology.md's *isolation per test* (a fresh in-memory DB each time). AD-22 says "against the compose Postgres" but not how tests stay isolated, nor how they avoid wiping the demo or Real Account (§4.6). |
| **Postgres 16 → 18** | Stack only, not as a deviation | **Justified** for a greenfield project. The spine should still state it. Two notes: (a) the `postgres:18` image moved `PGDATA` to `/var/lib/postgresql/18/docker` and the volume to `/var/lib/postgresql`. Mounting a named volume at the old `/var/lib/postgresql/data` path fails, so compose must mount `/var/lib/postgresql`. (b) For the Railway/Supabase bonus, the hosted Postgres may be 16 or 17. Keep the schema 16-compatible: `btree_gist`, `gen_random_uuid()` or app-side UUIDv4, and no PG18-only features. Use Supabase's *session* pooler (port 5432), not the transaction pooler, because asyncpg's prepared statements break under transaction pooling. |
| **Python 3.12 → 3.13** | Stack only | **Justified.** technology.md requires ≥ 3.11 and every pinned library supports 3.13. **State:** `requires-python = ">=3.13,<3.14"` and the `python:3.13-slim` base image. |
| **Node 22 → 24 LTS, TypeScript 5 → 6** | Stack; the TypeScript reason is in the memlog | **Justified** (Node 24 is the active LTS; TS 7 is incompatible with Next's type check). Add one line to the spine. |
| **Supabase Storage → bytea** (AD-21) | Yes, [ASSUMPTION] | **Justified.** One small optional image does not warrant object storage. Missing: **validate by magic bytes, not by `Content-Type`**, cap the size *before* reading the whole body, and return `Cache-Control: private, max-age=…` (the photo is personal data behind auth). Pillow was dropped from the stack, which is fine if no re-encoding is done. Note that EXIF metadata (GPS) is then stored and served as is. Either strip it client-side through canvas re-encode, or accept and document it as an [ASSUMPTION]. |
| **`seed_if_empty` (local/dev/test/ci only) → wipe and regenerate the demo on every start, in every env** (AD-17) | Partly. AD-17 states the new behaviour but not that it departs from technology.md | **Justified:** the deployed bonus needs the demo for grading, and freshness relative to now matters for the 7-day view. Two risks to state: (a) **where it runs.** AD-19 runs it as a container step before uvicorn, but AD-17 says "on every backend start". If a builder puts it in the FastAPI `lifespan`, then `uvicorn --reload` in dev wipes the demo on every file save, and multiple workers race. **Fix:** make it a CLI step only (`python -m app.cli reset-demo`) and never a lifespan hook. (b) Keep the technology.md split: *ensure the demo user exists* (upsert, the `seed_if_empty` style) and *regenerate its data* (delete by `user_id`, then insert) in one transaction. |
| **Alembic as Railway `preDeployCommand` → run inside the container start command** (AD-19) | Partly | **Justified** for compose (one command, zero setup). For Railway it is acceptable with one replica. **Fix:** route both through one entrypoint, `python -m app.cli start` (upgrade → reset-demo → exec uvicorn), with `python -m app.cli schema upgrade` available on its own. A Railway `preDeployCommand` can then call the same code later without drift. |
| **Railway: kept, but optional** | Yes | **Justified.** watchPatterns, overlap and draining, the healthcheck path and the `production` deploy branch are deferred under "CI pipeline and deploy trigger branch". Good. |

## 4. Lost or under-specified patterns worth adding as conventions

### 4.1 Never `rollback()` the shared request session (HIGH)

technology.md calls this out because it causes `MissingGreenlet`: rollback expires the identity map, and async lazy-loads then fail. The spine keeps only the symptom fix (`ON CONFLICT DO NOTHING` for foods). It also *adds* a new place where the trap fires. The AD-8 backstop `EXCLUDE` constraint raises `IntegrityError` (SQLSTATE `23P01`, exclusion violation) at flush or commit. A builder who catches it in the service, calls `session.rollback()` and goes on to build a 409 response from ORM objects hits exactly this bug. The same applies to a unique violation on `foods` if `ON CONFLICT` is forgotten.

**Suggested convention row ("DB session"):** One `AsyncSession` per request comes from a `get_session` dependency, created with `expire_on_commit=False`. Services never call `rollback()`. They expect conflicts through domain checks (`overlaps()` under `FOR UPDATE`) and `ON CONFLICT DO NOTHING`. Any `IntegrityError` that still escapes propagates to the global exception handler, which maps `23P01` to 409 `sleep_overlap`, `23505` to 409 `conflict` and `23514` to 422 `validation_error`. The dependency's teardown discards the session.

### 4.2 Rate limit behind the Next rewrite sees one IP (HIGH)

With Caddy removed, every request reaches FastAPI from the **frontend container**. Uvicorn trusts `X-Forwarded-For` only from `127.0.0.1` by default, so `request.client.host` is the Next server's IP for every user. AD-20's "per-IP" limit then becomes one global bucket. Five failed demo logins by one grader would lock out everyone, including the demo button. AD-20's "assumes one backend instance" does not cover this. Next's rewrite proxy forwards `X-Forwarded-For`.

**Suggested addition to AD-20:**
- The limiter key is the client IP taken from `X-Forwarded-For`, through a single helper `core/ratelimit.py::client_ip()`.
- Run uvicorn with `--proxy-headers --forwarded-allow-ips` set to the compose network. The backend has no published port in compose (or only on `127.0.0.1` for dev), so only the frontend can set the header.
- On Railway an extra edge hop appears, so the helper must take the right entry by a fixed trusted hop count, not blindly the leftmost.
- Exempt `POST /api/auth/demo` from the login brute-force bucket, or give it its own, more generous bucket.

### 4.3 Compose healthchecks and startup ordering (HIGH for the grading path)

technology.md has healthchecks (`/api/health`). The spine defines the `/api/health` route but no compose healthchecks. On a grader's first `docker compose up`, Postgres initializes the cluster for several seconds. `alembic upgrade head` then fails with connection refused, and the grading path (AD-19, SM-4) breaks on the first run.

**Suggested addition to AD-19:**
- `db`: healthcheck `pg_isready -U $POSTGRES_USER -d $POSTGRES_DB`.
- `backend`: `depends_on: db: condition: service_healthy`, plus a healthcheck on `GET /api/health` (which runs `SELECT 1`).
- `frontend`: `depends_on: backend: condition: service_healthy`.
- Volume mount for `postgres:18` is `/var/lib/postgresql` (§3).

### 4.4 Next config is build-time: `API_INTERNAL_URL` and `output: standalone` (MEDIUM)

technology.md §6.9 says frontend values "are baked in at *build* – rebuild after a change", and it lists `API_INTERNAL_URL` there. The spine's AD-2 reads `${API_INTERNAL_URL}` in `next.config.ts` rewrites, but rewrites are resolved and serialized at `next build`, including in standalone output. If the variable is only set at runtime (compose `environment:` or Railway service variables), the rewrite points at `undefined`.

**Suggested addition to AD-2/AD-19:**
- `API_INTERNAL_URL` is a Docker **build arg** with default `http://backend:8000`, set in compose `build.args`. On Railway, set it as a build variable, for example `http://backend.railway.internal:8000`.
- `next.config.ts` sets `output: "standalone"`.
- Tier 1 needs no `NEXT_PUBLIC_*` variables at all. State this, so nobody adds `NEXT_PUBLIC_API_URL`.
- The AI timeout of 10 s stays under Next's rewrite proxy timeout. If `AI_TIMEOUT_SECONDS` is raised, also raise `experimental.proxyTimeout`.

### 4.5 Reproducible images: `uv --locked`, `npm ci`, multi-stage (MEDIUM)

technology.md: `uv.lock` with `--locked`, and a multi-stage `node:22-alpine → npm ci → next build → standalone` image. The spine pins versions but not how they are installed, so a builder may write `pip install` or `uv sync` without a lock check, or `npm install`.

**Suggested convention row ("Builds"):**
- Backend Dockerfile is multi-stage: `uv sync --locked --no-dev` in a builder stage, with a slim `python:3.13-slim` runtime that runs as non-root.
- Frontend: `node:24-alpine`, `npm ci`, then `next build`, then copy `.next/standalone` + `.next/static` + `public`.
- Locally and in tests: `uv run --locked …`.
- Lockfiles (`uv.lock`, `package-lock.json`) are committed and changed only together with the manifest.

### 4.6 Test database isolation (MEDIUM)

aiosqlite gave each test a fresh database. AD-22 replaces it with "the compose Postgres" but does not say how tests isolate, or how they avoid destroying the demo or Real Account data in the dev database.

**Suggested addition to AD-22:**
- Tests use a separate database (`barneloggen_test` on the same server, from `TEST_DATABASE_URL`). A session-scoped fixture creates it and runs `alembic upgrade head`, so migrations are tested too, including `CREATE EXTENSION btree_gist`.
- Each API test runs inside an outer connection transaction, with the app session bound using `join_transaction_mode="create_savepoint"`, and is rolled back at teardown. This is a *test-harness* rollback of a connection-level transaction, not the forbidden in-request `session.rollback()` (§4.1).
- The concurrency test for FR-5 (two simultaneous starts) needs two real connections and therefore uses truncate-based cleanup instead.

### 4.7 Mock-fallback as a general principle, not only AI (LOW–MEDIUM)

technology.md's headline principle is that *every* external integration falls back to deterministic mock output when its keys are missing, and that a missing optional key never fails hard. The spine applies it only to OpenRouter (AD-14). That is complete for Tier 1, but the principle is not written down for Tier 2 additions (email, storage). Its counterpart is also left implicit: which keys are *required* and refuse to start, and which are *optional* and fall back to a mock.

**Suggested convention row ("Integrations"):**
- Every external integration sits behind a protocol, with a deterministic mock chosen when its key is empty.
- Optional keys never fail startup. Required secrets (`JWT_SECRET`, `DATABASE_URL`) refuse to start outside `local`.
- At startup, log one line per integration with its mode (`ai: mock` or `ai: openrouter(<model>)`), so the grader can see Mock Mode without reading code.
- `.env.example` marks each variable as required or optional.

### 4.8 Frontend transport and session left unspecified (LOW)

The spine names `lib/api/client.ts` as "one fetch transport" but does not say what the transport guarantees. technology.md's `lib/` also holds `session`. The frontend module list also has no `identity` slice, although the backend has one, so it is unclear where `login`, `logout`, `demo` and `me` live in the frontend. This contradicts the mirroring rule.

**Suggested addition:**
- `lib/api/client.ts` is the only module that calls `fetch`. It is typed from `schema.d.ts` (for example with `openapi-fetch`, version to verify) and always sends `credentials: "same-origin"`.
- It parses the AD-16 envelope into an `ApiError { status, code, fields }`, and on 401 clears the query cache and routes to `/logg-inn`.
- Add `frontend/src/modules/identity/` (`useMe`, `useLogin`, `useDemoLogin`, `useLogout`) to the Structural Seed, so the frontend matches the backend slices.

### 4.9 Small items

- **Token lifetime:** technology.md has `ACCESS_TOKEN_EXPIRE_MINUTES` (default 30 days). The spine gives no JWT `exp` or cookie `Max-Age`. Add the variable to AD-6 and AD-18, with a default such as 30 days and the cookie's `Max-Age` equal to it.
- **CLI library:** add `click` (or `typer`) with a pinned version to the Stack table, because `create-user`, `reset-demo`, `ai-eval` and `start` depend on it.
- **CSP:** see §2.

## 5. Deviations the spine should state explicitly

AD-1 is a good place for a short "Deviations from technology.md" list. It would tell builders the deviations are intended:

1. Caddy → Next rewrites. Consequences: `/api/docs` and `/api/openapi.json`, the client IP through `X-Forwarded-For`, and the build-time `API_INTERNAL_URL`.
2. aiosqlite → real Postgres, using a separate test DB (already in AD-22; add the isolation strategy).
3. Postgres 16 → 18, keeping the schema 16-compatible for hosted Postgres. Python 3.12 → 3.13. Node 22 → 24. TypeScript 5 → 6.
4. Supabase Storage → bytea (already in AD-21).
5. `seed_if_empty`, gated to local/dev/test/ci → demo regenerated by a CLI step in every environment, never in the lifespan hook.
6. Alembic `preDeployCommand` → `app.cli start` in the container, the same entrypoint reusable as a pre-deploy step.
7. The `FEATURE_*` flags and the rest of the platform services are dropped (already in AD-1 and Deferred).

## 6. Priority summary

| # | Item | Severity | Where to fix |
| --- | --- | --- | --- |
| 1 | Rate limit keyed on the frontend container IP behind the rewrite | High | AD-20 |
| 2 | Never `rollback()` the shared session; map `23P01`/`23505` in the global handler | High | Conventions + AD-8 |
| 3 | Compose healthchecks, `depends_on: service_healthy`, PG18 volume path | High | AD-19 |
| 4 | `API_INTERNAL_URL` as a build arg, `output: standalone`, docs/openapi under `/api` | Medium | AD-2, AD-4 |
| 5 | `uv sync --locked`, `npm ci`, multi-stage images | Medium | Conventions |
| 6 | Test DB isolation (separate DB, savepoint per test) | Medium | AD-22 |
| 7 | Declared deviation list (versions, seed semantics, migrations entrypoint) | Medium | AD-1 |
| 8 | Mock-fallback as a general convention, plus required vs. optional keys | Low–Med | Conventions, AD-18 |
| 9 | Transport contract, frontend `identity` module, token expiry, click in Stack, CSP | Low | Seed, AD-6, Stack |
