---
title: 'Story 1.3: Sign in and one-tap demo'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'fa043fc51639f4273e49c887e50f84d66aaef773'
route: 'dispatch'
review_loop_iteration: 1
context:
  - '{project-root}/.docs/implementation-artifacts/epic-1-context.md'
  - '{project-root}/.docs/planning-artifacts/epics.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nobody can get into the app. A grader needs a one-tap demo with no account, and the author needs a password sign-in to a Real Account that the demo can never reach.

**Approach:** Add the `identity` slice: a `users` table, bcrypt passwords, an HS256 JWT in the httpOnly `bl_session` cookie, `/api/auth/{login,logout,demo,me}`, identity-keyed rate limits, the `create-user` CLI, a demo user ensured by `reset-demo`, and the `JWT_SECRET` startup guard. The frontend gets the Logg inn screen (01/18) and a signed-in `(app)` shell with placeholder tabs.

## Boundaries & Constraints

**Always:**
- No registration endpoint; Real Accounts come only from `cli create-user`. Exactly one demo user (`is_demo = true`), which has no password and can never sign in through `/login`.
- `/api/auth/demo` takes no input and only ever issues a session for the demo user.
- Cookie `bl_session`: httpOnly, SameSite=Lax, Path=/, Secure unless `APP_ENV=local`, max-age = `ACCESS_TOKEN_EXPIRE_MINUTES`.
- Email is normalized (trim + casefold) for storage, lookup and the rate-limit key. Unknown email and wrong password give the same 401 `invalid_credentials` and similar timing.
- Rate limits are in-memory and identity-keyed, never IP-keyed: failed logins per email and a global login cap; a global cap on `/demo`. Exceeding returns 429 `rate_limited` with `Retry-After`.
- Outside `APP_ENV=local`, an empty or default `JWT_SECRET` stops startup.
- UI copy is the designed bokmål from screens 01 and 18; components come from Story 1.2.

**Never:**
- No `children` table, profile or `barn/ny` (Story 1.4). No token in localStorage or response bodies.
- No logging of emails, passwords or tokens.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Login ok | correct email (any case/spaces) + password | 200 `{id,email,is_demo:false}`, `bl_session` set | N/A |
| Wrong password / unknown email | | 401 `invalid_credentials`, no cookie | same response for both |
| Demo email at /login | `demo@…` + anything | 401 `invalid_credentials` | demo has no password |
| Password > 72 bytes | at login | 401 `invalid_credentials`, no crash | bcrypt limit |
| Too many failed logins | > limit for one email in window | 429 `rate_limited` + `Retry-After` | success resets that email |
| Demo | `POST /demo` | 200 demo `me`, cookie | global cap → 429 |
| Me without/with bad cookie | none, expired, tampered, unknown user | 401 `unauthorized` | |
| Logout | any | 204, cookie cleared | |
| Prod without secret | `APP_ENV=production`, default/empty `JWT_SECRET` | startup fails with clear error | |
| create-user twice | same email | CLI error, no duplicate | |
| reset-demo twice | | still exactly one demo user | Real users untouched |

</frozen-after-approval>

## Code Map

- `backend/app/main.py` -- include the identity router.
- `backend/app/core/config.py` -- add the `JWT_SECRET` guard (model validator).
- `backend/app/core/errors.py` -- `ApiError`, codes `invalid_credentials`, `unauthorized`, `rate_limited` exist; reuse.
- `backend/app/core/db.py` -- `Base`, `get_session`, `get_sessionmaker` (CLI uses it directly).
- `backend/app/seed/demo.py` -- `reset_demo()` becomes "ensure the demo user" (Story 1.4 adds children).
- `backend/app/cli.py` -- add `create-user`.
- `backend/tests/conftest.py` -- `client`/`session` fixtures with rollback; reuse.
- `frontend/src/lib/api/client.ts` -- `apiFetch`, `ApiError`; `lib/errors.ts` -- bokmål texts.
- Story 1.2 components (Field, Primary/SecondaryButton, Banner, ScreenHeader, TabBar, route-group layouts) -- reuse, do not restyle.

## Tasks & Acceptance

**Execution:**
- [x] `backend/alembic/versions/0001_users.py` -- `users` (uuid id, unique `email`, nullable `password_hash`, `is_demo` default false, `created_at`), partial unique index on `is_demo` where true.
- [x] `backend/app/core/auth.py` -- hash/verify (bcrypt, 72-byte guard, dummy hash for unknown users), token encode/decode, `set_session_cookie`/`clear_session_cookie`, `current_user` dependency.
- [x] `backend/app/core/ratelimit.py` -- in-memory fixed-window limiter with `hit(key)`, `reset(key)`, `retry_after`; module-level limiters for login-email, login-global and demo-global; resettable for tests.
- [x] `backend/app/modules/identity/{models,repository,service,schemas,router}.py` -- User model, lookups, `authenticate`, `ensure_demo_user`, `create_user`, `MeResponse`, `LoginRequest`, the four routes.
- [x] `backend/app/core/config.py`, `cli.py`, `seed/demo.py` -- guard, `create-user`, demo ensure.
- [x] `backend/tests/{unit/test_auth.py, unit/test_ratelimit.py, api/test_identity.py, api/test_cli_and_seed.py}` -- every matrix row.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.
- [x] `frontend/src/modules/identity/{api.ts, hooks.ts, components/LoginForm.tsx}` -- `useMe`, `useLogin`, `useDemoLogin`, `useLogout`; screen 01/18 form.
- [x] `frontend/src/app/(auth)/logg-inn/page.tsx`, `src/app/page.tsx` (redirect to `/oversikt`), `src/app/(app)/{layout guard, oversikt,sovn,mat,profil}/page.tsx` -- signed-in shell; a 401 lands on `/logg-inn`; a signed-in visit to `/logg-inn` goes to `/oversikt`.

