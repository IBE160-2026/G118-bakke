---
title: 'Story 6.3: Real daily use on Railway with a backup (code part)'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '2062dc95cd0509971a7dc65d99f686eae18fffb9'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-6-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The author's real child data must live only on Railway (AD-28), but the repo has no Railway service config, no way to bind uvicorn on `::`, no backup command and no deployment steps. The actual deployment is outward-facing and is done later by the user.

**Approach:** Ship everything that can be built and verified locally: `cli backup` (pg_dump of `DATABASE_PUBLIC_URL`, local pg_dump ≥ 18 or a `postgres:18` Docker fallback), a `--host`/`--port` override on `cli start`, one `railway.toml` per service, and a bokmål README checklist (dashboard values, variables, `railway ssh` + `create-user`, backup and restore). The story stays in progress until the user deploys.

## Boundaries & Constraints

**Always:** the backup URL comes only from the shell (`DATABASE_PUBLIC_URL` or `--database-url`), never from `.env` or `Settings`; the password never appears in a child process's argv (libpq `PGPASSWORD`); the dump is written to a `.partial` file and renamed only on success; the output folder must be outside the repo (default `~/barneloggen-backups`); the README restore path uses a throwaway Postgres 18 container, not the grading compose stack (local compose holds demo data only).

**Never:** run `railway`, deploy, or call Railway or any external service; touch the dev databases `barneloggen`/`barneloggen_test` except read-only dumps of a private test DB; add a backup cron or service (AD-1); change the JWT guard (AR12 is already met by Story 1.3).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Happy path | `DATABASE_PUBLIC_URL=postgresql://u:p@x.proxy.rlwy.net:123/railway`, pg_dump 18 or Docker | `<out>/barneloggen-YYYYMMDDTHHMMSSZ.dump` (custom format, starts `PGDMP`), path and size printed | N/A |
| No URL | variable unset/blank | exit ≠ 0, message names `DATABASE_PUBLIC_URL` | ClickException |
| Private URL | host ends `.railway.internal` | refused: use the public URL | ClickException |
| Wrong scheme | `mysql://…` | refused | ClickException |
| asyncpg URL | `postgresql+asyncpg://…` / `postgres://…` | driver dropped to `postgresql://` | N/A |
| Out dir in repo | `--out-dir backend/` | refused before dumping | ClickException |
| Old/no local pg_dump | pg_dump < 18 or missing, Docker present | runs `docker run --rm -e PG… postgres:18 pg_dump`; localhost hosts become `host.docker.internal` | N/A |
| Neither tool | no pg_dump ≥ 18, no Docker | refused with install hint | ClickException |
| Dump fails | non-zero exit or empty output | `.partial` deleted, stderr shown | ClickException |

</frozen-after-approval>

## Code Map

