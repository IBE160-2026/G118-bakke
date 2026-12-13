---
title: 'Story 2.3: Start a sleep and record the wake-up'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '4b840dafbc7c3fefabc1aaeae4dc1d120adb5e7a'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-2-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Søvn tab is a placeholder: a parent cannot start a sleep with one tap, see it running, or record when the child woke (also the next morning), although the sleep API (2.1) and the shared overview read (2.2) exist.

**Approach:** Build the top part of the two Søvn tab states (screens 19 awake and 05 sleeping) on `useOverview()`: one-tap "Start søvn" (POST with a client id), the dashed live sleep card with a minute-floored running duration, and the wake-up form ("Våknet kl." + quality chips + "Lagre oppvåkning", PATCH). Add `resolveDraftTime` to `lib/time.ts`. Frontend only; the sleep lists, quality-on-card and delete are Story 2.4, `sovn/ny` is 2.5.

## Boundaries & Constraints

**Always:**
- Child only via `useOverview()`/`useActiveChild()` (AD-5); all calls through `apiFetch`; types from `schema.d.ts`; role colours only via `roles.ts`; reuse `components/ui/*` unchanged; one navy primary per screen.
- Awake: subline "{navn} har vært våken i {varighet}" from `last_sleep_ended_at`; the date (`formatDayHeading`) when there is none or it is 24 h or more ago. Primary "Start søvn" (moon); secondary "Legg inn søvn i ettertid" (clock) links to `/sovn/ny`.
- Start: POST `{id, started_at: now}`; the cache switches to the sleeping state at once (`open_sleep` set), then `invalidateAfterWrite(…, "sleep", childId)`.
- Sleeping: subline = date. Live card: 22 px radius, sleep fill, 2 px dashed sleep-ink edge, moon + "Sover nå", Display-type duration floored to whole minutes and ticking, "Startet kl. {tt:mm}". Below: "Våknet kl." (time input) following the clock until edited, note "Satt til nå. Trykk for å endre." (hidden once edited); chips "Hvordan var søvnen?" Rolig / Urolig / Ikke vurdert starting at the open sleep's quality; primary "Lagre oppvåkning" (sun).
- Save: untouched field → `ended_at` = the exact instant of the tap; edited → `resolveDraftTime(hhmm, now)` (latest local hh:mm:00 at or before now; on a DST fall-back day the later of two equal wall times). PATCH sends `ended_at`, plus `quality` only if it differs from the open sleep's. Success: cache `open_sleep` null and `last_sleep_ended_at` updated, then invalidate.
- Errors: 422 `sleep_end_before_start`/`in_future` → message on the field; 409 `sleep_overlap` → banner via `sleepOverlapMessage`; `sleep_already_completed`/`not_found` (another device) → banner and refetch; empty time field → "Skriv inn når {navn} våknet." on the field, no request. Network/5xx → banner "Fikk ikke lagret oppvåkningen" / "Våknet kl. {tt:mm} er tatt vare på." / "Sjekk nettet og trykk Prøv igjen.", the field freezes at the sent time, and the primary becomes "Prøv igjen" (retry) resending the identical body until the user edits. Start network failure: banner "Fikk ikke startet søvnen" / "Starttid kl. {tt:mm} er tatt vare på." / same next-step line; primary "Prøv igjen" resends the same `id` and `started_at` (AD-26); other start errors show their message, drop the id and refetch.
- Overview load failure with no data → error banner with "Prøv igjen" (refetch); while loading only the header shows.

**Never:** no backend change, migration or `schema.d.ts` regeneration; no sleep list, footnotes, card chips or delete (2.4); no `sovn/ny` page (2.5); no local-day logic outside `lib/time.ts`; no restyling of shared components.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Awake | last sleep ended 14:30, now 15:40 | "Emma har vært våken i 1 t 10 min" | |
| No sleep yet | `last_sleep_ended_at` null | subline "Lørdag 12. desember" | |
| One tap | tap "Start søvn" | POST `{id: uuid, started_at: now}`; sleeping state | |
| Live | started 13:05, now 14:30:59 | "1 t 25 min", "Startet kl. 13:05"; 14:31 → "1 t 26 min" | |
| Cross-midnight | started 22:40, now 07:10, set 03:15 | PATCH `ended_at` = today 03:15 local; 4 t 35 min | |
| Later than now | now 07:10, set 07:30 | resolves to yesterday 07:30 | server 422 → field |
| Quality | chose "Rolig" | PATCH also `quality: "calm"`; unchanged → omitted | |
| Network fail | PATCH fails | banner, field keeps time, "Prøv igjen" resends identical body | |
| Done elsewhere | 409 `sleep_already_completed` | banner, overview refetched | |

