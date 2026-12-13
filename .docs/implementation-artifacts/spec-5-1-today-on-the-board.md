---
title: 'Story 5.1: Today on the board'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '30b96db21873ad0ecc41fbc1303fd0a8ea069689'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-5-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Oversikt shows only a header placeholder (Story 1.4). The parent cannot see what is happening now or today's events, and has to change tabs to log the next thing.

**Approach:** Build the top part of the Oversikt board (screens 02, 02-360, 03): a status header, the white day band "I dag" with today's day tiles from the shared overview query, one contextual navy primary ("{navn} våknet" or "Start søvn") and the "Legg til" add row. Frontend only; the week rows (5.2) and day view (5.3) come later.

## Boundaries & Constraints

**Always:** Read only `useOverview()` (no new endpoint, no migration, no backend change). Group by `dayKey(started_at)` against `localDate`; the open sleep is a tile only when it started today. Role fills/inks only through `components/ui/roles.ts`; one navy primary; dashed only for the live tile and the empty slots; no shadows; tabular numerals. Geometry from `_generator.py` (`tile`, `s_oversikt`, `s_tom`, `add_row`). The band sits in `FullWidth`, primary and add row in `FormBlock` (UX-GAP3). No horizontal page scroll at 360 px. Copy in bokmål, sentence case.

**Never:** Week rows, legend or "Siste 7 dager" (5.2); tapping a tile or the day view (5.3); deleting from the board; restyling shared UI components; changing `/mat/ny` or `/sovn` behaviour; touching `sprint-status.yaml`, `.logs/` or `.docs/planning-artifacts/`.

**Decisions (defaults chosen autonomously; record in the spine memlog):**
- Header with no open sleep: title = name, subline = date, plus " · våken i {varighet}" when `last_sleep_ended_at` is under 24 h old (same rule as the Søvn tab). Open sleep: "{navn} sover nå" / "{date} · siden {tt:mm}". While loading or on error: name / date.
- Tile detail: sleep `formatDuration(duration_minutes)` or "pågår"; amming "{n} min" (the side goes in a screen-reader-only suffix because "12 min · venstre" measures 83 px in Lexend 11/400 against ~66 px of tile width); flaske "{ml} ml"; fast føde first item name (truncated) + " +{n}" for further items.
- "{navn} våknet" is a navy link to `/sovn` (the Søvn tab shows the wake-up form while sleeping). "Start søvn" reuses the Søvn tab's start logic, extracted to a shared `StartSleepButton` (retry with the same id/time on network/5xx).
- Add tiles link to `/mat/ny?type={type}&fra=/oversikt`; "Skriv en setning" links to `/mat/ny?fra=/oversikt`. When 4.4 lands, `?type=` from these tiles must still open the manual form (integration note for the merge).
- Overview load failure (not 401): error banner "Fikk ikke hentet dagens hendelser" with `errorMessage(code)` and a "Prøv igjen" button that refetches; the band is not shown; the primary falls back to "Start søvn" and the add row stays.
- "sveip for tidligere" (back-chevron pictogram + text) shows only when the tiles overflow the band.
- Landing motion: a tile whose id was not on the board before (ids remembered per child for the browser session, primed silently on the first load) fades and slides in over 180 ms, under `motion-safe:` only.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Sleeping | `open_sleep` started 13:05 today | Title "Emma sover nå", subline "Lørdag 12. desember · siden 13:05"; last tile dashed "13:05 Søvn pågår"; primary link "Emma våknet" (sun) → `/sovn` | N/A |
| Awake | no open sleep, woke 14:30, now 15:40 | Title "Emma", subline "Lørdag 12. desember · våken i 1 t 10 min"; primary "Start søvn" (moon) | N/A |
| Night sleep running | open sleep started yesterday 19:30 | Header says sleeping; no live tile in today's band | N/A |
| Start sleep | tap "Start søvn" | POST with client id at now; dashed live tile appears; primary becomes "Emma våknet" | network/5xx → banner + "Prøv igjen" resending the same body; other → message + refetch |
| Empty day | no entries today | Two dashed slots + "Første hendelse havner her, i rekkefølge."; no hint | N/A |
| Many tiles | more tiles than fit | Newest on the right, scrolled to the end; band scrolls inside itself; hint visible | N/A |
| Load fails | overview 500 / network | Error banner + "Prøv igjen" (refetch); "Start søvn" and add row still work | 401 → no banner (session guard) |
| Midnight | focus after local midnight | New day's window fetched; band shows the new day | N/A |
| New entry | id not seen before on the board | Tile has the landing animation class (motion-safe) | N/A |

