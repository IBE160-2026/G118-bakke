---
title: 'Retro action 7: retry-safe child creation (AD-26)'
type: 'bugfix'
created: '2026-12-13'
status: 'done'
baseline_commit: '247e5acd0f9284bec999a496de02e360c159693c'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/spec-1-4-add-the-first-child.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `POST /api/children` has no client id. If the reply to "Lagre og start" is lost after the server stored the child, "Prøv igjen" stores a second child, and the app keeps showing the first (earliest) one with the old values. Deferred from Story 1.4; retro 2026-12-13 action item 7.

**Approach:** Apply AD-26 to children exactly as sleeps and meals do: `ChildCreate` takes an optional client `id`; the server looks it up before locking and inserting, answers 200 with the stored child for the same user and 409 `conflict` for another user. `/barn/ny` makes the id at the first send and reuses it only for a retry of an unchanged payload.

## Boundaries & Constraints

**Always:**
- Server order: id lookup → lock the owning user row (`FOR NO KEY UPDATE`) → id re-check → insert. Lock and re-check only when an id is sent, so concurrent retries with one id give one 201 and one 200, never a 23505.
- "Same child" in AD-26 reads as "same owning user" for children. Replay returns the stored child as it is now (after any PATCH) and ignores the payload.
- 201 for a new child, 200 for a replay; the OpenAPI document lists both; `schema.d.ts` is regenerated.
- Client: a retryable failure (no `ApiError`, `network_error`, or status ≥ 500) keeps the sent body. The next save reuses it only when the trimmed payload (name, birth date, nickname, comment) equals the kept one; otherwise it gets a new id. Success and non-retryable errors drop it. A double tap sends one request.
- The children cache never holds the same id twice after a save.

**Never:**
- No migration (`children.id` is already a UUID primary key with no server default to change). No change to `ChildUpdate`, PATCH, the seed's call shape, or the form's copy, banner, button label or field markup (another branch is editing field focus and `aria-invalid`).
- Do not touch `frontend/src/lib/time.ts`, `backend/app/modules/meals/schemas.py`, `sprint-status.yaml`, `deferred-work.md`, `.logs/`, planning artifacts.
- No names or other child values in logs.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| No id | body without `id` | 201, server-made id; two such posts make two children | N/A |
| Client id | new `id` | 201, child has that id | N/A |
| Retry | same `id`, same user, same body | 200, stored child; still one child | N/A |
| Retry, other body | same `id`, same user, different name/date | 200, stored child unchanged; payload ignored | N/A |
| Other user's id | `id` of another account's child | 409 `conflict`; nothing stored; other child unchanged | same as meals/sleeps |
| Concurrent retries | two creates, one `id`, at once | one 201 + one 200, one row | user-row lock serializes |
| Lost reply in UI | first POST stored, reply lost | banner + "Prøv igjen"; retry sends the same id; lands on `/oversikt`; one child | N/A |
| Edit after failure | change any field, save | new id | N/A |
| Edit while sending | change a field before the failure returns, save | new id | N/A |
| Non-retryable error | 409/other code, save again unchanged | new id | banner as today |

</frozen-after-approval>

## Code Map

