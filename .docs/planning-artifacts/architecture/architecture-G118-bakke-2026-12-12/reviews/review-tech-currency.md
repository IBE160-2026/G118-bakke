---
review: tech-currency
target: ARCHITECTURE-SPINE.md (+ .memlog.md)
date: 2026-12-12
method: live checks (npm view, PyPI JSON API, endoflife.date API, OpenRouter API, wheel/tarball source inspection, npm/uv resolution dry-runs, a real Next.js 16.5.1 standalone build with a rewrite to an echo server, official docs)
verdict: Versions are real and current-ish, but two committed decisions fail against reality - the frontend dependency set does not install as pinned, and the AD-20 client-IP design relies on X-Forwarded-For behaviour that Next.js rewrites do not have.
---

# Tech-currency review: Barneloggen architecture spine

## Verdict

Every package and version in the Stack table exists and matches the registry's current release, with one stale entry (uv). The memlog's "verified" claims were mostly backed by real lookups, not training data. Two decisions break when tested: `npm ci` fails on the pinned frontend set (openapi-typescript's TypeScript peer range), and Next.js rewrites do not add `X-Forwarded-For`, so AD-20's "first XFF hop" client IP is missing for normal clients and can be set to anything by an attacker. Several runtimes (Python 3.13, Node 24, uv 0.12) have moved to an older support phase since the choices were made.

## Findings

### HIGH-1: `npm ci` fails. openapi-typescript 7.13.0 requires `typescript ^5.x`, and the spine pins TypeScript 6.0.3

- **Evidence:** `npm view openapi-typescript@7.13.0 peerDependencies` → `{"typescript":"^5.x"}`. 7.13.0 is `latest`, and no 8.x exists (the `next` tag is the old `7.0.0-rc.1`). A dry-run install of the full pinned frontend set (next 16.5.1, react 19.3.1, TS 6.0.3, tailwind 4.3.5, shadcn 4.24.1, openapi-typescript 7.13.0, vitest 5.1.2, playwright 1.66.0, tanstack 5.108.7, zod 4.6.7, lucide 1.91.0, lexend 5.3.1) fails with `ERESOLVE … peer typescript@"^5.x" from openapi-typescript@7.13.0`. That conflict is the only one.
- **Impact:** AD-4 (generated contract) and the Builds convention (`npm ci`) cannot both hold as written. A builder will reach for `--legacy-peer-deps`, which hides every other peer conflict too.
- **Fix (verified):** add a scoped override to `frontend/package.json`:
  ```json
  "overrides": { "openapi-typescript": { "typescript": "$typescript" } }
  ```
  With this override the full set installs cleanly (313 packages). openapi-typescript 7.13.0 then runs on TS 6.0.3 and generates correct `paths`/`components` output (tested on a sample 3.1 spec). Record this in the Stack row or the Builds convention, so nobody "fixes" it by downgrading TS or adding `--legacy-peer-deps`.
- **Do not move to TS 7.** openapi-typescript uses the TypeScript JS compiler API (`ts.factory`), and Next's docs state that TS 7 does not provide that API. TS 6 is the right pin, though for a different reason than the memlog gives (see MED-4).

### HIGH-2: AD-20's client-IP design does not work. Next.js rewrites do not set `X-Forwarded-For`, and they pass a client-supplied one through untouched

- **Evidence:** I built a Next.js 16.5.1 app with `output: "standalone"` and a rewrite `/api/:path*` → echo server, then requested `/api/x`:
  - no header from the client → upstream receives `x-forwarded-for: null` (only `x-forwarded-host` is set);
  - `X-Forwarded-For: 6.6.6.6` from the client → upstream receives exactly `6.6.6.6`.

  This matches the source. `router-utils/proxy-request.js` creates the httpxy `ProxyServer` without `xfwd`, and sets only `x-forwarded-host`. The `x-forwarded-for ??= socket.remoteAddress` in `base-server.js` runs only on requests Next renders itself, not on external rewrites, and it also keeps any client value.
- **Impact:**
  - Locally, every client comes in as the frontend container's IP, so all users share one bucket. That is exactly the lockout AD-20 says it prevents.
  - On the public demo deployment, the "first hop" is whatever the attacker sends. The login brute-force limit and the AI-key limit can be bypassed by rotating the header.
  - Uvicorn makes it worse: `--proxy-headers` already rewrites `request.client` by taking the right-most *untrusted* hop (uvicorn 0.56 `proxy_headers.py` iterates `reversed(x_forwarded_for_hosts)`). A separate `client_ip()` that re-parses the *first* hop contradicts the server's own logic.
- **Fix (choose one, and record it in AD-20):**
  1. *(Recommended, no new service.)* Key the limits on identity rather than IP:
     - `…/ai/meal-draft` is always authenticated (`require_owned_child`), so bucket it per `user_id`. All public demo visitors then share the demo user's bucket, which is what protects the key.
     - Bucket `/api/auth/login` per normalized email, plus a global cap.
     - Give `/api/auth/demo` a global cap.
     - Drop the `client_ip()` helper.
  2. If per-IP limits are kept for the deployed bonus: trust only the hosting edge, and take the right-most hop that edge appends. Use `request.client.host` after uvicorn, with `--forwarded-allow-ips` set to the frontend's network as a CIDR (see MED-5). Never use the first hop. Locally, accept that there is a single bucket.

### MED-1: uv `0.12.x` is out of date

PyPI `uv` latest is **0.13.15**. 0.13.0 was released 2026-10-09, and the last 0.12 release is 0.12.24 (2026-10-08). The memlog lists "uv 0.12.x" as verified on 2026-12-12, which does not match the registry. The local machine has uv 0.12.17, which probably explains the pin. **Fix:** pin `0.13.x` (for example `COPY --from=ghcr.io/astral-sh/uv:0.13 …` in the backend Dockerfile, and `required-version` in `pyproject.toml`), or record 0.12 as deliberate.

### MED-2: Python 3.13 is past bugfix support

endoflife.date: 3.13 `support` (bugfix) ended **2026-10-01**, so it gets security fixes only until 2029-10. 3.14 is the current bugfix line, and 3.15.0 was released 2026-10-09. The full backend pin set also resolves on 3.14 (`uv pip compile` for Linux x86_64: 50 packages, no conflict). Every package's `requires_python` is ≥3.11 or lower. **Fix:** move to Python 3.14 (`python:3.14-slim`), or note in AD-1 that 3.13 is deliberate and security-only. 3.13 is not broken.

### MED-3: Node 24 is in maintenance LTS, and Node 26 has been Active LTS since 2026-10-28

endoflife.date: Node 24 active support ended **2026-10-20** (EOL 2028-04-30), and Node 26 has been LTS since 2026-10-28. Both work with the stack: Next 16.5.1 needs `node >=20.9.0`, Vitest 5.1.2 needs `^22.12 || ^24 || >=26`, and Playwright needs `>=20`. "Node 24 LTS" is accurate, but it is no longer the current LTS. **Fix:** use `node:26-alpine`, or record 24 as deliberate in AD-1.

### MED-4: The memlog's reason for pinning TypeScript 6 is stale and points the wrong way

The memlog says TS 7 "lacks the compiler API Next's default type check uses (needs experimental.useTypeScriptCli)". The current Next docs (TypeScript page, updated 2026-12-01, and the `useTypeScriptCli` page) say the opposite. `next build` **runs the project-local `tsc` CLI by default**, so TS 7 works with no configuration, and `useTypeScriptCli: false` is the opt-out. **Fix:** keep TS 6.0.3, but change the recorded reason to "openapi-typescript needs the TS JS compiler API, which TS 7 lacks" (HIGH-1). That reason survives a Next upgrade. Note also that TS 6.0.3 (2026-04-16) is the final 6.x patch and the line is no longer actively developed.

### MED-5: "Trust forwarded headers from the compose network only" cannot be written as a hostname

Uvicorn 0.56 `--forwarded-allow-ips` accepts IPs, CIDR networks or literals (the help text and `ipaddress.ip_network` parsing confirm this), but not service names. The compose network subnet is assigned dynamically. **Fix:** if IP-based trust stays (HIGH-2 option 2), give compose a fixed `ipam` subnet and pass that CIDR (or `FORWARDED_ALLOW_IPS`). Under option 1 this item goes away.

### MED-6: The "Next.js 16.5.x (≥ the 2026-12-15 security patch)" pin points at a version that does not exist yet

The Next.js blog does announce a release for 2026-12-15 on the 16.5.x line: 8 high, 1 medium and 1 low severity vulnerabilities. Today `latest` is 16.5.1 (2026-12-07), and the patched version number is unknown. A builder starting before 12-15 has no version to install. **Fix:** pin `16.5.1` now. Add an open issue to bump to the exact patched version on or after 2026-12-15, then write that number into the Stack table.

## Other findings (LOW / INFO): 6

- **LOW-1 (model latency):** `mistralai/mistral-small-2603` is "Mistral Small 4" and reasoning-capable (`reasoning`, `reasoning_effort` among its supported parameters). Leaving reasoning on could exceed the 10 s `AI_TIMEOUT_SECONDS`. Set the reasoning effort to its lowest setting, or disable it, through `openrouter_reasoning`.
- **LOW-2 (model routing):** The model has exactly **one** endpoint (`Mistral`, tag `mistral/zdr`). With `allow_fallbacks: false`, any Mistral outage means `status: fallback`, which AD-14 already handles. Consider `require_parameters: true`. OpenRouter treats `response_format` as a soft preference, and that flag makes structured-output support a hard requirement.
- **LOW-3 (exclusion constraint):** `EXCLUDE USING gist (child_id WITH =, tstzrange(...) WITH &&)` with btree_gist is the documented PG 18 pattern (rangetypes §8.17.10). btree_gist is a *trusted* extension, so the DB owner can `CREATE EXTENSION` it without superuser, which helps on Supabase and Railway. `tstzrange(started_at, ended_at, '[)')` with a NULL upper bound is equivalent to `coalesce(ended_at,'infinity')` and slightly simpler. Either works.
- **INFO-1:** PostgreSQL 19.0 went GA on 2026-11-19. 18 (latest 18.7, EOL 2030-11-14) is still a sound choice.
- **INFO-2:** endoflife.date shows Next.js 16's "active support" date (2026-10-22) as passed. That is a catalogue artefact, since 16 is still the newest major and gets the 2026-12-15 security release. No action.
- **INFO-3:** shadcn's docs do not mention Next.js 16 explicitly. They do confirm Tailwind v4, `@theme`/`@theme inline` and React 19 as the default for new projects, and the CLI 4.24.1 dependency set installs alongside Next 16.5.1 with no peer conflict.

## Confirmed as stated

| Item | Live result |
| --- | --- |
| FastAPI 0.168.0, Uvicorn 0.56.0, SQLAlchemy 2.1.10, asyncpg 0.32.0, Alembic 1.20.1, Pydantic 2.14.4, pydantic-settings 2.16.4, pydantic-ai-slim 2.81.0, PyJWT 2.15.1, bcrypt 5.1.0, click 8.5.1, Pillow 13.0.0, pytest 9.2.0, pytest-asyncio 1.5.0, httpx 0.29.0 | All equal PyPI latest. The set resolves together on 3.13 and 3.14 (starlette 1.10.0, openai 3.68.0 pulled in). |
| Next 16.5.1, React 19.3.1, Tailwind 4.3.5 (+ @tailwindcss/postcss 4.3.5), shadcn 4.24.1, lucide-react 1.91.0, TanStack Query 5.108.7, zod 4.6.7, openapi-typescript 7.13.0, @fontsource-variable/lexend 5.3.1, Vitest 5.1.2, Playwright 1.66.0 | All equal npm latest. TypeScript 6.0.3 is the newest 6.x (npm `latest` is 7.0.2, so the pin is deliberate). |
| `pydantic-ai-slim[openrouter]` extra | Exists (`provides_extra` includes `openrouter`, which pulls `openai>=3.50,<4`). |
| OpenRouter routing settings in pydantic-ai | `OpenRouterModelSettings.openrouter_provider: OpenRouterProviderConfig` includes `zdr: bool`, `data_collection: 'allow'\|'deny'`, `allow_fallbacks: bool` and `require_parameters`, sent as `extra_body.provider` (models/openrouter.py, 2.81.0 wheel). The OpenRouter provider-routing docs confirm the same fields. |
| `mistralai/mistral-small-2603` with a ZDR endpoint | On `/api/v1/endpoints/zdr` as `Mistral \| mistralai/mistral-small-2603`, tag `mistral/zdr`, 262k context, $0.15/$0.60 per M, `structured_outputs`, `response_format` and `tools` supported, 100% uptime (1 d). |
| Next.js rewrites + `output: "standalone"` | Built and ran: the rewrite to an external host works from `.next/standalone/server.js`. The destination is fixed at build time, which is consistent with AD-2's build arg. |
| `postgres:18` volume at `/var/lib/postgresql` | docker-library Dockerfile for 18 (bookworm and trixie): `ENV PGDATA /var/lib/postgresql/18/docker`, `VOLUME /var/lib/postgresql`, with the comment "in 18+ … the VOLUME has moved from /var/lib/postgresql/data to /var/lib/postgresql". |
| Uvicorn `--proxy-headers` / `--forwarded-allow-ips` | Both exist in 0.56.0 (proxy-headers defaults to on). CIDR is supported. |
| Tailwind v4 `@theme` with shadcn CLI 4.x | shadcn docs: "Full support for the new `@theme` directive and `@theme inline` option". New projects default to Tailwind v4 and React 19. |

## Method notes

- Used: npm registry (`npm view`, `npm install --dry-run`), PyPI JSON API, endoflife.date API (python, nodejs, postgresql, nextjs), OpenRouter `/api/v1/endpoints/zdr` and `/api/v1/models/mistralai/mistral-small-2603/endpoints`, inspection of the pydantic-ai-slim 2.81.0 and uvicorn 0.56.0 wheels and the next 16.5.1 tarball, a real `next build` + standalone run, `uv pip compile`, and the docs at nextjs.org, ui.shadcn.com, postgresql.org, openrouter.ai and the docker-library/postgres GitHub.
- Not exercised live: the btree_gist constraint on a running Postgres 18, because the Docker daemon was not running. That check rests on the PG 18 docs alone.
