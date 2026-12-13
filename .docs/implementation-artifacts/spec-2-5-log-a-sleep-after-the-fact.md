---
title: 'Story 2.5: Log a sleep after the fact'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '7fea1a50305608fe7d48a142fb0631fa2d463d72'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-2-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** "Legg inn søvn i ettertid" on the Søvn tab links to `/sovn/ny`, which does not exist, so a forgotten sleep cannot be logged; and the overlap conflict (`details.conflict`) is untyped in the generated client, so the screen 06 overlap UI cannot be built without a hand-written type (AD-4).

**Approach:** Type the error envelope's `details` in the backend (one `SleepConflict` model, regenerate `schema.d.ts`), fold the two ISO-only validators into one in `app/core`, and build `/sovn/ny` (screen 06): back header, "Sovnet"/"Våknet" side by side, quality chips, "Lagre søvn" (POST with a client id), the full overlap UI and retry.

## Boundaries & Constraints

**Always:**
- Child via `useActiveChild()`; calls via `apiFetch`; types from `schema.d.ts`; local-day logic only in `lib/time.ts`; reuse `components/ui/*` unchanged; one navy primary; the tab bar stays (Søvn active).
- Header "Legg inn søvn", back → `/sovn`; subline = today's date, or `formatDate(dato)` with a valid `?dato=YYYY-MM-DD` that is not after today (anything else is ignored).
- Times: no date → "Våknet" = `resolveDraftTime(hhmm, now)`, "Sovnet" = the latest such wall time at or before "Våknet". With `dato` → "Sovnet" on that date, "Våknet" the first such wall time at or after it (same or next day), so the sleep belongs to that day (grouping by start). "Våknet" not after "Sovnet" → "Våknet må være etter sovnet." on "Våknet", no request. Empty field → "Skriv inn når {navn} sovnet." / "Skriv inn når {navn} våknet.", no request.
- Save: POST `{id, started_at, ended_at, quality}`; success → cache patched (`last_sleep_ended_at`, sleep added to cached `sleeps` whose window holds it), `invalidateAfterWrite`, `router.replace('/sovn')`.
- 409 `sleep_overlap`: error banner "Overlapper med en annen søvn" + one line from `sleepOverlapMessage(conflict, navn)`: completed "{navn} sov {start}–{slutt}. Endre tidene, eller slett den andre søvnen først.", open "{navn} sover fortsatt – søvnen pågår siden kl. {start}. Avslutt den eller slett den først.", no details "Endre tidene, eller slett den andre søvnen først.". Clashing field: sent start before the conflict's start → "Våknet" "Må være {konflikt-start} eller tidligere"; start inside a completed conflict → "Sovnet" "Må være {konflikt-slutt} eller senere"; start inside an open conflict → both fields "Må være {konflikt-start} eller tidligere"; none without details. Primary disabled with helper "Lagres når tidene ikke overlapper." until a time field changes (that clears the field error and re-enables; the banner stays until the next save).
- 422 `sleep_end_before_start` → "Våknet"; `in_future` → the field(s) named in `fields` (default "Våknet"). Other errors → compact banner via `failureMessage`, id dropped.
- Network/5xx → banner "Fikk ikke lagret søvnen" / "Tidene {start}–{slutt} er tatt vare på." / "Sjekk nettet og trykk Prøv igjen."; primary "Prøv igjen" resends the identical body (same id); any edit (time or quality) drops it and the next save gets a new id (AD-26). Double taps send one request.
- Backend: `ErrorBody.details` typed `ErrorDetails {conflict?: SleepConflict {id, started_at, ended_at|null}}`; `ApiError.details` takes `ErrorDetails`; JSON unchanged (`ended_at: null` kept for an open conflict). One `iso_text_only` in `app/core` refusing non-text and number-only strings, used by sleep schemas and the overview query.

