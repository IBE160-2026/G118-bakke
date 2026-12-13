---
title: 'Story 1.6: Create an account in the app'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'a60fed96b341ebdeea494e53d14072d49bb307ba'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-1-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A new parent cannot get a Real Account without someone running `cli create-user` in the backend container. AD-6 was amended 2026-12-13 to open signup on the public URL (risk accepted by the user).

**Approach:** Add `POST /api/auth/register` to the `identity` slice, sharing `create-user`'s normalisation, rules and bcrypt; it signs the new user in with the same `bl_session` cookie. The frontend gets `/registrer` (E-post, Passord, Gjenta passord), linked from `/logg-inn` and back; success lands on `/barn/ny`.

## Boundaries & Constraints

**Always:**
- One rule set for CLI and API, in `service.create_user`: email trimmed + casefolded, must fullmatch `[^@\s]+@[^@\s]+`, at most 320 chars, no NUL; password at least 8 characters and at most 72 bytes. Violations name the field (`email`/`password`). The demo email is taken.
- `register` is same-origin only (`require_same_origin`), returns 201 with `MeResponse` and sets the cookie via `set_session_cookie`. bcrypt runs in a worker thread.
- Rate limits (in-memory, AD-20 style): 10 attempts per client IP per hour and 50 attempts per hour globally. Every request that reaches the service counts (also 409 and 422), so the limit also bounds email probing and bcrypt cost. 429 `rate_limited` with `Retry-After`.
- Client IP = the rightmost `X-Forwarded-For` entry, else the socket peer. The global cap is the bound that holds even if the IP is shared or spoofed.
- Error codes only from the AD-16 registry; UI copy in bokmål; Story 1.2 components; every target at least 44×44 px (DESIGN.md).
- `cli create-user` keeps working, with the same messages.

**Never:**
- No email verification, password reset, account deletion, or CAPTCHA. No logging of emails or passwords. No token in a response body.
- No change to `/login`, `/demo`, their limits, or `.docs/planning-artifacts/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| New account | `" Ny@Eksempel.NO "`, `hemmelig1` | 201 `{id,email:"ny@eksempel.no",is_demo:false}`, `bl_session` set; `/me` and `/login` then work | N/A |
| Taken email | existing email in any case, or the demo email | 409 `conflict`, `fields.email` | no cookie |
| Parallel duplicate | unique index fires on flush | 409 `conflict`, `fields.email` | rollback, not 500 |
| Bad email | `ola`, `a b@c`, `""` | 422 `validation_error`, `fields.email` | |
| Bad password | 7 chars, > 72 bytes | 422, `fields.password` | |
| Missing field / not JSON | `{}` | 422 with field paths (`email`, `password`) | |
| Cross-site | `Sec-Fetch-Site: cross-site` | 403 `unauthorized` | |
| Per-IP limit | 11th attempt from one IP within the hour | 429 + `Retry-After` | another IP still passes |
| Global cap | 51st attempt within the hour, any IPs | 429 | |
| UI: short / mismatched password | tap "Opprett konto" | field errors, no request | errors follow keystrokes afterwards |
| UI: taken email | 409 | error under E-post | clears when E-post is edited |
| UI: request fails | network, 5xx, 429 | error banner; the button becomes "Prøv igjen" | input kept |
| UI: success | 201 | signed in, `router.replace("/barn/ny")` | |
| UI: already signed in | `/registrer` with a session | `router.replace("/oversikt")` | like `/logg-inn` |

</frozen-after-approval>

## Code Map

- `backend/app/modules/identity/service.py` -- `normalize_email`, `create_user` (CLI rules, `UserExistsError`), `authenticate` pattern for limits. Extend, keep CLI behaviour.
- `backend/app/modules/identity/{router,schemas}.py` -- `/login` route shape, `LoginRequest`, `MeResponse`.
- `backend/app/core/ratelimit.py` -- `RateLimiter.check_and_hit`, `ALL_LIMITERS` (reset by the autouse test fixture), `GLOBAL_KEY`.
- `backend/app/core/auth.py` -- `require_same_origin`, `set_session_cookie`, `hash_password`.
- `backend/app/cli.py` -- `create-user` command; docstring says no sign-up endpoint (update).
- `backend/tests/api/test_identity.py`, `test_cli_and_seed.py`, `conftest.py` -- fixtures (`client`, `session` with savepoints), style.
- `frontend/src/modules/identity/{api,hooks}.ts`, `components/LoginForm.tsx`, `app/(auth)/logg-inn/page.tsx` -- mirror for the register screen.
- `frontend/src/modules/children/components/NewChildForm.tsx` -- pattern: validate on tap then live, server field errors, banner + "Prøv igjen" primary.
- `frontend/src/lib/api/client.ts` -- `redirectToLogin` on any 401 unless on `/logg-inn`: must also spare `/registrer` (its `useMe` answers 401).
- `frontend/src/lib/routes.ts` -- path constants. `frontend/tests/unit/identity.test.tsx` -- test harness.
- `frontend/tests/e2e/support.ts` (`checkScreen`, `expectMockMode`), `frontend/playwright.config.ts` -- projects by file pattern.
- `README.md` -- CLI table (`create-user` row), Railway step 5, step 6.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/core/ratelimit.py` -- `register_attempts_per_ip` (10/h), `register_attempts_global` (50/h), `client_ip(request)`; add to `ALL_LIMITERS`; fix the "never IP-keyed" docstring.
- [x] `backend/app/modules/identity/service.py` -- `InvalidAccountInput(ValueError)` with `field`; stricter shared email rule; hash in `asyncio.to_thread`; `register()` = limits, create, commit, IntegrityError -> 409.
- [x] `backend/app/modules/identity/{schemas,router}.py` -- `RegisterRequest`; `POST /api/auth/register` (201).
- [x] `backend/app/cli.py` -- docstring.
- [x] `backend/tests/api/test_register.py`, `backend/tests/unit/test_ratelimit.py` -- every backend matrix row, `client_ip`.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate from the app's OpenAPI.
- [x] `frontend/src/lib/routes.ts`, `lib/api/client.ts` -- `REGISTER_PATH`, signed-out paths skip the 401 redirect.
- [x] `frontend/src/modules/identity/{api.ts,hooks.ts,components/RegisterForm.tsx,components/LoginForm.tsx}`, `src/app/(auth)/registrer/page.tsx` -- `useRegister`, the screen, the "Opprett konto" link.
- [x] `frontend/tests/unit/register.test.tsx` (+ login link and client 401 cases) -- UI matrix rows.
- [x] `frontend/tests/e2e/signup.spec.ts`, `playwright.config.ts` (`signup-390`) -- `/logg-inn` -> "Opprett konto" -> `/barn/ny` with `checkScreen`, then a taken email after "Logg ut".
- [x] `README.md` -- accounts in the app; `create-user` remains.