**Acceptance Criteria:**
- Given the compose stack, when I tap "Prøv demo" on `/logg-inn`, then I land on `/oversikt` with the tab bar, and every tab renders inside the shell.
- Given a Real Account made with `create-user`, when I sign in on `/logg-inn`, then I land on `/oversikt`; wrong credentials show the screen 18 banner and the password field in error.
- Given no session, when I open `/` or any `(app)` page, then I end on `/logg-inn`.

## Design Notes

- Limits: 5 failed logins per email per 15 min; 30 login attempts per minute globally; 60 demo logins per minute globally. Single backend instance assumed (AD-20).
- Demo user email `demo@barneloggen.local`, `password_hash` null.
- Token payload `{sub: user_id, exp}`; a token for a deleted user is 401.

## Verification

**Commands:**
- `cd backend && uv run pytest` -- all pass.
- `cd frontend && npm run typecheck && npm test && npm run build` -- success.
- Compose stack: `curl -i -X POST localhost:3000/api/auth/demo` sets `bl_session`; `/api/auth/me` with it returns `is_demo: true`.

## Implementation Notes

- `JWT_SECRET` outside local must be non-default and at least 32 bytes (PyJWT warns below that); the value is stripped once in a field validator and that value signs.
- `ApiError` gained `headers` (for `Retry-After`).
- Auth POSTs (`login`, `demo`, `logout`) refuse a browser `Sec-Fetch-Site` other than `same-origin`/`none` with 403 `unauthorized` (login CSRF, forced sign-out). Clients without the header are not browsers.
- Login order: a locked email returns 429 before touching the global cap; the failure is counted before the bcrypt check (parallel guesses cannot slip under the cap) and cleared on success. bcrypt runs in `asyncio.to_thread`.
- Rate-limit reads never create or roll a window; a window starts at its first hit.
- `/demo` creates a missing demo user and survives a parallel first tap (IntegrityError -> re-read).
- Frontend: routes in `lib/routes.ts`; `SessionGuard` wraps `(app)` and keeps the screen when a background refetch of `me` fails; logout navigates only after the server cleared the cookie; signed-in `/logg-inn` -> `/oversikt`; `/` redirects to `/oversikt`.
- The password field on screen 18 carries the help text "Sjekk e-post og passord." so the error state has an accessible description (the design draws the red edge only).

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (12), Edge Case Hunter (10), Verification Gap (6 + 1). 29 findings, 6 merged as duplicates -> 23 distinct: 18 patched, 2 deferred, 3 rejected.

| # | Finding | Verdict |
|---|---------|---------|
| 1 | Success-resets test passes without the reset; misnamed test | patch: test now fails without reset, renamed |
| 2 | Global cap lets anyone block sign-in; locked email burns global budget | patch (partial): locked email checked first and not counted globally; residual risk accepted under AD-20 (single instance, course scope) |
| 3 | Login CSRF / forced logout on demo, logout | patch: `require_same_origin` on auth POSTs + tests |
| 4 | Logout does not revoke the JWT server-side | defer: stateless HS256 by AD-6; revocation would need a token version on users (Tier 2) |
| 5 | 401 triggers two navigations; `nav.pathname` leaks between tests | patch (test leak); double navigation rejected: both go to /logg-inn |
| 6 | Route constants duplicated | patch: `lib/routes.ts` |
| 7 | Signed-in /logg-inn, `/` redirect, logout, (app) guard untested | patch: LoginPage, AppLayout and Logg ut tests |
| 8 | Rate-limit reads mutate windows | patch + unit test |
| 9 | Parallel first /demo taps conflict | patch: IntegrityError -> rollback -> re-read |
| 10 | Guard checks stripped secret, signer uses raw | patch: field validator strips once + test |
| 11 | 429 banner has no wait time | reject: registry text says to wait; Retry-After in copy is not designed |
| 12 | Spec stale | patch (this update) |
| 13 | create-user CLI untested (commit, duplicate, short password) | patch: CliRunner test against the test DB |
| 14 | /demo fallback for missing demo user untested | patch: API test without the demo fixture |
| 15 | Single-demo unique index untested | patch: IntegrityError test |
| 16 | Parallel failed logins bypass per-email cap | patch: count before bcrypt |
| 17 | NUL in email -> 500 | patch: treated as invalid credentials; create-user rejects it |
| 18 | bcrypt blocks the event loop | patch: `asyncio.to_thread` |
| 19 | create-user with email > 320 chars | patch: ValueError -> CLI error |
| 20 | `ACCESS_TOKEN_EXPIRE_MINUTES` <= 0 | patch: `Field(gt=0)` + test |
| 21 | Logout failure still navigates; user silently signed in | patch: navigate on success only, error banner on Profil |
| 22 | Failed background refetch of me unmounts the shell | patch + test |
| 23 | test_auth not isolated from OS env vars | patch: autouse delenv |
| - | create-user echoes the email to stdout | reject: operator's own terminal, not request logging |
| - | Retry-After not exposed to the UI | merged into 11 |
