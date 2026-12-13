---
title: "Story 2.4: Rate and delete today's sleeps"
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

**Problem:** The Søvn tab (2.3) shows only the top part: today's completed sleeps are not listed, their quality cannot be set or changed, and a sleep logged by mistake cannot be removed, although the API (2.1: PATCH `quality`, DELETE) exists.

**Approach:** Under the awake actions / wake form, list today's completed sleeps (overview `sleeps[]` with `dayKey(started_at) === localDate`) as white sleep cards with range, duration, delete control and quality chips; a chip tap PATCHes only `quality` (optimistic, reverted with a banner on failure), also for the live sleep's chips; the delete control opens the inline confirm and "Slett" DELETEs. Frontend only.

## Boundaries & Constraints

**Always:**
- Data only via `useOverview()` (child, `localDate`); calls via `apiFetch`; types from `schema.d.ts`; role colours only via `roles.ts`; `DeleteControl`/`DeleteConfirm`/`ChoiceChips`/`Banner` reused; no local-day logic outside `lib/time.ts`.
- Awake: heading "I dag" with right-aligned "{varighet} søvn" (`totalMinutes` of today's sleeps; no total when empty). Sleeping: heading "Tidligere i dag" (no total); omitted entirely when no completed sleep today. Cards in `started_at` order.
- Card (screens 05/19): white, 18 px radius, 14 px inset; 44 px sleep-fill icon square (12 px radius) with moon; range "09:30 – 10:15" (15/600) and duration (13, ink-sub); `DeleteControl` on-surface top right, aria-label "Slett søvn kl. {tt:mm}"; chips Rolig / Urolig / Ikke vurdert (≤ 300 px wide) with the current quality selected; the chip group's label is screen-reader only ("Hvordan var søvnen {range}?").
- Footnotes "Søvnkvalitet kan endres når som helst." / "Tidspunkter rettes ved å slette og legge inn på nytt." below the list area in both states. Awake with no sleep today: "Ingen søvn logget i dag." under "I dag".
- Quality: a tap on an unselected chip (card or live sleep) sends PATCH `{quality}` only; the cached overview shows it at once; on failure the chip reverts (only if not changed again since) and the card (or wake form) shows a banner; the overview is refetched once the child's last quality PATCH settles. "Lagre oppvåkning" sends only `ended_at` (supersedes 2.3's "quality with the wake-up").
- Delete: trash → `DeleteConfirm` "Slette søvn kl. {tt:mm}?" / "Kan ikke angres."; "Avbryt" restores the card and focuses its trash control; "Slett" sends DELETE (confirm pending/disabled meanwhile); success removes the card from the cache, invalidates, and focuses the list heading; failure restores the card with a banner and focuses its trash control.
- Banner copy: network/5xx quality → "Fikk ikke lagret søvnkvaliteten" / "Kvaliteten står som før. Sjekk nettet og prøv igjen."; network/5xx delete → "Fikk ikke slettet søvnen" / "Søvnen er ikke slettet. Sjekk nettet og prøv igjen."; other errors → `failureMessage(error)` and a refetch. The banner sits in the affected card (keyed by sleep id at screen level, so it survives the live → completed switch) and clears on the next action on that sleep.

**Never:** no backend change, migration or `schema.d.ts` regeneration; no delete for the open (live) sleep; no `sovn/ny` (2.5); no edit of times; no visual change to existing shared components.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Awake list | today 09:30–10:15 (45) calm, 13:05–14:30 (85) not_rated | two cards; "2 t 10 min søvn"; "Ikke vurdert" selected on the 2nd, never "Rolig" | |
| Other days | yesterday 22:40 → today 07:10 | not listed (grouped by start day) | |
| Empty | no completed sleep today, awake | "I dag" + "Ingen søvn logget i dag." + footnotes | |
| Rate | tap "Urolig" on a card | PATCH `{quality:"restless"}`; chip selected at once | network: chip back, banner on card |
| Rate live | tap "Rolig" in the wake form | PATCH `{quality:"calm"}` at once; later "Lagre oppvåkning" sends `{ended_at}` | |
| Delete | trash → "Slett" | DELETE `…/sleeps/{id}`; card gone | failure: card back with banner |
| Cancel | trash → "Avbryt" | card back, no request, focus on trash | |

