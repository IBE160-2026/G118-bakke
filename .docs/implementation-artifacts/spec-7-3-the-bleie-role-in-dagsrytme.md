---
title: 'Story 7.3: The Bleie role in Dagsrytme'
type: 'feature'
created: '2026-12-13'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/DESIGN.md', '{project-root}/.docs/implementation-artifacts/epic-7-context.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Diapers (Epic 7) have no place in the Dagsrytme look: there is no role colour, no pictogram, no role entry and no tab, so Stories 7.4 and 7.5 have nothing to draw with.

**Approach:** Add a fifth role pair **Lemon Bleie** (`diaper-fill` / `diaper-ink`) to root `DESIGN.md` and `globals.css` (once, drift test enforced), a `diaper` line pictogram, the role `diaper` in `roles.ts` (with a droplet week mark as the per-role placeholder), and a fifth tab Bleie (`/bleier`, owns `/bleier/*`) with a placeholder page showing the header "Bleie". At 360 px every tab is at least 44 px wide and tall, labels do not wrap, and the page does not scroll horizontally. No diaper data flow (Stories 7.4/7.5).

</frozen-after-approval>

## Implementation Notes

- Colours: fill `#fff59d`, ink `#5b4700`. Ink on fill 8.01:1 (AA). The suggested `#fff0a6` was only ΔE76 16.3 from solids-fill `#ffe1b6` (the other fill pairs are ≥ 27); `#fff59d` moves it greener and gets ΔE76 23.2 from solids and 39.0 from bottle, keeping ink contrast.
- Files: root `DESIGN.md` (colours, `tile-diaper` component tokens, role list and "five" prose, droplet week mark, five-item tab bar), `frontend/src/app/globals.css` (tokens once), `frontend/src/components/pictograms.tsx` (`diaper`: a front-view diaper with two fastening tabs, previewed at 24 and 96 px next to moon/spoon/bottle), `frontend/src/components/ui/roles.ts`, `frontend/src/components/ui/tab-bar.tsx` (`grid-cols-5`), `frontend/src/modules/overview/components/WeekSection.tsx` (droplet shape in `MARK_SHAPE`: `size-2.5 -rotate-45 rounded-[50%_0_50%_50%]`), new `frontend/src/app/(app)/bleier/page.tsx` (ScreenHeader "Bleie" only), tests `shell`, `pictograms`, `tailwind-output`.
- The only exhaustive `Record<Role, …>` outside `roles.ts` was `MARK_SHAPE`; `Exclude<Role, "sleep">` in `today.ts`/`week.ts` now admits `diaper`, which Story 7.5 needs for the band and the meal lane.
- Not changed on purpose (Story 7.5): the week legend (adding a fifth item wraps it to two lines at 360 px), the "Legg til" add row, day tiles and entry rows for diapers, and the DESIGN.md Layout/Week Row prose about three add tiles and the meal lane.
- Side effect: the sign-in brand row maps `ROLES`, so it now shows five squares; its subline "Søvn og måltider, logget på sekunder." is unchanged.
- `.impeccable/design.json` (sidecar) was not regenerated; run `/impeccable document` to add the Lemon pair there.
- Sprint status and `deferred-work.md` were not touched (lead's rules); open points go to the lead's report.
- Checked at 360x780 on the dev server with the demo: five tabs, each 72x70 px, every label one line box, `scrollWidth` 360 = `clientWidth`; `/bleier` renders the header and marks Bleie active.

## Review Triage Log

Blind Hunter run inline by the implementing agent (no subagent spawned, per the session's agent rules). Floor N = min(floor(sqrt(23.6)+1), 10) = 5.

- low (patched): the `roles.ts` header comment ran past the line width and called `diaper` an API enum name; reworded.
- low (rejected): `Exclude<Role, "sleep">` is named for meals in `today.ts`/`week.ts` and now admits `diaper`; harmless until 7.5, which wants exactly that.
- medium (deferred to 7.5): the week legend has no "bleie" item yet; adding it is part of drawing diaper marks.
- low (deferred, copy decision): the sign-in subline mentions only sleep and meals while the role row now shows a diaper.
- low (deferred): `.impeccable/design.json` sidecar lacks the Lemon pair.
- false: a rotated droplet breaking the 13 px mark spacing; its horizontal extent stays about 10 px (round body, point up), checked in a 360 px screenshot.
