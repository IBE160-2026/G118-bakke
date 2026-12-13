---
title: 'Stories 7.4, 7.5 and the Playwright part of 7.6: diapers in the frontend'
type: 'feature'
created: '2026-12-13'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'd8375503e077d7f8b1cc351634dd4ef2b7a0f990'
context: ['{project-root}/DESIGN.md', '{project-root}/.docs/implementation-artifacts/epic-7-context.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The diaper API (7.1/7.2) and the Bleie role (7.3) exist, but the parent cannot log a diaper, and diapers do not show on the board, the week or the day view.

**Approach:** A `modules/diapers` frontend module (api, hooks, Bleie tab, `/bleier/ny` form) built like `modules/sleep` and `modules/meals`, and diapers drawn in the "I dag" band, the add row, the week rows (droplets in the meal lane, totals, legend) and the day view (rows with delete, subline, empty-day button). A Playwright journey UJ-4 covers logging, seeing and deleting a Skitten diaper and the five-tab bar at 360 px. Lead decisions: implement 7.4 + 7.5 + 7.6 Playwright in one go; no questions; DESIGN.md prose follows what is built.

## Boundaries & Constraints

**Always:** Copy exactly as Stories 7.4/7.5 (bokmål, sentence case); "1 bleie"/"{n} bleier", "våt/våte", "skitten/skitne", "begge". The Bleie tab reads the shared overview query only. Client id per AD-26: retry on network/5xx resends the same body, any edit drops it. `?dato=` through `isIsoDate`, not after today; `fra=` through `safeReturnPath`. 44 px targets; no horizontal page scroll at 360 px. Role colours only through `roles.ts`.

**Never:** Backend code, `schema.d.ts` by hand, sprint-status, `.logs/`, planning artifacts, `deferred-work.md`, README. No edit of a diaper (delete and re-log).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Save wet | Type Våt, time untouched | POST `{id, changed_at: now, kind: wet, colour: null, consistency: null, comment: null}`, back to `fra` or `/bleier` | N/A |
| Dirty with details | Skitten, Brun, Myk | chips appear; payload carries colour and consistency | N/A |
| Switch to wet | Skitten + Brun, then Våt | Farge/Konsistens hidden; payload sends null for both | N/A |
| No type | tap "Lagre bleieskift" | field error on "Type", focus to the first chip | no request |
| Server 422 | `in_future` on `changed_at`, or `comment` | error on that field, focus moves there | unmapped field → banner |
| Network/5xx | POST fails | form kept, error banner, primary "Prøv igjen" resends the same id | any edit drops the id |
| `?dato=` | valid past day | time resolves on that day, subline shows that date | invalid/future → ignored |

</frozen-after-approval>

## Code Map

- `frontend/src/modules/meals/use-meal-save.ts`, `messages.ts` -- retry/edit/focus pattern to mirror; `isRetryable`.
- `frontend/src/modules/meals/components/MealsScreen.tsx` -- Mat tab layout (header, primary, banner, last card, dashed empty card).
- `frontend/src/modules/meals/components/NewMealScreen.tsx` -- `fra`/`?dato=` handling, subline "{dag} · {tt:mm}".
- `frontend/src/modules/overview/{today,week,day}.ts` -- `BoardEntry`, `tileText`, `weekRows`, `daySubline`, `entryRowText`; extend with a `diaper` kind.
- `frontend/src/modules/overview/components/{AddRow,WeekSection,DayScreen,EmptyDay}.tsx` -- add tile, legend, delete, third button.
- `frontend/src/modules/overview/hooks.ts` -- `invalidateAfterWrite` slice union gets `"diapers"`.
- `frontend/src/lib/routes.ts` -- `DIAPERS_PATH`, `DIAPER_NEW_PATH`; `/bleier` as a return path.
- `frontend/tests/e2e/{support.ts,uj3-delete-from-day.spec.ts}` -- meal-only mark counts, legend check.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/modules/diapers/{api,messages,form,hooks}.ts` -- create/delete, copy, payload, mutations.
- [x] `frontend/src/modules/diapers/components/{DiapersScreen,NewDiaperScreen}.tsx` + `app/(app)/bleier/{page,ny/page}.tsx` -- the two screens.
- [x] overview helpers and components -- diaper tiles, add tile, droplets, totals, legend, day rows, delete, subline, empty-day button.
- [x] `DESIGN.md` -- add row, meal lane, legend prose.
- [x] Vitest: `tests/unit/diapers.test.tsx` and updates to board/week/day-view tests.
- [x] Playwright: `tests/e2e/uj4-diaper.spec.ts`, UJ-3 meal-only counts (the support legend check stays "one line": the legend now fits).

**Acceptance Criteria:**
- Given Stories 7.4/7.5 and the Playwright AC of 7.6, when the suites run, then Vitest, typecheck, build and the full Playwright suite (Mock Mode, own compose project) pass.

## Implementation Notes

- Run without the CHECKPOINT 1 halt and without subagents (lead's rules: no questions; review done inline as in 7.3).
- Module `frontend/src/modules/diapers/`: `api.ts`, `messages.ts` (labels, plurals, `daySummary`), `form.ts` (`toCreatePayload`, `withKind`, `serverFieldErrors`), `hooks.ts` (`useCreateDiaper`, `useDeleteDiaper` with cache removal and `last_diaper_changed_at` moved back), `use-diaper-save.ts` (as `useMealSave`), `components/DiapersScreen.tsx`, `components/NewDiaperScreen.tsx`; pages `app/(app)/bleier/page.tsx` and `bleier/ny/page.tsx`.
- `?dato=` is used only when it is before today (as `/mat/ny`); then "Tid" starts empty and is required, because a pre-filled current clock on a past day is a guess. Today or a future/invalid date is the normal form.
- Wet clears colour and consistency in state (`withKind`) and the payload always sends `colour`/`consistency` (null for wet) and `comment` (null when blank).
- "Kommentar" is a one-line Field with `maxLength=500` (as the child form's comment); the 500 check is also in the payload builder and a server 422 lands on the field.
- `ChoiceChips` got an optional `columns` prop: the five colours sit in a 3-column grid (3 + 2) at every width, because one row truncates "Grønn" at 360 px.
- Add row: four tiles (Amming, Flaske, Fast føde, Bleie), `grid-cols-2` below a 480 px viewport, `grid-cols-4` from it. Same 76 px magnet anatomy; at 360 px four in a row would truncate "Fast føde".
- Legend: fifth item "bleie"; mark slots 18 px for sleep and 12 px for the others, 10 px between items, so it stays one line from 360 px (measured: items 267.7 px + 4 × 10 in 312 px). `checkBoard`'s one-line check is unchanged.
- Week rows: diapers join the meal lane in time order (ties by id) under the 13 px rule; totals "{t} søvn · {n} mål · {m} bleier" (always shown, also 0, as "0 mål").
- Day view: row title "Bleie · {kind}", detail "{farge} · {konsistens} · {kommentar}" when set; subline "Søvn {d} · {n} måltider · {m} bleier"; delete through `useDeleteDiaper` with the same confirm/restore/focus as sleeps and meals; empty day has a third button "Bleie" (`/bleier/ny?dato=…&fra=/oversikt/…`), the three buttons in a `grid-cols-3` with a tighter inset; copy "Du kan legge inn søvn, måltider og bleier i ettertid."
- Bleie tab: no diaper at all → dashed empty card; a last diaper but none today → "Ingen bleier logget i dag." under "I dag".
- UJ-3 counts meal marks and picks a meal row with `:is([data-role=breastfeeding|bottle|solids])`; its subline regex allows the new "· {m} bleier" tail.
- DESIGN.md: Layout (four add tiles, 2×2 below 480 px, legend), Add Tile, Week Row (meal lane holds diapers, totals).

## Spec Change Log

## Review Triage Log

Self-review of the diff (no reviewer subagents, lead's rules).

- low (patched): a server 422 on `colour`/`consistency` while the kind is wet would land on hidden chips and show nothing; `serverFieldErrors` now treats those fields as unmapped unless the kind shows them, so a banner appears.
- low (patched): the "Tid" error wrapped to three lines inside the 130 px container; the input is now 130 px and its help uses the full width.
- low (patched): UJ-4 formatted the Oslo clock with `nb-NO`, whose time separator depends on CLDR data; now `en-GB` with `h23`.
- false: `todayEntries` feeding the day view could send a diaper delete to the meal endpoint; `remove()` branches on `entry.kind === "diaper"` first.
- false: the legend could still wrap at 360 px; measured one line at 360 and 1280 in the stack, and `checkBoard` asserts it in every journey run.

## Verification

**Commands:**
- `cd frontend && npx vitest run && npm run typecheck && npm run build` -- all green.
- own compose stack `bl-bleie-fe` on port 3110, `npm run test:e2e` -- all projects pass.

**Manual checks:**
- Screenshots at 360×780 and 1280×800 of /oversikt, /bleier, /bleier/ny (Skitten), a day view: no horizontal scroll, nothing overlapping.