**Acceptance Criteria:**
- Given `/logg-inn`, when it renders, then a text link "Opprett konto" goes to `/registrer`, and `/registrer` has "Har du konto?" with a "Logg inn" link to `/logg-inn`.
- Given the stack on :3100 at 390 px, when the e2e test signs up with a unique email, then it lands on "Hvem skal du logge for?" and every screen passes `checkScreen` (44 px, no horizontal scroll).
- Given the README, when read, then the CLI table and Railway step 5 say accounts can be created in the app and still with `create-user`.

## Design Notes

- Screen: `ScreenHeader` "Opprett konto", subline "E-post og passord er alt som trengs."; `FormBlock` with Field E-post (`autoComplete="username"`), Passord and Gjenta passord (`new-password`, note "Minst 8 tegn." on Passord); navy primary "Opprett konto" (icon `check`), always enabled; a row "Har du konto?" + link "Logg inn".
- Copy: "Skriv inn e-posten din." / "Skriv en gyldig e-postadresse." / "Det finnes allerede en konto med denne e-posten." / "Passordet må ha minst 8 tegn." / "Passordet er for langt." / "Passordene er ikke like." Network or 5xx banner: "Fikk ikke opprettet kontoen – sjekk nettet"; other codes use `errorMessage`.
- The AC asks for a text link although DESIGN.md reserves the navy underlined link for "Logg ut": the two links use ink (not navy), 15/600, underlined, 44 px tall, so navy stays reserved.

## Verification

**Commands:**
- `cd backend && uv run pytest tests/api/test_register.py tests/api/test_identity.py tests/api/test_cli_and_seed.py tests/unit/test_ratelimit.py tests/unit/test_auth.py tests/unit/test_schema_sync.py` -- pass.
- `cd frontend && npm run typecheck && npx vitest run tests/unit/register.test.tsx tests/unit/identity.test.tsx tests/unit/client.test.ts && npm test && npm run build` -- pass.
- `E2E_BASE_URL=http://localhost:3100 E2E_COMPOSE_PROJECT=bl-e2e npm run test:e2e` against `FRONTEND_PORT=3100 docker compose -p bl-e2e up --build -d --wait` -- all pass.

## Implementation Notes