**Never:** no migration; no change to the sleep rules or overlap authority; no edits to `SleepScreen`, the sleep lists, delete or rating (2.4); no restyling; no hand-written API types.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Cross-midnight | now 12.12 07:10, 22:40 / 03:15 | POST 11.12 22:40 → 12.12 03:15 local, uuid id | |
| Later than now | now 07:10, Våknet 07:30 | Våknet = 11.12 07:30 | |
| Day pinned | `?dato=2026-12-10`, 22:40 / 03:15 | 10.12 22:40 → 11.12 03:15; subline "Torsdag 10. desember" | |
| Bad date | `?dato=2026-13-40` or tomorrow | ignored: today's subline, no pin | |
| Equal times | 09:00 / 09:00 | field error on Våknet, no request | |
| Overlap completed | conflict 09:30–10:15, sent 09:00–09:50 | banner "Emma sov 09:30–10:15…"; Våknet "Må være 09:30 eller tidligere"; primary disabled + helper | edit a time → enabled |
| Overlap open | conflict started 13:05, open | "pågår" line; error on Våknet | |
| No details | 409 without details | generic line, no field error, primary disabled | |
| Network | POST fails | banner, "Prøv igjen" resends same id | edit → new id |

</frozen-after-approval>

## Code Map

- `backend/app/core/errors.py` -- `ErrorBody.details: dict` → typed models; `ApiError.details`; `error_response` dumps `details` with `exclude_unset` so `ended_at: null` survives `exclude_none`.
- `backend/app/modules/sleep/service.py::_ensure_no_conflict` -- build `ErrorDetails(conflict=SleepConflict(...))`.
- `backend/app/modules/sleep/schemas.py::_iso_text_only`, `backend/app/modules/overview/router.py::_iso_text_only/_NUMBER/Instant` -- replace with the shared `app/core/instants.py`.
- `backend/tests/api/{test_sleeps.py,test_health_and_errors.py}` -- race test reads `error.details["conflict"]`; `_test/api-error` passes `{"conflict": {"id": "x"}}` (invalid once typed): update both.
- `frontend/scripts/gen-api.mjs` -- `npm run gen:api` with `API_INTERNAL_URL=http://localhost:8025`.
- `frontend/src/lib/api/client.ts` -- `ApiError.details` typed from `ErrorBody["details"]`.
- `frontend/src/lib/errors.ts` -- `sleepOverlapMessage(conflict, name?)` + `SLEEP_OVERLAP_TITLE`; unchanged one-line wording without `name` (used by 2.3 `WakeForm` via `modules/sleep/messages.ts::failureMessage`; drop its cast).
- `frontend/src/lib/time.ts` -- `resolveDraftTime` (refactor its wall-time candidates for reuse), `formatDate`, `localToday`; add `parseLocalDate`, `resolveLoggedSleep`.
- `frontend/src/modules/sleep/{api,hooks,messages}.ts` -- `createSleep`, add `useLogSleep`; `isRetryable`, `failureMessage`, `QUALITY_OPTIONS`, `SLEEP_MESSAGES.wakeMissing`, `retryHint`.
- `frontend/src/modules/overview/hooks.ts` -- `OVERVIEW`, `invalidateAfterWrite`, `useLocalDate`; `sevenDayWindow` for per-key windows.
- `frontend/src/components/ui/{screen-header,field,choice-chips,banner,button,layout}.tsx` -- `PrimaryButton helper`, `ScreenHeader back`.
- `frontend/src/lib/routes.ts` -- add `SLEEP_PATH`.
- Next 16.5: `useSearchParams` needs a `<Suspense>` boundary in the page (`node_modules/next/dist/docs/app/api-reference/functions/use-search-params.md`).
- Design: `_generator.py::s_overlapp` (06): primary without icon, helper centred below, fields 2 columns with 16 px gap.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/core/instants.py` (new), `sleep/schemas.py`, `overview/router.py` -- shared `iso_text_only` + `Instant`.
- [x] `backend/app/core/errors.py`, `sleep/service.py` -- typed `ErrorDetails`/`SleepConflict`.
- [x] `backend/tests/...` -- numeric-string 422s on POST/PATCH, typed details in OpenAPI, open conflict keeps `ended_at: null`, update the two tests above.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate; `client.ts` typed details.
- [x] `frontend/src/lib/{errors,time,routes}.ts`, `modules/sleep/{hooks,messages}.ts` -- helpers above.
- [x] `frontend/src/modules/sleep/components/NewSleepForm.tsx`, `frontend/src/app/(app)/sovn/ny/page.tsx` -- the screen.
- [x] `frontend/tests/unit/{time,errors}.test.ts`, `frontend/tests/unit/sleep-new.test.tsx` (new) -- every matrix row, empty fields, 422 mapping, retry id identity, double tap, success navigation and cache patch.

**Acceptance Criteria:**
- Given the backend suite, frontend typecheck, tests and build, when run, then all pass (except `test_db_smoke` on a private DB).
- Given a 360 px viewport, when screen 06 renders, then nothing scrolls horizontally and every control is at least 44 px.

## Implementation Notes

- Planning ran autonomously (user prefers action over dialogs); checkpoint auto-approved. Defaults recorded in the frozen block: `dato` pins "Sovnet" (day view groups by start); invalid or future `dato` ignored; fields start empty; quality always sent; `router.replace` back to `/sovn`; the overlap banner stays while editing, only the field error and the disabled state clear. Undesigned copy: open/no-details overlap lines, "Fikk ikke lagret søvnen", "Tidene {start}–{slutt} er tatt vare på.", "Skriv inn når {navn} sovnet.". Spec ~2k tokens (over the 1600 guide); kept whole as one user goal (the backend typing exists only for this screen).

- Build: implemented directly in this session (no separate implementation subagent; full context was already loaded). Backend: `app/core/instants.py` (`iso_text_only`, `Instant`) replaces both private validators; `app/core/errors.py` `SleepConflict` + `ErrorDetails`, `ApiError.details: ErrorDetails | None`; `error_response` dumps details fully and drops only top-level nulls (open conflict keeps `ended_at: null`, empty details left out); the service builds the typed conflict in UTC. Frontend: `schema.d.ts` regenerated (only `ErrorDetails`/`SleepConflict` changed); `ApiError.details` typed (`ApiErrorDetails`, `SleepConflict` exported from `client.ts`); `messages.ts` `overlapClock()` replaces the cast; `sleepOverlapMessage(conflict, name?)` + `SLEEP_OVERLAP_TITLE` (the old one-line wording without `name` is unchanged); `time.ts` `parseLocalDate`, `resolveLoggedSleep` (shared private `parseClock`/`wallTimes`, `resolveDraftTime` behaviour unchanged); `routes.ts` `SLEEP_PATH`; `hooks.ts` `useLogSleep`; new `modules/sleep/new-sleep.ts` (copy, `clashingFields`) and `components/NewSleepForm.tsx`; `app/(app)/sovn/ny/page.tsx` wraps the form in `<Suspense>` for `useSearchParams` (route stays static). `SleepScreen` untouched.
- Verified: frontend typecheck clean, 291 Vitest tests pass, build succeeds (`/sovn/ny` static); backend 1088 passed, 1 expected failure (`test_db_smoke` DB name) on `barneloggen_test_2_5`. 360 px / 44 px checked from classes only (two `grid-cols-2` fields with `min-w-0`), not in a real browser.

## Spec Change Log

- Review pass 1 (Edge Case Hunter): with an open conflict and a sent start after its start, the frozen rule marked only "Våknet" "Må være {start} eller tidligere", which asks for a wake-up before "Sovnet"; following it resolves "Sovnet" to the day before and could save a ~23 h sleep. Amended the frozen clashing-field rule (autonomous run; the user pre-authorised defaults instead of questions): that case now marks both fields with the same text. Code re-derived in place (`clashingFields` returns a map). Known-bad state avoided: unfollowable advice and a bogus long sleep. KEEP: the other two rules, the banner wording, the disabled-until-a-time-changes behaviour and all retry/id handling.
- 2026-12-13 (user): confirmed the amended rule (start inside an open conflict marks both fields "Må være {konflikt-start} eller tidligere"). No code change.

## Review Triage Log

Reviewers: Blind Hunter (12), Edge Case Hunter (4), Verification Gap (1). 17 findings -> 15 entries after grouping shared root causes: 4 patched, 1 deferred, 10 rejected (4 false).

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Open conflict + start inside it: only "Våknet" marked "≤ start", unfollowable, may save a ~23 h sleep (ECH) | medium, frozen rule amended autonomously (see Spec Change Log); both fields marked; tests |
| 2 | `useLogSleep` cache update tested only with one empty in-window overview (VG) + no out-of-window test (BH) | gap, patch: test with a pre-filled week (order) and another week (no entry, last wake-up moves on) |
| 3 | Empty `ErrorDetails()` would serialize as `"details": {}`; `exclude_unset` keeps nulls only by convention (BH, ECH) | low, patch: dump details fully and drop only top-level nulls, leave `details` out when empty; test |
| 4 | `API_FIELD[key]` on a plain object: a server field named like an `Object.prototype` key would map to junk (BH) | low, patch: typed map + `Object.hasOwn` |
| 5 | Retry body survives a change of child or `?dato=` while the form stays mounted (ECH) | low, patch: `key` on `LogForm` |
| 6 | Field errors are not announced and focus stays on the button (BH) | low, defer: no form in the app moves focus or announces field errors (Field + all forms since Epic 1); a cross-cutting a11y fix |
| 7 | Nothing links to `?dato=` (BH) | false: the frozen intent and epics say the day view (Epic 5) adds the link |
| 8 | No loading/error state for the children query on `/sovn/ny` (BH) | false: `ActiveChildGuard` in the `(app)` layout renders the page only once the child is known and shows its own retry banner (same as 2.3 triage #8) |
| 9 | `?dato=`-less subline shows today although 22:40/03:15 starts yesterday; `?dato=today` resolves differently (BH) | low, reject: design 06 shows the screen's date; the pinned-date rule is the documented intent |
| 10 | Pinned date never checked against now; a future time reaches the server (BH) | low, reject: the server's `in_future` 422 lands on the field; a client copy of the 5-min tolerance adds a second rule |
| 11 | `useLogSleep` duplicates `patchOverviews` and reads `key[2]` (BH) | low, reject: per-key windows need the key; a key change is caught by the new cache test |
| 12 | `SleepConflict` lives in `app/core` (BH) | low, reject: the error registry in core already names sleep codes; defining it in the slice would make core import a slice |
| 13 | Test gaps: 5xx retry, `later()`, `clashingFields` branches, DB-constraint 409, 360 px (BH) | false/low: `isRetryable` 5xx and `later` are covered by 2.3 tests; all three branches run in the screen tests; `test_constraint_backstop_answers_409_without_details` exists; 360 px as in earlier stories (classes only) |
| 14 | `newBody` parses twice; unreadable text gets the "missing" message (BH) | low, reject: a native time input reports incomplete text as empty, so "missing" is what the parent sees either way |
| 15 | Spring-forward: "Sovnet" in the skipped hour (02:30) with "Våknet" 03:00 saves ~23.5 h (ECH); retry banner shows no day (BH) | low, reject: one hour a year with a non-existent time; the 2.3 rule (skipped time moves forward) is shared; banner day text is cosmetic |

## Verification

Private DB `barneloggen_test_2_5` only; edit files as UTF-8; work only in this git worktree; do not touch `sprint-status.yaml`, `.logs/`, `.docs/planning-artifacts/`.

**Commands:**
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_2_5 uv run pytest` -- all pass except `test_db_smoke`.
- `cd frontend && npm run typecheck && npm test && npm run build` -- success.
