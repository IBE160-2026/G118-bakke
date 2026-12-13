---
title: 'Story 5.3: Open a day and delete a mistake'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '192f3867c04c72c802f8fd13ba024005e3db0a8e'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-5-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `/oversikt/{dato}` does not exist. The parent cannot see one day's entries, and a mis-logged meal cannot be deleted anywhere in the UI (only the Søvn tab deletes today's completed sleeps).

**Approach:** Add the day view (screens 04 and 20): a back header with the day and its totals, the day's entries as 56 px role-fill entry rows in time order with a delete control and the inline confirmation, and the empty-day card. Frontend only, read from the shared overview query; delete through the existing sleep and meal DELETE endpoints.

## Boundaries & Constraints

**Always:** Read only `useOverview()`; group with the existing `todayEntries(overview, dato)` (by `dayKey(started_at)`, a cross-midnight sleep whole under its start day). In-window = `week.days.includes(dato)` (today included); anything else, including a malformed or future date, `router.replace("/oversikt")`. Sleep totals sum the server's `duration_minutes` (`totalMinutes`; the open sleep counts 0). Role fills/inks only through `roles.ts`; reuse `DeleteControl`/`DeleteConfirm`, `ScreenHeader back`, `Banner`, `SecondaryButton`; no shadows, tabular numerals; geometry from `_generator.py` `s_dag`. Every delete invalidates `overview` and its slice (`invalidateAfterWrite`), so band, week rows, Søvn tab and Food Catalog update. Copy in bokmål, sentence case.

**Never:** Backend changes, migrations or new endpoints; week rows or links into the day view (5.2); changes to `/mat/ny` or `/sovn/ny` (4.5 and others own them); restyling shared UI; editing entries in the day view; touching `sprint-status.yaml`, `.logs/` or `.docs/planning-artifacts/`.

