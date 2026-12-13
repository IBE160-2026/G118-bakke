---
title: 'Story 5.2: The last week as rows on a clock axis'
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

**Problem:** Oversikt shows only today (Story 5.1). The parent cannot see the last days side by side, so patterns in sleep and meals before a health-nurse check-in stay hidden.

**Approach:** Under "Legg til", add "Siste 7 dager": the legend on its own line, then one white week row per day for the 6 days before today (newest first), each with the day label, totals, a chevron, a meal lane of shape marks and a sleep lane of bands on a 06→06 axis placed by a new `axisOffset(dayKey, t)` in `lib/time.ts`. The whole row links to `/oversikt/{dato}` (Story 5.3 builds that route). Frontend only.

## Boundaries & Constraints

**Always:** Read only `useOverview()` (no endpoint, migration or backend change). Group by `dayKey(started_at)`; a sleep is never split. Totals sum the server's `duration_minutes` (`totalMinutes`). Positions are fractions of the axis (CSS percentages), so rows scale with width while mark sizes, band heights, the 20 px band minimum and the 13 px mark spacing stay fixed. Geometry and copy from `_generator.py` (`week_legend`, `mark`, `week_row`, `s_oversikt`, `s_tom`); rows in `FullWidth` (16 px gutter, so 640 px wide on a wide viewport). Role colours only via `ROLE_CLASS`; flat, no shadows, tabular numerals; meaning by shape as well as colour. Bokmål, sentence case.

**Never:** The day view or its route (5.3), deleting, restyling shared UI, changing `useOverview`, touching `sprint-status.yaml`, `.logs/` or `.docs/planning-artifacts/`.