</frozen-after-approval>

## Code Map

- `frontend/src/app/(app)/sovn/page.tsx` -- placeholder to replace with the screen.
- `frontend/src/modules/overview/{api,hooks}.ts` -- `useOverview()` (`data`, `child`, `refetch`), `invalidateAfterWrite`, `OVERVIEW`, `Overview`/`Sleep` types.
- `frontend/src/lib/time.ts` -- add `resolveDraftTime`, `elapsedMinutes`; reuse `formatClock`, `formatDuration`, `formatDayHeading`.
- `frontend/src/lib/errors.ts` -- `errorMessage(code)`, `sleepOverlapMessage({start, end})`.
- `frontend/src/lib/api/client.ts` -- `apiFetch`, `ApiError` (`code`, `status`, `details.conflict`).
- `frontend/src/components/ui/{button,field,choice-chips,banner,layout,screen-header}.tsx`, `pictograms.tsx` (moon, sun, clock, retry), `roles.ts` (`ROLE_CLASS.sleep`).
- `frontend/src/lib/routes.ts` -- add `SLEEP_NEW_PATH = "/sovn/ny"`.
- Backend `app/modules/sleep/*` -- used as-is (POST 201/200 retry, PATCH rules, error codes).
- Tests: `frontend/tests/unit/overview.test.tsx` (fetch stub, fake Date, QueryClient wrapper), `time.test.ts`.
- Design: `_generator.py` `s_sovn` (05), `s_sovn_vaaken` (19); `DESIGN.md` Display only for the live duration.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/lib/time.ts` -- `resolveDraftTime(hhmm, now): Date | null`, `elapsedMinutes(fromIso, now)` -- shared with 2.5 and the live timer.
- [x] `frontend/src/lib/client-id.ts` -- `newClientId()` (randomUUID, getRandomValues v4 fallback for non-secure contexts).
- [x] `frontend/src/lib/use-now.ts` -- `useNow(stepMs)` ticking clock, re-checked on focus/visibility.
- [x] `frontend/src/modules/sleep/{api,hooks}.ts` -- `createSleep`, `updateSleep`; `useStartSleep`, `useEndSleep` with cache update + invalidation.
- [x] `frontend/src/modules/sleep/components/{SleepScreen,LiveSleepCard,WakeForm}.tsx`, `src/app/(app)/sovn/page.tsx`, `src/lib/routes.ts` -- the two states, banners, retry.
- [x] `frontend/tests/unit/time.test.ts`, `frontend/tests/unit/sleep.test.tsx` -- every matrix row, DST fall-back and invalid input for `resolveDraftTime`, field errors, retry identity.

**Acceptance Criteria:**
- Given the full frontend suite, typecheck and build, when run, then all pass; the backend suite is unchanged and passes (except the known DB-name smoke test on a private DB).
- Given a 360 px viewport, when either state renders, then nothing scrolls horizontally and every control is at least 44 px.

## Implementation Notes

- Planning ran autonomously (user prefers action over dialogs): checkpoint auto-approved; defaults recorded here instead of Open Questions: 24 h cap on the awake subline; field follows the clock until edited; exact tap instant for an untouched field; quality sent only when changed; undesigned copy "Fikk ikke startet søvnen", "Fikk ikke lagret oppvåkningen", "… er tatt vare på.", "Sjekk nettet og trykk Prøv igjen.", "Skriv inn når {navn} våknet.". The secondary links to `/sovn/ny`, which 404s until Story 2.5. Spec is ~2.1k tokens (over the 1600 guide); kept whole as one user goal (two states of one screen).
- Build: `useNow(1000)` ticks on whole seconds (and on focus/visibility) in `SleepScreen`; copy and error sorting live in `modules/sleep/messages.ts` (`isRetryable` = network_error or 5xx; `failureMessage` formats a `details.conflict` through `sleepOverlapMessage`). The "allerede avsluttet"/"ikke funnet" and other start failures show as a screen-level notice (survives the awake/sleeping switch, cleared by the next start or save); the wake network banner and overlap banner sit in the form under the live card. After a network failure, a quality-only edit keeps the sent `ended_at`. A wall time skipped by spring-forward moves on by the gap (02:30 -> 03:30, as `Date` does).
- After review: primaries are `disabled` while pending plus a ref guard (isPending reaches the render a tick late); "Våknet kl." stops following the clock on focus; quality is sent only when the parent picked a chip that differs from the server's; tests for the self-ticking clock, double taps, the post-failure save body and notice clearing.
- Verified: frontend typecheck clean, 253 Vitest tests pass, build succeeds; backend 1069 passed, 1 expected failure (`test_db_smoke` DB name) on `barneloggen_test_2_3`. No backend, migration or `schema.d.ts` change. 360 px / 44 px checked from classes and widths only, not in a real browser.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (13), Edge Case Hunter (7), Verification Gap (4). 24 findings -> 19 entries after grouping shared root causes: 6 patched, 0 deferred, 13 rejected (4 false).

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Primaries not disabled while pending; render-time `isPending` guard can let a fast double tap send two POSTs (false overlap banner); no pending look (BH) + double-tap guard untested (VG) | low, patch: `disabled` while pending; tests that two taps send one request |
| 2 | "Våknet kl." keeps following the clock while focused/picker open, so the value can jump under the parent (BH) | low, patch: freeze the field on focus; test |
| 3 | Local quality seeded once from `openSleep.quality`; a refetched quality from another device is overwritten by an untouched form (BH, ECH) | low, patch: send quality only when the parent picked a chip; test |
| 4 | `useNow` re-arming timer untested; tests only advance the clock via focus (VG) | gap, patch: fake-timer test without focus |
| 5 | Save after an edit that cleared a failed save: body (kept `ended_at`) unchecked (VG) | gap, patch: extend the retry test |
| 6 | Clearing the screen notice on the next action untested (VG) | gap, patch: extend the start-failure test |
| 7 | Lost PATCH response: retry gets 409 `sleep_already_completed` and shows a false error (BH, ECH) | false: the retry resends the identical `ended_at`, and PATCH of an equal `ended_at` on a completed sleep returns 200 (Story 2.1) |
| 8 | Children query fails -> child undefined -> bare header, no retry (ECH) | false: `ActiveChildGuard` renders the screen only once the children list is known (and shows its own retry banner); with data, `child` is defined |
| 9 | `useNow` with stepMs 0/NaN loops (ECH) | false: the only caller passes 1000 |
| 10 | "er tatt vare på" but retry data is only component state; lost on tab switch/reload (BH) | low, reject: kept while on the screen, which is what the copy promises at that moment; persistence adds storage for a rare path |
| 11 | 5xx shows "Sjekk nettet" although the network is fine (BH) | low, reject: same grouping as the existing forms ("Fikk ikke lagret – sjekk nettet" for network and 500) |
| 12 | Screen notice never clears on its own (BH) | low, reject: clears on the next action or when leaving the tab; a timer adds state |
| 13 | Whole screen re-renders every second (BH) | low, reject: small tree; a minute-aligned clock would lag the floor of a sleep started mid-minute |
| 14 | Any 422 lands on the time field (BH, ECH) | low, reject: the form sends only a valid `ended_at` and enum quality; other 422s are unreachable |
| 15 | A time later than now resolves to yesterday and yields "Våknet må være etter sovnet." (BH, ECH) | low, reject: the frozen matrix sanctions it ("Later than now ... server 422 -> field") |
| 16 | An open sleep older than 24 h cannot get a wake time more than 24 h back (BH, ECH) | low, reject: rare; fix by delete and re-log (2.4/2.5) |
| 17 | Cached `sleeps` list not patched on start/wake if the refetch fails (BH) | low, reject: no 2.3 screen reads `sleeps`; the invalidation refetches at once |
| 18 | Refetch after `onGone` fails while cached data exists: notice above a stale open sleep (ECH) | low, reject: a second save shows the same notice again; focus refetch recovers |
| 19 | Missing tests for a 401 during a mutation (BH) | low, reject: `apiFetch` handles 401 globally and is tested in `client.test.ts` |

## Verification

Private DB only (`barneloggen_test_2_3`); edit files as UTF-8; work only in the git worktree `C:/Users/micro/IBE160/G118-bakke/.claude/worktrees/agent-a3de4551d52e65e57` (Windows, Git Bash; never the main checkout); do not commit; do not touch `sprint-status.yaml`, `.logs/`, `.docs/planning-artifacts/`. Read `frontend/AGENTS.md` first.

**Commands:**
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- success.
- `cd backend && uv sync && TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test_2_3 uv run pytest` -- all pass except `test_db_smoke`.
