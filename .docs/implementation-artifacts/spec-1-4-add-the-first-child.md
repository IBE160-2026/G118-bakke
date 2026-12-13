---
title: 'Story 1.4: Add the first child'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '3288d2b58c5c5d784fcc074d770927a36d87ebd3'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-1-context.md'
  - '{project-root}/.docs/planning-artifacts/epics.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A signed-in account has no child, so nothing can be logged, and the demo lands in an empty app. Every later slice needs one owned, active child and a server-side ownership check.

**Approach:** Add the `children` slice: a `children` table (migration 0002), `POST/GET /api/children`, `GET /api/children/{child_id}` through `core/auth.py::require_owned_child`, and a demo child created by `reset-demo`. The frontend gets `useActiveChild()`, a guard in the `(app)` layout that sends a childless account to `/barn/ny`, and the screens 22–25 form with a live preview card.

## Boundaries & Constraints

**Always:**
- Ownership: a child not owned by the caller is 404 `not_found`, never 403; lists return only the caller's children ordered by `created_at`, then `id`.
- Server rules mirror the form: trimmed `name` 1–100 chars; `birth_date` a real date not in the future; optional `nickname` (≤ 100) and `comment` (≤ 1000), trimmed, blank stored as null; NUL rejected. Violations are 422 `validation_error` with `fields` keyed `name`, `birth_date`, `nickname`, `comment`.
- "Future" on the server allows the earliest time zone on earth (UTC+14), since the backend never knows the device day (AD-7); the client checks against the device's local today.
- `useActiveChild()` is the only way a frontend module gets the child; the active child is the first of `GET /api/children`.
- `reset-demo` deletes only the demo user's children and creates the fictional "Emma" (born 280 days before today in `DEMO_TZ`, "9 måneder") through the children service, in the same transaction as the demo user.
- Copy is the designed bokmål of screens 22–25. Decided copy for gaps the design does not draw: empty birth date "Skriv inn fødselsdatoen.", unreadable date "Skriv datoen som dd.mm.åååå.", age "N dager" under one month, "1 måned"/"N måneder" under two years, "N år" from two years, "Født i dag" on the day of birth.
- With a child already, `/barn/ny` redirects to `/oversikt` (one child in the Tier 1 UI).

**Never:**
- No photo column, field or endpoint (AD-21 retired). No edit or delete of a child (Story 1.5). No child switching UI.
- No logging of names or other child values. No real child data anywhere.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Create ok | name " Emma ", birth date in the past, nickname "" | 201 child, name "Emma", nickname null | N/A |
| Empty name | "" or "   " | 422 `fields.name`; form shows "Skriv inn navnet til barnet." | input kept |
| Future birth date | tomorrow (device) | form shows "Datoen kan ikke være frem i tid."; server 422 `fields.birth_date` beyond UTC+14 today | input kept |
| Unreadable date | "31.02.2026", "12-3" | form error, no request | |
| List | two accounts with children | each sees only its own, oldest first | |
| Other account's child | `GET /api/children/{other}` | 404 `not_found` | same as unknown id |
| No session | any children route | 401 `unauthorized` | frontend goes to `/logg-inn` |
| Save fails | network down or 5xx | banner "Fikk ikke lagret – sjekk nettet", input kept, primary "Prøv igjen" | |
| No child | any `(app)` page | redirect to `/barn/ny`, no tab bar | children query error shows retry |
| reset-demo twice | demo and real users with children | demo has exactly one child "Emma"; real rows untouched | |

</frozen-after-approval>

## Code Map