- Implemented directly in the orchestrating session (not a fresh subagent): the run needs environment rules the spec does not carry (worktree-only stack `bl-e2e` on :3100, no `.env`, a private test database).
- Verified on the `bl-e2e` stack: the Next rewrite forwards a client-sent `X-Forwarded-For` unchanged and adds none, so locally the per-IP key is client-controlled and the global cap is the real bound; on Railway the per-IP key is only as good as the edge's appended entry (not verifiable without a deploy).
- `create_user` raises `InvalidAccountInput` (a `ValueError`, so the CLI's handling and messages are unchanged) and hashes in `asyncio.to_thread`. The email rule is slightly stricter than before (`[^@\s]+@[^@\s]+` instead of "contains @"), for both CLI and API.
- Frontend: `AuthSwitch` (question + ink text link, 44 px) on both screens; `useSignedIn(destination)` reused by `useRegister` with `/barn/ny`; `apiFetch` no longer redirects on a 401 from any signed-out path (`SIGNED_OUT_PATHS`). Passwords are counted in code points on the client, like Python `len`.
- `schema.d.ts` regenerated from `create_app().openapi()` through `scripts/gen-api.mjs` with a `file://` base (only additions).
- `tests/api/test_identity.py::test_no_registration_endpoint` became `test_sign_up_has_one_endpoint`.
- Spec is ~2,000 tokens (over the 1,600 guide); kept whole because the user asked for no dialog.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (13), Edge Case Hunter (3), Verification Gap (1 gap + 1 other). 18 findings, grouped into 14 entries: 8 patched, 2 deferred, 8 rejected (counted per finding below).

| # | Layer | Finding | Verdict | Route / evidence |
|---|-------|---------|---------|------------------|
| 1 | VG, BH, ECH | `signup.spec.ts` fails after 5 runs/hour on one stack: locally every request shares the frontend container's bucket (10/h) and nothing resets the in-memory limiter | medium | patch: the spec sends a run-unique IPv6 `X-Forwarded-For` (Next passes it through); 6 back-to-back runs passed |
| 2 | VG, BH | README states "10 per IP" as fact; locally shared and spoofable, untested on Railway | low | patch: README says how the key is chosen, the local caveat, that a backend restart resets it |
| 3 | BH, ECH | IPv6 clients rotate within their /64 and get fresh buckets | medium | patch: `client_ip` keys IPv6 on /64, unwraps IPv4-mapped; unit test |
| 4 | BH | Stale docs: epic-6 context says no registration endpoint; epic-1 context says 1.6 updates the spine | low | patch: both contexts corrected |
| 5 | BH | Spine AD-20 / out-of-scope list contradict open signup | medium | defer: `.docs/planning-artifacts/` is off limits for this build |
| 6 | BH | API test never reaches the service's 320-char rule (Pydantic rejects the 322-char input first) | low | patch: `"ß" * 160 + "@b.no"` (165 raw, 325 casefolded) |
| 7 | BH | 409 lets anyone probe whether an email has an account | false | the story's AC requires 409 with a field error on email; the user accepted open signup; probing is bounded by both limits |
| 8 | BH | 50 junk attempts block sign-up for an hour | low | patch (docs): README names the restart; the global cap itself is required by the AC (AD-20) and `create-user` still works |
| 9 | BH | No switch to close sign-up | false | the intent is open signup on the public URL, accepted by the user |
| 10 | BH | No Unicode (NFC) normalisation of email/password; 8 spaces accepted | low | reject: login and `create-user` never normalised either; phone keyboards send NFC; a fix touches login, CLI and client |
| 11 | BH | On 429, "Prøv igjen" invites retries; Retry-After ignored | low | reject: same as login (Story 1.3 triage #11 rejected Retry-After copy); the banner says to wait |
| 12 | BH | Every e2e run leaves a Real Account | low | reject: documented; `down -v` removes them; the grading path does not run Playwright |
| 13 | BH | No test for the stricter CLI email rule / field | low | patch: `test_create_user_validates_input` covers `ola@`, `a b@c.no` and the `field` |
| 14 | BH | No unit test for a server 422 under a field; no focus move to the first error | low | patch (test); focus move rejected: no form in the app moves focus; errors are tied by `aria-invalid` + `aria-describedby` |
| 15 | ECH | A lost 201 then "Prøv igjen" reports the user's own new account as taken, with no way out | low | patch: the taken-email text ends "Logg inn i stedet." |
| 16 | BH | Railway per-IP key unverified | maybe-false | defer: needs a deployed check (Story 6.3) |
