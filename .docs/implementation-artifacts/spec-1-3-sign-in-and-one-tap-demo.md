---
title: 'Story 1.3: Sign in and one-tap demo'
type: 'feature'
created: '2026-12-13'
status: 'in-progress'
baseline_commit: 'fa043fc51639f4273e49c887e50f84d66aaef773'
route: 'dispatch'
review_loop_iteration: 0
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
- [ ] `backend/alembic/versions/0001_users.py` -- `users` (uuid id, unique `email`, nullable `password_hash`, `is_demo` default false, `created_at`), partial unique index on `is_demo` where true.
- [ ] `backend/app/core/auth.py` -- hash/verify (bcrypt, 72-byte guard, dummy hash for unknown users), token encode/decode, `set_session_cookie`/`clear_session_cookie`, `current_user` dependency.
- [ ] `backend/app/core/ratelimit.py` -- in-memory fixed-window limiter with `hit(key)`, `reset(key)`, `retry_after`; module-level limiters for login-email, login-global and demo-global; resettable for tests.
- [ ] `backend/app/modules/identity/{models,repository,service,schemas,router}.py` -- User model, lookups, `authenticate`, `ensure_demo_user`, `create_user`, `MeResponse`, `LoginRequest`, the four routes.
- [ ] `backend/app/core/config.py`, `cli.py`, `seed/demo.py` -- guard, `create-user`, demo ensure.
- [ ] `backend/tests/{unit/test_auth.py, unit/test_ratelimit.py, api/test_identity.py, api/test_cli_and_seed.py}` -- every matrix row.
- [ ] `frontend/src/lib/api/schema.d.ts` -- regenerate.
- [ ] `frontend/src/modules/identity/{api.ts, hooks.ts, components/LoginForm.tsx}` -- `useMe`, `useLogin`, `useDemoLogin`, `useLogout`; screen 01/18 form.
- [ ] `frontend/src/app/(auth)/logg-inn/page.tsx`, `src/app/page.tsx` (redirect to `/oversikt`), `src/app/(app)/{layout guard, oversikt,sovn,mat,profil}/page.tsx` -- signed-in shell; a 401 lands on `/logg-inn`; a signed-in visit to `/logg-inn` goes to `/oversikt`.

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

## Spec Change Log

## Review Triage Log