**Decisions (defaults chosen autonomously; record in the spine memlog):**
- `axisOffset(dayKey, t)` = elapsed time from local 06:00 of `dayKey` to `t`, divided by the real length of that 06→06 span (23 h / 25 h on the DST days), clamped to [0, 1]. Monotonic and unambiguous on fall-back.
- Totals copy follows the generator: "{t} t {mm} søvn · {n} mål" (e.g. "11 t 50 søvn · 5 mål"). An empty day inside a filled week shows the zero totals "0 t 00 søvn · 0 mål" (AC wording), not the generator's "ingen hendelser".
- The empty-week card shows when none of the 6 row days has an entry (covers the AC's "no entries at all"; a first day of use with entries only today also gets the card). No legend with the card.
- An open sleep that started on one of the 6 days is drawn in that row from start to now with a dashed sleep-ink edge (provisional), clamped at the right; it does not count in the totals (open = 0, as `totalMinutes`).
- Marks pushed past the axis end may run into the row's right padding; the row clips at its edge.
- Day label "{Søn|Man|Tir|Ons|Tor|Fre|Lør} {d}."; the link's text is the label plus totals; lanes and legend are decorative (`aria-hidden`).
- The week section shows only with overview data (hidden while loading and when the load failed, where 5.1's banner already speaks).
- The day href lives in the overview module (`dayHref`) so 5.3 can adopt or move it.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Filled week | today Sat 12 Dec, entries Mon–Fri | Rows "Fre 11.", "Tor 10.", … "Søn 6." newest first; each a link to `/oversikt/2026-12-11` etc. | N/A |
| Night sleep | 22:40 Fri → 03:15 Sat | One band in Fri's row from axisOffset 16:40/24 to 21:15/24; Sat's row/band unaffected | N/A |
| Before 06:00 | meal Fri 04:30 | Mark at the left edge of Fri's row | N/A |
| Past next 06:00 | sleep 19:30 → 06:10 | Band clamped at the right edge | N/A |
| Short nap | 10 min | Band 20 px wide | N/A |
| Close meals | 3 meals within 10 min | Mark centres ≥ 13 px apart, pushed right | N/A |
| Empty day | Søn has nothing | Row "Søn 6." with "0 t 00 søvn · 0 mål", empty track | N/A |
| Empty week | no entries on the 6 days | Card "Uka fylles opp etter hvert som du logger." / "Hver dag får sin egen rad på en klokkeakse." | N/A |
| Load fails / loading | overview error or pending | No week section | 5.1 banner |

</frozen-after-approval>

## Code Map

- `frontend/src/lib/time.ts` -- add `axisOffset` and `formatWeekRowDay` in the overview section (after `dayKey`, not at the end, to ease merges).
- `frontend/src/modules/overview/hooks.ts` -- `useOverview()` gives `{data, week.days (7, oldest first), localDate}`; `totalMinutes`. Reuse, don't change.
- `frontend/src/modules/overview/components/OverviewScreen.tsx` -- add `<WeekSection>` after the `FormBlock`; it already has `now` (`useNow(60_000)`).
- `frontend/src/components/ui/layout.tsx` (`FullWidth`), `roles.ts` (`ROLE_CLASS[role].fill/.edge`), `pictograms.tsx` (`chevron`). Don't restyle.
- `frontend/src/lib/routes.ts` -- `HOME_PATH`; `safeReturnPath` already accepts `/oversikt/YYYY-MM-DD`.
- Generator geometry (row-relative, row 16..W-16): label x14 baseline 20 (13/600); totals right 34 (Caption, ink-sub); chevron 20 px at right 8, top 18; axis x14..right 34; meal lane centre 33; track top 42 h8 r3 quiet-lilac; band top 41 h10 r3 1.2 px edge; marks: circle 10, pill 7×14 r3, square 10 r1.5, 1.5 px edge; rows h56 r16 step 60. Heading "Siste 7 dager" baseline 20 px below the add row, legend (11.5 px ink-sub, items advance 22 + 6.6·len + 16) baseline 19 below, rows 9 px under it. Empty card h120 r18, quiet bar x14 y20 h12 r4 (right 34), copy baselines 70 (14/500) and 92 (13 ink-sub).
- `frontend/tests/unit/board.test.tsx` -- fixtures/mock-fetch pattern to copy; must stay green.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/lib/time.ts` -- `axisOffset(dayKey, t: string | Date): number` and `formatWeekRowDay(dayKey)` ("Fre 11.").
- [x] `frontend/src/modules/overview/week.ts` -- pure: `weekRows(overview, days, now)` → 6 rows newest first `{day, label, totals, sleeps: {id, left, right, live}[], meals: {id, role, at}[]}`; `weekIsEmpty(rows)`; `markTerms(fractions)` (push rule as max-terms) and `markCss`; `bandCss`; `dayHref(day)`.
- [x] `frontend/src/modules/overview/components/WeekSection.tsx` -- heading, legend, `<ul>` of `WeekRow` links, or the empty card; positions via CSS custom properties (`--band-left`, `--band-width`, `--mark-x`).
- [x] `frontend/src/modules/overview/components/OverviewScreen.tsx` + `app/(app)/oversikt/page.tsx` comment -- render the section with data.
- [x] `frontend/tests/unit/week.test.tsx` -- `axisOffset` (cross-midnight, clamps, both DST days), the push rule at 310 and 560 px, every matrix row rendered; `tailwind-output.test.ts` gains the custom-property classes.

**Acceptance Criteria:**
- Given screen 02 data, when Oversikt renders, then "Siste 7 dager", the legend line and the rows follow the add row in the generator's order and sizes, and nothing but the band scrolls horizontally at 360 px.
- Given a 640 px viewport, when the rows render, then they span the 640 px column and only percentages change.

## Implementation Notes

- Implemented directly in the orchestrating session rather than by a fresh subagent, so no session could resolve `{project-root}` to the main checkout instead of this worktree.
- Positions are inline `left`/`width` styles (percentages, `calc`, `min`/`max`) rather than CSS custom properties, because the tailwind-output test requires every referenced custom property to be declared in CSS. jsdom keeps these values (it folds `calc()` inside `max()`).
- The mark push rule is unrolled into `max(f_j·100% + (i−j)·13px)` terms (`markTerms`), so it stays exact at any row width without measuring. `markCentresPx` evaluates the same terms in px for tests, and they match the generator's loop.
- `lib/time.ts` gains `axisOffset`, `formatHoursMinutes` ("11 t 50") and `formatWeekRowDay`, placed after `dayKey` and not at the end of the file, to ease merges.
- The label and the totals are separated by a real space text node, so the link's accessible name reads "Fre 11. 5 t 30 søvn · 3 mål" and not "Fre 11.5 t …".
- The vertical rhythm from the generator: heading `mt-[3px]` under the add row (baseline 566 against the button bottom at 546), legend `mt-px` (baseline 585), rows `mt-[5px]` (594), rows `gap-1` (60 px step); empty card `mt-2`.
- Not written to the spine memlog: it lives under `.docs/planning-artifacts/`, which this story must not touch. The decisions in the frozen block are for the coordinator to record.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter BH, Edge Case Hunter EC, Verification Gap VG):

| # | Finding | Verdict | Evidence | Route |
|---|---------|---------|----------|-------|
| 1 | EC/BH: entries 00:00-06:00 are grouped by calendar day and drawn at the left edge, so night feeds look like 06:00 | false | This is the specified behaviour: AC 5.2 and AD-7 say "an entry before 06:00 clamps to the left edge of its own day", and grouping is by `dayKey(started_at)` | reject |
| 2 | EC: a sleep that lies wholly before 06:00 becomes a 20 px band at 06:00 | false | It follows from the same clamp plus the 20 px minimum, both required by the AC | reject |
| 3 | EC/BH: pushed marks have no right bound and can reach the chevron | low | A meal started on the day is at most 23:59, a fraction of 0.75, so reaching the axis end needs about 6 or more meals within minutes late at night; a fix would add a backward spread | reject |
| 4 | EC: an open sleep started more than 6 days ago is not drawn | low | It needs a sleep left running for a week; the header already says sleeping | reject |
| 5 | EC: an unknown `meal_type` crashes `ROLE_CLASS` | false | The generated schema enum and backend validation allow only the three types (same as 5.1 #18) | reject |
| 6 | EC/BH: a malformed `localDate` or NaN minutes gives NaN output | false | The only callers pass `sevenDayWindow` days and server integers; no path reaches a bad value | reject |
| 7 | EC/BH: rows link to `/oversikt/{dato}`, which 404s until 5.3 lands | low | Intended: 5.3 builds the route in parallel for the same deadline; prefetch only wastes requests until then | reject (merge note) |
| 8 | EC/BH: the spec's task wording (custom properties, `sleeps`/`meals`, `markCss`) differs from the code | false | The Implementation Notes record the change; the fix would be a spec edit; 5.3 does not depend on these names | reject |
| 9 | VG: the same-start tie-break (by id) is untested | medium | Removing the id tie-break passed every test | patch (test) |
| 10 | BH: the row's accessible name is abbreviated and has no timing | low | The visible label is the designed text (label-in-name); timings live in the day view (5.3) | reject |
| 11 | BH: hard-coded 14 px and `bg-surface` bypass the `--week-row-*` padding and background tokens | low | The values are equal today; the harm only appears on a future token change | reject |
| 12 | BH: legend items do not use the generator's 18 px mark slot, so they sit closer together | low | Circle, pill and square labels started 4-7 px early compared with `week_legend` | patch |
| 13 | BH: weak test assertions (substring `h-2`); no real 360/640 layout test; overlapping close naps | low | `h-2` also matched `h-2.5`; a layout check needs a browser; overlap matches the generator's own rule | patch (`h-2` assertion); defer (layout); reject (overlap) |
| 14 | BH: tailwind-output does not list the story's arbitrary classes | low | A direct addition | patch |
| 15 | BH: the empty-week card uses an 18 px radius, but DESIGN.md gives empty states 22 px | low | DESIGN.md radius rule; the Mat tab's empty card uses `rounded-card-lg` | patch |
| 16 | BH: a live band sits next to a total that leaves it out | false | A frozen decision: the open sleep is drawn but not counted (`totalMinutes`) | reject |

## Verification

**Commands:**
- `cd frontend && npx vitest run tests/unit/week.test.tsx tests/unit/board.test.tsx tests/unit/time.test.ts` -- expected: all pass (while iterating).
- `cd frontend && npm run typecheck && npm test && npm run build` -- expected: all pass (once, at the end).

- The machine is low on memory: run only the targeted test files while iterating and each full command once at the end, never in parallel. Do not commit; leave changes in the working tree. Windows/Git Bash; files may have CRLF endings.

**Manual checks (if no CLI):**
- Compare against `02-oversikt.svg`, `02-oversikt-360.svg` and `03-oversikt-tom.svg` when a dev server is available.