- `backend/app/cli.py` -- click group; `start` calls `uvicorn.run(host=settings.host, port=settings.port)`; add options + `backup` here (AR30).
- `backend/app/core/config.py` -- `to_asyncpg_url`, `DEFAULT_JWT_SECRET` guard (≥ 32 bytes outside local) and `HOST`/`PORT` settings; reuse, do not change.
- `backend/app/core/auth.py:66,73` -- cookie `secure=app_env != "local"`; already satisfies the Secure AC.
- `backend/Dockerfile` -- CMD `python -m app.cli start`, WORKDIR `/app`, venv on PATH; unchanged.
- `frontend/Dockerfile` -- `ARG API_INTERNAL_URL` in the builder stage (Railway passes service variables as build args only when declared); `ENV PORT=3000`; unchanged.
- `docker-compose.yml` -- sets `HOST: 0.0.0.0`; must keep working.
- `.env.example` -- comment "Railway sets HOST=::" becomes stale; add commented `DATABASE_PUBLIC_URL`.
- `README.md` -- bokmål; add a Railway section after "Kjør lokalt".
- `backend/tests/unit/test_config.py`, `tests/api/test_cli_and_seed.py`, `tests/conftest.py` -- test style; DB tests use `TEST_DATABASE_URL`.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/cli.py` -- `start` gains `--host`/`--port` (default from settings). New `backup` command: URL validation, out-dir check, tool selection (local pg_dump major ≥ 18, else Docker `postgres:18`), password via env, `.partial` then rename, chmod 600 best effort. Keep helpers small and pure where possible -- AR30, matrix.
- [x] `backend/railway.toml`, `frontend/railway.toml` -- builder DOCKERFILE; watchPatterns `/backend/**` / `/frontend/**`; backend `startCommand = "python -m app.cli start --host ::"`, healthcheck `/api/health`; frontend healthcheck `/api/health` (through the rewrite, so a wrong `API_INTERNAL_URL` fails the deploy); restart ON_FAILURE -- AR29.
- [x] `backend/tests/unit/test_backup.py` -- every matrix row with subprocess/which mocked; `start --host ::` reaches uvicorn; both railway.toml files parse and hold the AD-28 values.
- [x] `backend/tests/api/test_backup_dump.py` -- real `cli backup` of `TEST_DATABASE_URL` into `tmp_path`, file starts `PGDMP`; skipped when neither pg_dump ≥ 18 nor a running Docker is available.
- [x] `.env.example` -- fix the HOST comment; document `DATABASE_PUBLIC_URL` (shell only).
- [x] `README.md` -- "Ekte bruk på Railway": project setup, per-service settings and variables, config-file path, first deploy, `railway ssh` + `create-user`, backup, restore into a throwaway container, and what to check on the phone.

**Acceptance Criteria (local vs deployment):**
- Given the repo, when the railway.toml files are read, then backend has root-relative watch path, `--host ::`, `/api/health`; frontend has its watch path and healthcheck -- verified locally (test). Auto-deploy on push -- user.
- Given `APP_ENV=production` and a default or short `JWT_SECRET`, when settings load, then startup fails; scheme rewrite, Secure cookie, migrate + reset-demo in `start` -- verified locally (existing tests). On Railway -- user.
- Given `railway ssh` + `create-user`, then sign-in, `barn/ny` and demo isolation work on the phone -- user only.
- Given `cli backup` with a reachable URL, then a timestamped dump lands outside the repo, and the README restore steps restore it -- verified locally against a private DB; against Railway -- user.

## Implementation Notes

Code part done; the sprint story stays in progress until the user deploys. Nothing was deployed and no `railway` command was run.

- `cli.py`: `start --host/--port` (defaults from settings; compose unchanged). `backup`: URL only from `DATABASE_PUBLIC_URL`/`--database-url`; libpq `PG*` env with every shell `PG*` variable stripped, `PGCONNECT_TIMEOUT=30`; local pg_dump >= 18 else `docker run --rm postgres:18 pg_dump` (`-e NAME` without values; localhost -> `host.docker.internal` + `--add-host host-gateway`); custom format `--no-owner --no-privileges`; folder 0o700, file created exclusively 0o600 as `.partial`, renamed only on exit 0 + `PGDMP` header; existing same-second file refused; partial removed on any failure or Ctrl+C.
- `railway.toml` per service (config-as-code is deprecated by Railway and ignored unless the config path is set; the README repeats every value for the dashboard). Frontend healthcheck is `/api/health` through the rewrite, so a wrong `API_INTERNAL_URL` fails the deploy. Railway defaults kept for healthcheck timeout and retries.
- `.gitignore` gains `*.dump`, `*.dump.partial`. `.env.example` documents `DATABASE_PUBLIC_URL` as shell-only.
- Startup guard: unchanged; AR12 already met (Story 1.3: non-default `JWT_SECRET` >= 32 bytes outside local; Secure cookie outside local).
- Risk to check on first deploy: asyncio binds `::` IPv6-only. Railway recommends `--host ::` for uvicorn, but if the backend healthcheck never turns green, the README says to try `--host 0.0.0.0` (dual-stack environments) and record it.

Verified locally: full pytest 562 passed, 1 expected failure (`test_db_smoke.py` wants the name `barneloggen_test`); real `cli backup` of a private DB seeded with `reset-demo` + a `create-user` account via the Docker route; README section 8 Git Bash recipe run verbatim restored it (both emails, 1 child); in-repo `--out-dir` refused.

AC status:
- [x] railway.toml values (watch paths, `--host ::`, `/api/health`) -- local test. [ ] auto-deploy per service on push to `main` -- user.
- [x] JWT guard, asyncpg rewrite, Secure cookie, migrate + reset-demo in `start` -- existing tests. [ ] same on Railway with `APP_ENV=production` -- user.
- [ ] `railway ssh` + `create-user`, phone sign-in, `barn/ny`, demo isolation on the instance -- user.
- [x] `cli backup` writes a timestamped dump outside the repo; README restore works -- local. [ ] first backup against Railway's `DATABASE_PUBLIC_URL` and a restore check -- user.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter BH, Edge Case Hunter EC, Verification Gap VG):

| # | Finding | Verdict | Evidence / route |
|---|---------|---------|------------------|
| 1 | VG: interrupt and OSError cleanup in `run_backup` untested | medium | Pre-verified gap; FakeTools never raises. patch: tests (a)(b). |
| 2 | VG: Docker installed but daemon stopped untested | low | Pre-verified gap; fake `docker info` always 0. patch: test (c). |
| 3 | VG: 0o600 mode not tested | low | POSIX-only; Windows dev box skips it. Folded into #6 (file now created 0o600 atomically); test itself rejected as not runnable here. |
| 4 | VG/BH6/EC1/EC2: local path inherits shell PG* vars; paths differ | low | `{**os.environ, **pg_env}` keeps stray PGDATABASE/PGPASSWORD. patch: strip PG* first. |
| 5 | BH1/EC3: no timeout, silent while running | low | `subprocess.run` has no timeout; a dead host hangs. patch: PGCONNECT_TIMEOUT=30 + start line. |
| 6 | BH10/EC4/EC5/EC6: perms, same-second overwrite, mkdir/replace tracebacks | low | mkdir default umask; partial 0644 before chmod; `replace` overwrites; OSError outside the handler. patch: 0o700 dir, O_EXCL 0o600 file, refuse existing, handle OSError. |
| 7 | BH9: partial only renamed on success, stderr on success dropped | low | Rename-on-success is covered by the failure tests; dropped warnings are cosmetic. rejected. |
| 8 | BH2: no `pg_restore --list` validation | low | pg_dump exits non-zero on failure; header is checked. Extra subprocess = more than a direct fix. rejected. |
| 9 | BH3: Git Bash restore recipe broken with MSYS_NO_PATHCONV and `~` | medium | `/c/Users/...` reaches docker.exe unconverted. patch: relative container paths, no export. |
| 10 | BH4: PowerShell restore only described | low | Prose only. patch: full block. |
| 11 | BH5: toml timeout/retries absent from README tables | low | Dashboard-only setup diverges. patch: delete the keys (defaults). |
| 12 | BH7/EC11: other URL query params dropped | low | Railway URLs carry none; fix adds a branch. rejected. |
| 13 | BH8/EC12: collection-time skipif probes docker | low | Runs on every pytest collection. patch: skip inside the test. |
| 14 | BH11: no retention/encryption/schedule | low | Not in the intent (AD-28 names a manual laptop backup). rejected. |
| 15 | BH12: no `.gitignore` backstop for dumps | low | Direct two-line addition. patch. |
| 16 | BH13: out-dir check refuses everything inside the container | low | REPO_ROOT is `/` in the image, but backup is a laptop command; fix adds a branch. rejected. |
| 17 | BH14: restore check vague | low | `count(*)` vs "should have both accounts". patch: select emails + children count. |
| 18 | BH15/EC8: server newer than 18 | low | pg_dump fails loudly with its own version-mismatch message, shown via stderr. rejected. |
| 19 | EC7: other loopback forms not mapped to host.docker.internal | low | Local testing only. rejected. |
| 20 | EC9: case-insensitive FS bypasses inside-repo check | low | Needs a deliberately mis-cased path; fix adds platform logic. rejected. |
| 21 | EC10: worktree REPO_ROOT is not the main checkout | low | Only developers in worktrees; the user runs from the main checkout. rejected. |
| 22 | VG other: only the Docker route runs end to end here | low | No local pg_dump on this machine; local route covered by fakes. rejected. |

## Design Notes

Railway config-as-code is marked deprecated in Railway's docs (legacy services supported until 2027-01-01) and does not follow the Root Directory, so the README tells the user to set the config file path (`/backend/railway.toml`) and also lists every value for the dashboard. The files are inert unless that path is set.

Repo files contain æ/ø/å: when editing with Python, read and write bytes as UTF-8 (Windows defaults to cp1252).

## Verification

**Commands:**
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_6_3 uv run pytest` -- expected: all pass except `test_db_smoke.py` (expects the name `barneloggen_test`). The private DB `barneloggen_test_6_3` already exists in the running container `barneloggen-db-1`; never stop that container or touch its other databases.
- `DATABASE_PUBLIC_URL=postgresql://barneloggen:barneloggen@localhost:5432/barneloggen_test_6_3 uv run python -m app.cli backup --out-dir <scratch>` -- expected: `.dump` file; then the README restore steps in a throwaway `postgres:18` container list the tables.