</frozen-after-approval>

## Code Map

- `frontend/src/app/(app)/oversikt/page.tsx` -- Story 1.4 header placeholder; becomes a thin wrapper around `OverviewScreen`.
- `frontend/src/modules/overview/hooks.ts` -- `useOverview()` returns `{data, child, localDate, week, isError, error, refetch}`; refetch on focus + new key at midnight already exist. Reuse, don't change.
- `frontend/src/modules/overview/api.ts` -- `Overview`, `Sleep`, `Meal`, `MealItem` types.
- `frontend/src/lib/time.ts` -- `dayKey`, `formatClock`, `formatDuration`, `formatDayHeading`, `elapsedMinutes`. Reuse; no change needed.
- `frontend/src/lib/use-now.ts` -- `useNow(60_000)` for the header's minutes.
- `frontend/src/lib/routes.ts` -- `HOME_PATH`, `SLEEP_PATH`, `MEAL_NEW_PATH`.
- `frontend/src/modules/sleep/components/SleepScreen.tsx` -- `AwakeActions` holds the one-tap start with retry; extract its primary + pending banner into `StartSleepButton.tsx`, keep `awakeSubline` and behaviour unchanged.
- `frontend/src/modules/sleep/hooks.ts` -- `useStartSleep` patches `open_sleep` in every cached overview.
- `frontend/src/components/ui/{layout,button,banner,screen-header,avatar,roles}.tsx|ts` and `components/pictograms.tsx` -- `FullWidth`, `FormBlock`, `Button asChild`, `PrimaryButton`, `SecondaryButton`, `Banner`, `ScreenHeader`, `Avatar`, `ROLE_*`, `Pictogram` (names `moon`, `sun`, `breast`, `bottle`, `spoon`, `plus`, `pen`, `back`, `retry`). Don't restyle.
- `frontend/src/app/globals.css` -- add only a `@keyframes tile-land` block outside `@theme` (design-tokens drift test reads the token block).
- `frontend/tests/unit/{sleep,children,profile,tailwind-output}.test.tsx|ts` -- existing tests that render Oversikt or the start button; must stay green.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/modules/overview/today.ts` -- pure helpers: `todayEntries(overview, localDate)` (completed sleeps + open sleep + meals started today, by `started_at` then id), `tileText(entry)` ({time, role, detail, srDetail}), `boardHeader(name, overview | undefined, now)` -- testable without rendering.
- [x] `frontend/src/modules/overview/components/DayTile.tsx` -- 94×104 role tile per `tile()`; live sleep gets the 2 px dashed role-ink edge; landing class when new.
- [x] `frontend/src/modules/overview/components/DayBand.tsx` -- white full-bleed band (176 px), "I dag" + overflow hint, a focusable horizontally scrolling list clipped at the 24 px inset, scrolled to the newest on mount and when a tile is added; empty state per `s_tom`; session memory of seen ids.
- [x] `frontend/src/modules/overview/components/AddRow.tsx` -- "Legg til" heading, three 76 px add tiles as links, "Skriv en setning" 48 px secondary link (pen).
- [x] `frontend/src/modules/overview/components/OverviewScreen.tsx` -- header, error banner, band, contextual primary (`StartSleepButton` or "{navn} våknet" link), add row.
- [x] `frontend/src/modules/sleep/components/StartSleepButton.tsx` + `SleepScreen.tsx` -- extract the start primary with its retry banner; `AwakeActions` uses it.
- [x] `frontend/src/app/(app)/oversikt/page.tsx` -- render `OverviewScreen`.
- [x] `frontend/src/app/globals.css` -- `@keyframes tile-land` (opacity 0 + small slide → none).
- [x] `frontend/tests/unit/board.test.tsx` -- every I/O matrix row plus tile details, order, add-row hrefs and the 44 px targets; `tailwind-output.test.ts` gains the landing class.

**Acceptance Criteria:**
- Given screen 02 data, when Oversikt renders at 360 and 390 px, then the band, primary and add row follow the generator's order and sizes and nothing but the band scrolls horizontally.
- Given a 640 px viewport, when Oversikt renders, then the band spans the 640 px column while the primary and add row stay in the 480 px block.
- Given the existing Søvn tab tests, when the start button is extracted, then they pass unchanged.

## Implementation Notes

- `tileText` returns `{time, role, detail, more, srDetail}`: `more` (" +{n}") is a separate field so the first food name can truncate while the count stays visible; the tile's text reads "08:00 Fast føde Havregrøt +1".
- Every tile has a 2 px edge (transparent unless live), so the live tile's dashed edge does not shift its content off the 12/14 px padding.
- The band shows only with overview data: while loading, a blank 176 px white band and a 56 px spacer hold the layout (no "Start søvn" before the open sleep is known); on a load failure the band gives way to the banner. A failed background refetch with data already cached keeps the board as it was (same rule as the children guard).
- Seen ids live in `sessionStorage` (`barneloggen:board-seen:{childId}`, the board's current ids), with an in-page map only when storage throws. A tile lands if it was not known at mount or was added during the mount; the landing set is kept for the mount so a re-render (the header's minute tick) never cuts the motion.
- The band's scrollbar is hidden (the hint and swipe/keyboard scrolling are the affordance); the scroller is focusable (`role="group"`, "Dagens hendelser").
- Decisions in the frozen block were not written to the spine memlog: it lives under `.docs/planning-artifacts/`, which this story must not touch.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter BH, Edge Case Hunter EC, Verification Gap VG):

| # | Finding | Verdict | Evidence | Route |
|---|---------|---------|----------|-------|
| 1 | BH/EC: start-failure `notice` stays above "{navn} våknet" after the refetch shows the open sleep | medium | `notice` only cleared by `onAction`, which needs the Start button that is gone | patch |
| 2 | BH: StartSleepButton/notice not keyed by child | low | Active child is always the account's first child; no in-place switch exists in the app | reject (unlikely, adds key/reset) |
| 3 | BH: hint ignores scroll position | low | Cosmetic; design shows the hint statically | reject |
| 4 | BH/EC: scroll-to-end runs on a mid-list insert | low | Effect deps `[ids.length, newest]`; back-dated tile lands off-screen | patch (deps change) |
| 5 | BH: completed sleep with null duration shows "0 min" | false | `duration_minutes` is server-computed and only null for an open sleep | reject |
| 6 | BH: empty detail line for null amount/items/duration | low | Server create rules require amount_ml, >=1 item, duration or end | reject |
| 7 | BH: night-sleep header "siden 19:30" ambiguous | low | Designed copy is "{dato} · siden {tt:mm}" | reject |
| 8 | BH: no 5xx start test / start while overview failed | low | Retry rule shared and covered in sleep.test.tsx; second tap gets a clear message | reject |
| 9 | BH: "no hint when tiles fit" test trivially true | low | Many-tiles test stubs widths and shows the hint | reject |
| 10 | BH: no real-layout check of 360/390/640 | medium | Only class assertions; no browser run here | defer (Playwright, Story 6.1) |
| 11 | BH: tile geometry hard-coded in several places | low | Developer-only duplication, values match tokens | reject |
| 12 | BH: loading state not announced | low | Header and add row are usable; band arrives within a request | reject |
| 13 | BH: useLandingIds reads storage during render | low | Discarded renders only add ids that are new anyway | reject |
| 14 | BH: `fra` not URL-encoded | false | `HOME_PATH` is the constant "/oversikt"; no bad outcome | reject |
| 15 | EC: retry body lost if the day rolls over while pending | low | Needs a retryable failure across local midnight | reject |
| 16 | EC: two buttons named "Prøv igjen" when offline | low | Load retry and start retry both show offline | patch (distinct accessible name) |
| 17 | EC: sessionStorage JSON that is not an array | false | Only this code writes the key | reject |
| 18 | EC: unknown meal_type crashes | false | Generated schema enum; backend validates meal_type | reject |
| 19 | VG: failed background refetch keeping the band untested | medium | Mutation removing `!data` passed all tests | patch (test) |
| 20 | VG: no primary while loading untested | medium | Mutation showing Start søvn early passed | patch (test) |
| 21 | VG: notice clear on next tap untested | medium | Mutation dropping onAction passed | patch (test, with #1) |
| 22 | VG: landing class across re-render untested | low | Mutation resetting landing per render passed | patch (test) |
| 23 | VG: scroll-on-add and storage-blocked fallback untested | low | Scroll part covered by #4's tests; storage fallback is private-mode polish | defer (storage fallback) |

## Verification

**Commands:**
- `cd frontend && npx vitest run tests/unit/board.test.tsx tests/unit/sleep.test.tsx` -- expected: all pass (while iterating).
- `cd frontend && npm run typecheck && npm test && npm run build` -- expected: all pass (once, at the end).

- Run only targeted test files while iterating (the machine is low on memory); run each full command once at the end, never in parallel. Do not commit; leave the changes in the working tree.

**Manual checks (if no CLI):**
- Compare the rendered board against `02-oversikt.svg`, `02-oversikt-360.svg` and `03-oversikt-tom.svg` when a dev server is available.