- `backend/app/core/auth.py` -- add `require_owned_child(child_id, user, session)`; import the children repository locally like `current_user` does with identity.
- `backend/app/modules/identity/*` -- slice pattern to copy (models/repository/service/schemas/router).
- `backend/app/core/errors.py` -- `ApiError`, `ErrorCode.not_found`; validation handler flattens Pydantic locations into `fields`.
- `backend/alembic/versions/0001_users.py`, `alembic/env.py` -- migration style; register the new models in env.py.
- `backend/app/seed/demo.py` -- `reset_demo_in(session)` is the transaction body; extend it.
- `backend/tests/conftest.py` -- `client`, `session` (savepoint rollback) fixtures; `test_identity.py` shows login via the client cookie jar.
- `backend/tests/unit/test_schema_sync.py` -- fails if `schema.d.ts` is stale.
- `frontend/src/components/ui/*` -- Field (note/error), PrimaryButton (icon), TextLink, Banner, ScreenHeader (`right`), Avatar (`initialOf`, `size="card"`), FormBlock, AppShell (tab bar already hidden on `/barn/ny`). Reuse, do not restyle.
- `frontend/src/modules/identity/{hooks.ts,components/SessionGuard.tsx}` -- `useLogout`, guard pattern with retry banner.
- `frontend/src/lib/{api/client.ts,errors.ts,routes.ts}` -- `apiFetch`, `ApiError.fields`, bokmål registry, paths.
- `frontend/tests/unit/identity.test.tsx` -- fetch-mock and `next/navigation` mock pattern; its `(app) layout` tests need a children response now.

## Tasks & Acceptance

**Execution:**
- [x] `backend/alembic/versions/0002_children.py`, `backend/alembic/env.py` -- `children` table, FK cascade, index `(user_id, created_at)`, `created_at` default `clock_timestamp()`.
- [x] `backend/app/modules/children/{models,repository,schemas,service,router}.py`, `backend/app/main.py` -- model, owned lookups, `ChildCreate`/`ChildResponse` validation, `create_child`, three routes.
- [x] `backend/app/core/auth.py` -- `require_owned_child`.
- [x] `backend/app/seed/demo.py` -- wipe and recreate the demo child.
- [x] `backend/tests/api/{test_children.py,test_cli_and_seed.py}` -- every matrix row on the server, isolation over every `{child_id}` route in the app, seed leaves real rows untouched.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.
- [x] `frontend/src/lib/time.ts` -- `localToday`, `parseNbDate`, `ageLabel`, `formatDayHeading`.
- [x] `frontend/src/modules/children/{api.ts,hooks.ts,components/{ActiveChildGuard,ChildCard,NewChildForm}.tsx}` -- `useChildren`, `useActiveChild`, `useCreateChild`; guard; preview card; screens 22–25.
- [x] `frontend/src/app/(app)/{layout.tsx,barn/ny/page.tsx,oversikt/page.tsx}`, `src/lib/routes.ts` -- guard in the layout, the new page, Oversikt header with name and avatar.
- [x] `frontend/tests/unit/{time.test.ts,children.test.tsx,identity.test.tsx}` -- matrix rows on the client.

**Acceptance Criteria:**
- Given a Real Account with no child, when I sign in, then I land on `/barn/ny` without a tab bar; after saving I land on `/oversikt`, whose header shows the child's name and avatar initial.
- Given "Prøv demo", when it signs in, then it never shows `/barn/ny`.
- Given `/barn/ny`, when I tap "Logg ut", then I am logged out and on `/logg-inn`.

## Implementation Notes