**Decisions (defaults chosen autonomously; record in the spine memlog):**
- Header: title `formatDate(dato)` ("Fredag 11. desember"); subline "Søvn {varighet} · {n} måltider" ("1 måltid" singular), "Ingen hendelser" for an empty day (generator), blank while loading.
- Row text (generator `entry_text(long=True)`): sleep "Søvn · {varighet}" / quality in lower case ("rolig", "urolig", "ikke vurdert"), prefixed "til {tt:mm} neste dag · " when it ended on a later local day; the open sleep "Søvn" / "pågår · {varighet}" (live, minute tick) with the 2 px dashed role-ink edge and a delete control (the API allows it); amming "Amming · {n} min" / "venstre side" | "høyre side" | "begge sider"; flaske "Flaske · {ml} ml" / "morsmelk" | "morsmelkerstatning"; fast føde "Fast føde" / item names in lower case joined by ", " plus " · ny: {names}" for `first_for_child` items. A missing value leaves that part out.
- Confirmation copy uses the role in lower case ("Slette flaske kl. 15:30?", as the Søvn tab's "Slette søvn kl. …?"); trash label "Slett {rolle} kl. {tt:mm}".
- Failed delete: network/5xx → banner under the restored row "Fikk ikke slettet søvnen" / "Søvnen er ikke slettet. Sjekk nettet og prøv igjen." (meal: "Fikk ikke slettet måltidet" / "Måltidet er ikke slettet. Sjekk nettet og prøv igjen."); other errors → the registry message as the banner title and a refetch. Focus: back to the trash after "Avbryt" or a failure, to the h1 after a delete.
- Empty-day buttons: "Søvn" → `/sovn/ny?dato={dato}`, "Måltid" → `/mat/ny?dato={dato}&fra=/oversikt/{dato}` (`safeReturnPath` already accepts it).
- Load failure (not 401): banner "Fikk ikke hentet hendelsene" + registry line + "Prøv igjen" (accessible name "Prøv igjen å hente hendelsene"); a failed background refetch keeps the rows.
- Rows and the empty card span the column (up to 640 px) with 16 px gutters, like the week rows.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Day with entries | `/oversikt/2026-12-11`, 10 entries | Title "Fredag 11. desember", subline "Søvn {sum} · 6 måltider"; rows in `started_at` order | N/A |
| Cross-midnight | sleep 19:05 → 06:20 next day | Under the 11th: "Søvn · 11 t 15 min" / "til 06:20 neste dag · ikke vurdert"; not under the 12th | N/A |
| Outside window | 7+ days ago, tomorrow, "abc", "2026-02-31" | `router.replace("/oversikt")`, no rows | N/A |
| Delete | trash → "Slett" | DELETE `…/sleeps/{id}` or `…/meals/{id}`; row gone; overview + slice refetched | N/A |
| Cancel | trash → "Avbryt" | Row back unchanged, focus on its trash | N/A |
| Delete fails | 500 / network | Row back with the error banner | 4xx: registry text + refetch |
| Empty day | no entries | Card with 3 dashed slots, copy, "Søvn" and "Måltid" links | N/A |
| Load fails | overview 500 | Error banner + "Prøv igjen" | 401 → no banner |

</frozen-after-approval>

## Code Map

- `frontend/src/app/(app)/oversikt/[dato]/page.tsx` -- new; async server page awaiting `params: Promise<{dato}>` (Next 16 dynamic segment), renders the client `DayScreen`. Server components never fetch.
- `frontend/src/modules/overview/today.ts` -- reuse `todayEntries`, `BoardEntry`; export `SIDE_TEXT` for the row detail. Don't change behaviour.
- `frontend/src/modules/overview/hooks.ts` -- `useOverview()` (`data, child, week.days, isError, error, refetch`), `totalMinutes`, `invalidateAfterWrite`. Reuse.
- `frontend/src/modules/sleep/hooks.ts` `useDeleteSleep` and `messages.ts` `SLEEP_MESSAGES.deleteFailed/deleteKept`, `QUALITY_OPTIONS`, `isRetryable`, `failureMessage` -- reuse.
- `frontend/src/modules/meals/api.ts` / `hooks.ts` -- no `deleteMeal` yet; add it (`DELETE /children/{id}/meals/{id}`, 204) and `useDeleteMeal` mirroring `useDeleteSleep` (remove from cached overviews, then `invalidateAfterWrite(…, "meals", …)`, which also refreshes `foodsKey`). `messages.ts` `BOTTLE_OPTIONS`.
- `frontend/src/modules/sleep/components/TodaySleeps.tsx` -- reference for the confirm/deleting state and focus return; copy the pattern, don't import.
- `frontend/src/components/ui/{delete-control,screen-header,banner,button}.tsx`, `roles.ts`, `components/pictograms.tsx` -- `DeleteControl variant="on-role"`, `DeleteConfirm`, `ScreenHeader back`, `SecondaryButton size="small"`/`Button asChild`. Tokens `--entry-row-rounded/height/padding` exist in `globals.css`.
- `frontend/src/lib/time.ts` -- `formatDate`, `formatClock`, `formatDuration`, `elapsedMinutes`, `dayKey`; `lib/routes.ts` `HOME_PATH`, `SLEEP_NEW_PATH`, `MEAL_NEW_PATH`.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/modules/meals/api.ts`, `hooks.ts`, `messages.ts` -- `deleteMeal`, `useDeleteMeal`, delete-failure copy.
- [x] `frontend/src/modules/overview/day.ts` -- pure helpers: `daySubline(overview|undefined, entries)`, `entryRowText(entry, now)` → `{time, title, detail}`, `DAY_MESSAGES`.
- [x] `frontend/src/modules/overview/components/EntryRow.tsx` -- 56 px role row (pictogram 24, time 14/700 in a 50 px column, title 14/600, detail 12/400, `DeleteControl` 6 px from the edge; live sleep dashed) or `DeleteConfirm`, plus the failure banner.
- [x] `frontend/src/modules/overview/components/EmptyDay.tsx` -- white 22 px card, three 28 px dashed slots, copy, two 44 px secondary links.
- [x] `frontend/src/modules/overview/components/DayScreen.tsx` -- redirect, header, load error, rows with delete state/focus, empty card.
- [x] `frontend/src/app/(app)/oversikt/[dato]/page.tsx` -- route.
- [x] `frontend/tests/unit/day-view.test.tsx` -- every matrix row, row texts per type, singular/plural, live row, Food Catalog/overview refetch after a meal delete.

**Acceptance Criteria:**
- Given a day in the window at 360 px, when it renders, then nothing scrolls horizontally and long food lists truncate within the row.
- Given the existing board, sleep and meal tests, when the story lands, then they pass unchanged.

## Implementation Notes

- `DayEntries` (inside `DayScreen.tsx`) also renders the empty-day card, so it stays mounted when the last entry is deleted and focus still moves to the h1.
- The subline is a non-breaking space while loading, so the header keeps its height.
- Delete failures reuse `sleep/messages` `isRetryable`/`failureMessage` for both kinds; `useDeleteMeal` drops the meal from every cached overview, then `invalidateAfterWrite(…, "meals", …)` (Food Catalog included).
- 360 px: rows are `min-w-0` with the title and detail truncating; not checked in a real browser (jsdom only).
- Review patches: `useDeleteMeal` also moves `last_meal_started_at` to the latest remaining cached meal (else null) when the deleted meal was the last; a sleep ending two or more days after its start reads "til {d. mnd} kl. {tt:mm}".
- Decisions in the frozen block were not written to the spine memlog or `sprint-status.yaml`: both are outside what this build may touch.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter BH, Edge Case Hunter EC, Verification Gap VG):

| # | Finding | Verdict | Evidence | Route |
|---|---------|---------|----------|-------|
| 1 | VG: cache removal in `useDeleteMeal` untested (every test changes the server state first) | medium | Dropping `setQueriesData` still passed all 39 tests | patch (test with a never-answering refetch) |
| 2 | VG: pending confirmation (aria-busy, disabled buttons) untested in the day view | low | No deferred DELETE in day-view.test.tsx | patch (test) |
| 3 | BH/EC: EmptyDay comment says both links come back; the Søvn link returns to /sovn | low | `NewSleepForm` always `router.replace(SLEEP_PATH)`; changing /sovn/ny is out of this story | patch (comment) + defer (`fra` for /sovn/ny) |
| 4 | BH/EC: `last_meal_started_at` stale in the cache after deleting the latest meal | low | Mat tab reads it; wrong until the refetch lands, or longer offline | patch |
| 5 | BH/EC: no default for an unknown `meal_type` | false | Generated enum; the backend validates `meal_type` (same as 5.1 #18) | reject |
| 6 | BH/EC: "neste dag" for a sleep ending two or more days later | low | A sleep left running over a day is possible (deferred 2.4 entry) | patch |
| 7 | BH: "Søvn 0 min · 0 måltider" when one part is zero | low | Designed copy "Søvn {varighet} · {n} måltider" | reject |
| 8 | BH: some copy inline in `day.ts` instead of `DAY_MESSAGES` | low | Developer-only, same as 5.1's `today.ts` | reject |
| 9 | BH: day view imports `isRetryable`/`failureMessage` from the sleep slice | low | Same rules as meals' own `isRetryable`; `failureMessage` falls back to the registry; no wrong output | reject |
| 10 | BH/EC: focus via `document.querySelector("h1")` | low | The app renders one h1 per screen (ScreenHeader); same fallback as `TodaySleeps` | reject |
| 11 | BH: malformed dates blank until the client redirect; server/client day may differ around midnight | low | Momentary; `useLocalDate` already starts from the server day on the board | reject |
| 12 | BH/EC: midnight rollover redirects or remounts mid-confirmation | low | Needs a confirmation open across local midnight on the oldest day | reject |
| 13 | BH: list re-renders every minute without a live sleep | low | Negligible cost | reject |
| 14 | BH: a double tap on "Slett" can send two DELETEs | low | DELETE is idempotent (204); the button disables on the next render | reject |
| 15 | BH: open-sleep delete and sleep-slice invalidation untested | medium | Only the trash's presence is asserted for the live row | patch (test) |
| 16 | BH: 360 px not checked in a real browser | medium | jsdom only, no dev server during the build | defer (Story 6.1 Playwright) |
| 17 | EC: one `pendingFocus` ref shared by several open confirmations | low | Needs two rows confirming at once with interleaved results | reject |

## Verification

**Commands:**
- `cd frontend && npx vitest run tests/unit/day-view.test.tsx` -- expected: all pass (while iterating).
- `cd frontend && npm run typecheck && npm test && npm run build` -- expected: all pass (once, at the end, never in parallel).
