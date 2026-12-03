# Addendum to UX Spines: Barneloggen

Design depth that doesn't fit `DESIGN.md`/`EXPERIENCE.md` as currently scoped — those two files describe **Tier 1** (the grouped-list Oversikt). This addendum captures a fully-specified **Tier 2** target design so the vision isn't lost, without reopening the Tier 1 scope trim that was made deliberately to manage a one-week timeline.

## Oversikt, Tier 2 target: 7-day bar chart

Reached from the same nav-bar "Oversikt" tab; replaces the Tier 1 grouped list once built.

- **Chart shape:** one bar-chart column per date, 7 columns visible at a time (one week).
- **X axis:** date. Each column's label shows the **date above** the day abbreviation (Man / Tirs / Ons / Tors / Fre / Lør / Søn) — date on top, weekday below, not the usual order.
- **Y axis:** time of day, 00–24, continuous scale.
- **Sleep entries:** rendered as a colored bar spanning the entry's actual start-to-end time within the day's column — a real time-span, not a fixed marker.
- **Meal and diaper entries:** have no duration (a single point in time), so they render as a fixed-thickness bar/tick at that time, in a different color from sleep.
- **Overlap is intentional, not a bug:** meal and diaper bars are allowed to visually overlap a sleep bar on the same column — a baby can be fed a bottle or have a diaper changed while still asleep or not fully awake, so the chart must show this layering rather than preventing it.

### Open technical challenge — flagged, not solved here

**Cross-midnight sleep bars.** A Sleep Entry that starts at 22:40 and ends at 03:15 the next day spans two date-columns. This chart design does not yet specify whether that bar: (a) splits into two partial bars, one in each adjacent column, visually connected; (b) is clipped to the start day's column at the midnight boundary with a visual "continues" indicator; or (c) something else. This is explicitly the hardest case in the project's own named risk list (calendar layout with overlaps and cross-midnight — see the product brief's addendum) and needs its own design pass — plus confirmation from whoever scopes Tier 2 architecture — before implementation, not an assumption baked in now.

## Why this is Tier 2, not Tier 1

Tier 1 ships the grouped list specifically because it's the most stable, least risky rung of the calendar-design risk ladder (see PRD §4.5, which already documents this reasoning). This bar-chart design reopens the exact risk Tier 1 was trimmed to avoid — real chart-layout math, overlap rendering, and the cross-midnight edge case above. Building it well needs more than the time remaining this week. Captured here so it's ready to pick up without re-deriving the idea from scratch.

## Source

Described directly by the user during the UX interaction walkthrough, 2026-12-03 (see `.memlog.md`).