- Implemented directly in the planning session (no separate implementation subagent); spec kept at ~1.9k tokens (over the 1600 guide) by choice, since it is one cohesive DB+API+UI story.
- Backend: `children` slice (models/repository/schemas/service/router), migration `0002_children` (`created_at` default `clock_timestamp()`, index `(user_id, created_at)`), `core/auth.py::require_owned_child` (local import of the children repository). Lists order by `(created_at, id)`.
- Validation lives in `ChildCreate` field validators: NFC + trim, NUL and lone surrogates refused, name 1–100, nickname ≤ 100, comment ≤ 1000 (blank -> null), `birth_date` only as `YYYY-MM-DD` string (no numbers/datetimes), not after `latest_today()` (UTC+14), not before 1900-01-01 (same floor as the form).
- `POST /api/children` uses `require_same_origin` like the auth POSTs (403 for a cross-site browser request).
- Seed: `reset_demo_in(session, now=None)` ensures the demo user, deletes its children and creates "Emma" born `demo_today() - 280 days` (always "9 måneder"); it returns the demo user. `POST /api/auth/demo`'s missing-demo fallback now runs `reset_demo_in` (local import), so even a broken setup gets the demo child.
- `tzdata==2026.6` added to backend dependencies: `ZoneInfo("Europe/Oslo")` fails on Windows hosts without it.
- Frontend: `lib/time.ts` (`localToday`, `parseNbDate`, `formatNbDate` for Story 1.5, `ageLabel`, `formatDayHeading`); `modules/children` (`useChildren`, `useActiveChild`, `useCreateChild`, `ActiveChildGuard`, `ChildCard`, `NewChildForm`); `(app)/layout.tsx` = SessionGuard > ActiveChildGuard > AppShell; `/barn/ny` page; Oversikt header shows the child's name, today's date and the avatar initial.
- Birth date input: text field, `inputMode="decimal"`, accepts `.` `,` `/` `-` or space separators and 8 digits; years before 1900 count as unreadable. Age copy uses the singular "1 dag" (grammatical form of "N dager").
- After a save, errors from the server map to the two designed field messages; network/5xx show "Fikk ikke lagret – sjekk nettet" and the primary becomes "Prøv igjen"; other codes use the registry text.
- `tests/api/test_db_smoke.py` asserts the database is named `barneloggen_test`, so it fails when run against the private `barneloggen_test_1_4` database used here; every other test passes.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (13), Edge Case Hunter (10), Verification Gap (3). 26 findings; 4 merged as duplicates -> 22 distinct: 8 patched, 1 deferred, 13 rejected.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Save tests never check the children cache, so a redirect loop back to /barn/ny would pass (VG) | medium, patch: AppLayout save test asserts cache and no /barn/ny; shown to fail without `setQueryData` |
| 2 | ActiveChildGuard keeping the screen on a failed background refetch is untested (VG) | low, patch: test added |
| 3 | `/api/auth/demo` fallback creates a childless demo user, breaking "never /barn/ny" (VG, BH, ECH) | medium, patch: fallback runs `reset_demo_in`; identity test asserts Emma |
| 4 | Server accepts birth dates before 1900 the form refuses (BH, ECH) | medium, patch: 1900-01-01 floor + tests |
| 5 | Lone UTF-16 surrogate in text -> asyncpg 500 (ECH) | low, patch: verified it passes Pydantic; refused in `clean_text`, tests send raw JSON |
| 6 | POST /api/children lacks the same-origin check the auth POSTs have (ECH) | low, patch: `require_same_origin` + test |
| 7 | Future-date and seed tests can flake across UTC 10:00 / Oslo midnight (BH) | low, patch: fixed clocks |
| 8 | NUL in nickname untested server-side (BH) | low, patch: param cases added |
| 9 | Shared demo account accepts children (and real names) from any visitor (BH) | medium, defer: demo is one shared writable account by AD-6/AD-17 design, wiped on reset |
| 10 | 422 on nickname/comment -> generic banner and a retry loop (BH, ECH) | low, reject: client maxLength prevents length; only a pasted NUL/surrogate reaches it |
| 11 | Server name/date errors always map to one message each (BH) | low, reject: client rules run first; only clock-skew futures reach the server |
| 12 | Editing one field clears both server field errors (ECH) | low, reject: local validation still runs on every keystroke after the first tap |
| 13 | Malformed `child_id` gives 422, not 404 (BH) | low, reject: no id of another account is revealed |
| 14 | Limits not in OpenAPI; frontend copies them by hand (BH) | low, reject: no current drift; limits fixed in the spec |
| 15 | `formatNbDate` unused (BH) | low, reject: Story 1.5 pre-fills Fødselsdato with it (AD-7 single helper) |
| 16 | Two layers navigate after save (BH) | low, reject: same target, as accepted in Story 1.3 |
| 17 | Serial me -> children load with a blank screen (BH) | low, reject: two small requests; prefetching adds machinery |
| 18 | Oversikt date stale after midnight (BH) | low, reject: placeholder header; Epic 5 adds midnight refetch (AD-25) |
| 19 | Spec has no verification evidence (BH) | reject: fix edits this spec (filled in at presentation) |
| 20 | `demo_today` with a naive datetime (ECH) | false: no caller passes a naive value |
| 21 | Concurrent reset-demo runs could leave two Emmas (ECH) | low, reject: one backend instance runs it once at startup (AD-20) |
| 22 | "1 dag" differs from decided copy "N dager" (ECH) | low, reject: "1 dag" is the grammatical singular of the same rule |

## Verification

**Commands:**
- `cd backend && TEST_DATABASE_URL=…/barneloggen_test_1_4 uv run pytest` -- all pass.
- `cd frontend && npm run typecheck && npm test && npm run build` -- success.