- `backend/app/modules/children/schemas.py::ChildCreate` -- add `id: uuid.UUID | None` with the AD-26 description (copy `SleepCreate.id`).
- `backend/app/modules/children/repository.py` -- add `get_any_user(session, child_id)` (`populate_existing`) and `lock_user(session, user_id) -> bool` (`select(User.id)…with_for_update(key_share=True)`, as `sleep/repository.py::lock_child`).
- `backend/app/modules/children/service.py` -- keep `create_child(...) -> Child` (seed and ~30 test call sites) and make it use `data.id or uuid4()`; add `create_or_replay(...) -> tuple[Child, bool]` with `_replay` (pattern: `sleep/service.py::create_sleep`, `_replay`). Lost user row after the lock → 401 `unauthorized`.
- `backend/app/modules/children/router.py::create_child` -- call `create_or_replay`, set 200 on replay, add `responses={200: …}` (pattern: `sleep/router.py`).
- `backend/tests/api/test_children.py` -- `signed_in`/`real_user` fixtures; concurrency pattern from `tests/api/test_sleeps.py::committed_child`, `_create_and_commit`.
- `frontend/src/lib/api/schema.d.ts` -- regenerate with `scripts/gen-api.mjs` (`API_INTERNAL_URL` may be a `file:` URL to a dumped `app.openapi()`).
- `frontend/src/lib/client-id.ts::newClientId` -- reuse.
- `frontend/src/modules/children/components/NewChildForm.tsx::onSubmit` -- submission logic only; slice-local `isRetryable` (same rule as `sleep/messages.ts`; slices do not import each other's messages).
- `frontend/src/modules/children/hooks.ts::useCreateChild` -- dedupe by id in `setQueryData`.
- `frontend/tests/unit/children.test.tsx` -- fetch-mock pattern; the "saves trimmed values" body assertion must now allow `id`.
- `frontend/tests/e2e/signup.spec.ts`, `support.ts`, `playwright.config.ts` -- sign-up headers trick, `checkScreen`, project per spec.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/modules/children/{schemas,repository,service,router}.py` -- optional id, lookup, user lock, replay, 201/200.
- [x] `backend/tests/api/test_children.py` -- every server matrix row, plus a retry body that breaks the schema rules is 422.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.
- [x] `frontend/src/modules/children/components/NewChildForm.tsx`, `hooks.ts` -- id at first send, kept body, payload comparison, in-flight guard, cache dedupe.
- [x] `frontend/tests/unit/children.test.tsx` -- client matrix rows, double tap, cache dedupe.
- [x] `frontend/tests/e2e/new-child-retry.spec.ts`, `frontend/playwright.config.ts` -- sign up, lose the first reply (`route.fetch()` then `route.abort()`), "Prøv igjen", one child, same id in both POSTs.

**Acceptance Criteria:**
- Given a Real Account on `/barn/ny`, when the first save's reply is lost and I tap "Prøv igjen", then I land on `/oversikt` and `GET /api/children` lists exactly one child.
- Given the existing children, sleep, meals and schema-sync tests, when they run, then they pass unchanged except the one body assertion that now includes `id`.

## Design Notes

Payload comparison instead of edit tracking: it needs no change to the four `onChange` handlers, and it covers an edit made while the request is in flight. An edit that is typed back to the same trimmed value reuses the id; that is the "unchanged payload" AD-26 allows, and it cannot drop an edit.

Schema validation (FastAPI/Pydantic) still runs before the lookup, as for sleeps. For children every rule lives in the schema, and an unchanged payload that passed once still passes (the birth-date ceiling only moves later), so only a changed body can be refused, and a changed body is not a retry.

## Implementation Notes

- Planning gates (no dialog, by the user's standing instruction): spec ~1.95k tokens, over the 1600 guide; kept whole because it is one cross-layer goal and a split would need `deferred-work.md`, which this branch must not touch. Checkpoint 1 taken as "Approve and continue". No Open Questions: every choice is recorded above.
- Backend: `ChildCreate.id` (AD-26 description as `SleepCreate.id`); `repository.get_any_user` (`populate_existing`) and `lock_user` (`FOR NO KEY UPDATE` on `users`); `service.create_or_replay` = lookup -> lock -> re-check -> `create_child`, only when an id is sent; a user row gone after the lock is 401 via `core.auth.unauthorized()`. `create_child` keeps its signature (seed and test call sites unchanged) and uses `data.id or uuid4()`. Router answers 200 on replay; OpenAPI lists 200. `service.py` now also imports `ChildUpdate`, which its `update_child` annotation already named.
- Frontend: `NewChildForm.tsx` exports slice-local `isRetryable` and `samePayload`; `onSubmit` keeps the sent body in a ref after a retryable failure, reuses it only when `samePayload`, clears it at every send, and guards a double tap with an `inFlight` ref. `useCreateChild` replaces a child the cache already holds instead of appending it. No copy, banner, label or field markup changed.
- Tests: 10 server tests (matrix rows, PATCH-then-replay, 422 retry body, malformed id 422, 401 for a gone user, concurrency made deterministic with an `asyncio.Barrier` after each task's first lookup); 21 client tests (lost reply x3 failure kinds, two failures in a row, edit-after-failure x4 fields, typed-back reuse, edit while sending, non-retryable, double tap, cache dedupe, rule tables); E2E `new-child-retry.spec.ts` (project `new-child-retry-390`). Mutation checks: removing the user lock or the re-check fails the concurrency test; removing the `inFlight` guard fails the double-tap test; reusing the kept id regardless of payload, or appending without dedupe, fails 6 client tests.
- Known edge, per the spec's rule: a 2xx that is not JSON surfaces as `internal_error` with status < 500, so it is not retryable and the next save gets a new id.
- Review: the two deferred entries (#1, #12 in the triage log) are not written to `deferred-work.md`, which this branch must not touch; they go to the user in the final report.
- Verification (2026-12-13, after the review patches): backend subset 299 passed (`barneloggen_test_child`); `schema.d.ts` regenerated from the patched app matches the committed file; vitest 22 files / 652 passed; typecheck and build OK; Playwright on `bl-e2e-child` (:3200, Mock Mode) 3 passed (grading-path, signup-390, new-child-retry-390); stack taken down. No migration.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (11), Edge Case Hunter (4), Verification Gap (0 gaps, 1 other). 16 findings, two split into two claims each -> 18 rows: 4 patched (#8, #9, #10-11, #15), 2 deferred (#1-4, #12), 8 rejected (#18 false).

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | A lost reply, then an edit, then save: new id -> second child; the earliest (stale) child stays active and children have no DELETE (VG) | medium, defer: pre-existing (before this change every retry duplicated); the user's rule and the frozen matrix say "new id after any change". Possible fix later: with a kept body and a changed payload, GET the kept id and PATCH the change instead of POSTing |
| 2 | Same as #1, with "Prøv igjen" still on the button after the edit (BH) | grouped with #1 |
| 3 | Same as #1 (ECH, guard: GET kept id then PATCH) | grouped with #1 |
| 4 | AC "lost reply -> one child" broken when the user edits before "Prøv igjen" (ECH claim) | grouped with #1; the AC has no edit, and the code meets it (E2E) |
| 5 | A resend with the kept id that gets a non-retryable answer (2xx non-JSON, proxy 4xx) drops the id (BH) | low, reject: needs a lost reply plus a non-envelope answer on the resend; the frozen rule (same as sleeps and meals) drops on non-retryable errors, and the fix adds a branch |
| 6 | Same as #5 (ECH) | low, reject: as #5 |
| 7 | Retryable-then-non-retryable resend untested (BH, second half of the client-test finding) | low, reject: tests the behaviour rejected in #5 |
| 8 | Two retryable failures in a row untested (BH) | low, patch: test added (three POSTs, one id) |
| 9 | `create_child` takes a client id with no AD-26 check; docstring silent (BH) | low, patch: docstring says so (an existing id fails the insert, 409 via the global 23505 handler, not 500) |
| 10 | Concurrency test may pass without the lock when the first task commits before the second's first lookup (BH) | medium, patch: barrier after each task's first lookup makes the race deterministic |
| 11 | Same as #10 (ECH) | grouped with #10 |
| 12 | Departures from AD-26 ("same user", schema-first, typed-back reuse) not in ARCHITECTURE-SPINE (BH) | low, defer: recorded in this spec's Boundaries and Design Notes; the spine is a planning artifact this branch must not touch. Follow-up: add FR-2/children and the "same owning user" reading to AD-26 |
| 13 | Retro item 7, deferred-work 1.4 entry and sprint status not closed (BH) | low, reject: user-owned tracking files, closed by the user after merge |
| 14 | `isRetryable` now in three slices (BH) | low, reject: slice-local by the convention set in Story 3.2; one shared copy means editing sleep and meals |
| 15 | E2E does not record 5xx API responses as problems (BH) | low, patch: same listener as `signup.spec.ts` |
| 16 | E2E leaves one Real Account per run on the stack (BH) | low, reject: same design as `signup.spec.ts` (documented in `playwright.config.ts`) |
| 17 | Spec has no verification evidence; no deploy step (BH) | reject: evidence is filled in at presentation; deploying is out of scope by the user's rules |
| 18 | `get_any_user` reads as "get any user" (BH) | false: follows `sleep/repository.py::get_any_child` ("of any child" -> "of any user"); takes `child_id` and returns `Child | None` |

## Verification

The machine has little memory: run only the commands below, never the whole pytest suite. The private test database `barneloggen_test_child` already exists. The main checkout's `.env` holds a real key: never read, copy or use it (this worktree has none, so the stack runs in Mock Mode). Leave the `barneloggen-*` and `bl-e2e-a11y` containers and port 3100 alone.

**Commands:**
- `cd backend && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_child uv run pytest tests/api/test_children.py tests/api/test_sleeps.py tests/api/test_meals.py tests/api/test_cli_and_seed.py tests/unit/test_schema_sync.py` -- all pass.
- Regenerate the client types: dump `create_app().openapi()` to `<scratch>/api/openapi.json`, then `cd frontend && API_INTERNAL_URL=file:///<scratch> npm run gen:api`; `git diff frontend/src/lib/api/schema.d.ts` shows only the `ChildCreate.id` and the POST 200 response.
- `cd frontend && npx vitest run && npm run typecheck && npm run build` -- success, once each.
- E2E against a private stack from the worktree root: `export OPENROUTER_API_KEY= FRONTEND_PORT=3200; docker compose -p bl-e2e-child up --build -d --wait`; then `cd frontend && E2E_BASE_URL=http://localhost:3200 E2E_COMPOSE_PROJECT=bl-e2e-child npx playwright test tests/e2e/new-child-retry.spec.ts tests/e2e/signup.spec.ts` -- pass; finally `docker compose -p bl-e2e-child down -v --rmi local` from the worktree root.