</frozen-after-approval>

## Code Map

- `frontend/src/modules/sleep/components/SleepScreen.tsx` -- add the list section under the top part; holds the per-sleep notice (`{id, title, lines}`) and the quality/delete mutations (screen-level so their callbacks outlive cards).
- `frontend/src/modules/sleep/components/WakeForm.tsx` -- chips become immediate quality PATCHes (value = `openSleep.quality` from the cache); remove `picked` from the wake body; render the per-sleep banner for the open sleep.
- `frontend/src/modules/sleep/{api,hooks,messages}.ts` -- add `deleteSleep`; `useSetSleepQuality(childId, onFailed)` (mutation key `["sleep","quality",childId]`, cancel overview queries, patch `open_sleep`/`sleeps[]` by id, rollback-if-unchanged, invalidate when `isMutating` of that key is 1), `useDeleteSleep(childId)` (remove from `sleeps[]`, invalidate); copy.
- `frontend/src/modules/overview/hooks.ts` -- reuse `useOverview` (`localDate`), `OVERVIEW`, `invalidateAfterWrite`, `totalMinutes`.
- `frontend/src/lib/time.ts` -- reuse `dayKey`, `formatClock`, `formatDuration`.
- `frontend/src/components/ui/choice-chips.tsx` -- add optional `hideLabel` (label `sr-only`), default unchanged; `delete-control.tsx` used as-is (`variant="on-surface"`).
- Tests: `frontend/tests/unit/sleep.test.tsx` (fake server: add DELETE, PATCH per id; update 2.3 tests that sent quality with the wake-up).
- Design: `_generator.py` `s_sovn` (list at y 612–744), `s_sovn_vaaken` (cards 118 px, 10 px gap, chips at +64, delete 6 px from the right edge).

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/modules/sleep/api.ts`, `hooks.ts`, `messages.ts` -- `deleteSleep`, `useSetSleepQuality`, `useDeleteSleep`, banner copy.
- [x] `frontend/src/components/ui/choice-chips.tsx` -- `hideLabel` prop.
- [x] `frontend/src/modules/sleep/components/SleepCard.tsx`, `TodaySleeps.tsx` -- card (normal / confirm), list section, empty line, footnotes.
- [x] `frontend/src/modules/sleep/components/SleepScreen.tsx`, `WakeForm.tsx` -- wire list, notices and live-sleep quality.
- [x] `frontend/tests/unit/sleep.test.tsx` -- every matrix row; revert only if unchanged; focus after cancel/delete/failure; wake body without quality.

**Acceptance Criteria:**
- Given the full frontend suite, typecheck and build, when run, then all pass; no backend file changes.
- Given a 360 px viewport, when the list renders, then nothing scrolls horizontally and every control is at least 44 px.

## Implementation Notes

- Planning ran autonomously (user prefers action over dialogs); checkpoint auto-approved. Defaults decided here instead of Open Questions: live-sleep chips PATCH at once and the wake-up no longer carries quality (2.4 AC "or the live sleep card" over 2.3's matrix row); sleeping state hides "Tidligere i dag" when empty (a sleep is running, so "Ingen søvn logget i dag." would be wrong); footnotes in both states; quality optimistic, delete not optimistic; undesigned banner copy as above; card chip label screen-reader only via a new optional `hideLabel` prop (design shows none). Deleting the open sleep is out of scope (no control in screen 05) and goes to deferred work. Spec is ~2.3k tokens (over the 1600 guide); kept whole as one user goal (the list part of one screen).
- Build: new `SleepCard.tsx` (card / inline confirm) and `TodaySleeps.tsx` (heading, total, list, empty line, footnotes, focus after cancel/delete); `todaysSleeps(sleeps, localDate)` in `SleepScreen.tsx`. Quality and delete mutations live in `SleepScreen` with hook-level callbacks (they outlive cards and the wake form). `useEndSleep` now also inserts the completed sleep into the cached `sleeps[]`, keeping the quality picked while it ran. After the last earlier sleep is deleted while sleeping (heading gone), focus goes to the screen `h1` (`tabIndex=-1`). A quality failure from an older tap still shows "Kvaliteten står som før" even when a newer tap is selected.
- After review: notices on a sleep no longer on screen (deleted elsewhere, or a night sleep completed under yesterday) show as screen banners until the next start/save; the child's quality PATCHes are serialized with a TanStack mutation `scope` (optimistic update still at tap time); focus falls back to the heading when the trash is gone; tests for the wake-up cache insert and the default visible chip label.
- Verified: frontend typecheck clean, 268 Vitest tests pass, build succeeds. No backend, migration or `schema.d.ts` change, so the backend suite was not run. 360 px / 44 px checked from classes only, not in a real browser.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (10), Edge Case Hunter (6), Verification Gap (2). 18 findings -> 16 entries after grouping shared root causes: 5 patched, 0 deferred, 11 rejected (4 false).

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | A per-sleep notice whose sleep is no longer rendered is invisible: quality PATCH 404 (sleep deleted on another device; the settle refetch removes the card), non-retryable delete failure + refetch, live-sleep quality failure on an overnight sleep that becomes yesterday's (ECH x3, BH) | medium, patch: orphan notices show as screen banners, dropped on the next start/save; test |
| 2 | After a failed delete whose card the refetch removed, focus targets a missing trash and falls to body (ECH, BH) | low, patch: fall back to the heading target |
| 3 | Two quick quality taps on one sleep can reach the server out of order; the settle refetch flips the chip to the older tap (ECH) | low, patch: TanStack mutation `scope` serializes the child's quality PATCHes |
| 4 | `useEndSleep` inserting the completed sleep (with the quality picked meanwhile) into the cached list is untested (VG, BH) | gap, patch: test with the refetch held back |
| 5 | `ChoiceChips` visible label by default (no `hideLabel`) is unasserted (VG) | gap, patch: one class assertion in controls.test |
| 6 | Focus refetch or another write's invalidation during an in-flight quality PATCH briefly shows the old chip (ECH) | low, reject: a flicker of under a request's length on a focus event; the fix (select-time overlay of pending values) adds state |
| 7 | Child switch mid-mutation targets the new child's cache (ECH) | low, reject: the app always uses the earliest child; no switch UI exists |
| 8 | "Slett" double tap in one tick can send two DELETEs (BH) | low, reject: DELETE is idempotent (204 when already gone), so the second request changes nothing |
| 9 | Focus fallback uses `document.querySelector("h1")` and sets `tabIndex` outside React (BH) | low, reject: one `h1` per screen (ScreenHeader); shared components stay unchanged |
| 10 | `confirming`/`deleting`/`sleepNotices` never pruned; several confirms can be open at once (BH) | low, reject: stale ids are never rendered (notices: see #1); several open confirms are harmless and independent |
| 11 | Wake-up cache patch adds the sleep to every cached day of the child, ignoring the window (BH) | low, reject: other-day keys are not displayed and the immediate invalidation refetches them |
| 12 | `todaysSleeps` sorts without an id tie-break and does day logic outside `lib/time.ts` (BH) | false: two completed sleeps of one child cannot share a start (overlap rule); the day comes from `dayKey` in `lib/time.ts`, the component only compares keys |
| 13 | `isMutating(...) === 1` relies on TanStack internals; `cachedQuality` reads the first cached day (BH) | false: the ordering is covered by the "refetches only after the last" test, so an upgrade that changes it fails CI; all cached days of the child are patched together, so they agree |
| 14 | Missing tests: Escape in the confirm, live quality carried into the card, quality-then-delete 404, 360 px (BH) | low, reject except the carried quality (#4) and the 404 (#1): Escape is tested on `DeleteConfirm` in controls.test; 360 px needs a real browser (as in 2.3) |
| 15 | The 404 delete test contradicts the API comment (204 when already gone) (BH) | false: 404 comes from `require_owned_child` (child not found), which the test exercises as "another failure"; the comment is about a missing sleep |
| 16 | Tests assert class names (BH) | low, reject: the project's convention for token-level checks in jsdom (2.3 tests do the same) |

## Verification

Work only in the worktree `C:/Users/micro/IBE160/G118-bakke/.claude/worktrees/agent-a46c96f6663ae8152`; edit files as UTF-8; do not touch `sprint-status.yaml`, `.logs/`, `.docs/planning-artifacts/`. Read `frontend/AGENTS.md` first.

**Commands:**
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- success.
