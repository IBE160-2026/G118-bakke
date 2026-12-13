# Epic 5 Context: The Dagsrytme overview and day view

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

The parent opens the app to the Oversikt board, the signature "rhythm board" of Dagsrytme. It shows a status line, today's events as magnet tiles in time order in a white day band, the one contextual primary action (start sleep or child woke), the add tiles, and the last 7 days as week rows on a 06→06 clock axis. Tapping a day opens its entries, where a mis-logged sleep or meal can be deleted. Empty and error states are part of the epic. This is the home screen of the three-minute demo, which is due by the final deadline of 2026-12-15.

## Stories

- Story 5.1: Today on the board
- Story 5.2: The last week as rows on a clock axis
- Story 5.3: Open a day and delete a mistake

## Requirements & Constraints

- Sleeps and meals cover the 7 most recent local calendar days, today included, grouped per local day by `started_at`. A sleep that crosses midnight appears whole, with its full duration, under the day it started. It is never split.
- Today is the day band. The week section has one row for each of the 6 days before today, newest first.
- A mis-logged sleep or meal can be deleted from the day view. It behaves like delete everywhere else: inline confirmation, no undo, and correction by re-logging.
- Logging from the board takes under 10 seconds with one hand. "Start søvn" creates a sleep at now with one tap.
- WCAG AA contrast, tap targets of at least 44×44 px, and no horizontal page scroll at 360 px. The day band scrolls horizontally inside itself, but the page never does.
- Every surface has a visible empty state and a visible error state. If the overview load fails, the primary action and the add actions still work.
- All UI copy is Norwegian bokmål in sentence case.

## Technical Decisions

- **One shared read:** `GET /api/children/{child_id}/overview?from=&to=` returns `{open_sleep, last_sleep_ended_at, last_meal_started_at, sleeps[], meals[]}`. `from` is inclusive and `to` exclusive, both local midnights from `sevenDayWindow()`. `sleeps[]` holds completed sleeps only. `open_sleep` and the `last_*` fields are returned whatever the window, so the open sleep never appears twice. Oversikt, Søvn, Mat and the day view share this one query, keyed on the local date and refetched on focus and at local midnight. The epic adds no new endpoint.
- **Durations:** the client sums the server's `duration_minutes` and never recomputes them from timestamps. The live sleep duration floors to whole minutes.
- **Local time only in `frontend/src/lib/time.ts`:** `sevenDayWindow`, `dayKey`, `nb-NO` formatting and the new `axisOffset(dayKey, t)` all live there. `axisOffset` returns a fraction of the 06→06 day, so positions scale with row width. An entry before 06:00 clamps to the left edge of its own day, and a sleep running past the next 06:00 clamps at the right edge. Vitest covers cross-midnight and both DST days. The backend never derives a local day.
- **Delete:** `DELETE /api/children/{child_id}/sleeps/{id}` or `…/meals/{id}`. Deleting a missing entry under an owned child returns 204. Every mutation invalidates `overview` and its own slice's queries, so the band, week rows, Søvn tab and Food Catalog all update.
- **Frontend structure:** use the `modules/overview` slice. Query keys are `[slice, child_id, …]`. `apiFetch` is the only caller of `fetch`, and error codes map to bokmål through `lib/errors.ts`. Server components never fetch API data.
- **Routes:** `(app)/oversikt` and `(app)/oversikt/[dato]`. A date outside the 7-day window redirects to `/oversikt`.

## UX & Interaction Patterns

- **Header:** with an open sleep, the title is "{navn} sover nå" and the subline is "{ukedag dato} · siden {tt:mm}", with the avatar on the right. With no open sleep, the title is the name and the date, plus "våken i {varighet}" when `last_sleep_ended_at` exists.
- **Day band "I dag":** a full-bleed white band of 94×104 day tiles at a 104 px stride. Each tile has a 16 px radius, a role fill, a 26 px pictogram, the start time at 16/700, the role name at 12/500 and one detail at 11/400, all in role ink. The detail is the sleep duration or "pågår", the amming minutes and side, the flaske ml, or the first fast føde food and "+{n}". The live sleep tile has a 2 px dashed role-ink edge. Tiles run newest on the right and start scrolled into view, with earlier tiles clipped off the left edge. The hint "sveip for tidligere" uses a drawn back-chevron, not a text arrow. A new tile lands with a fade-and-slide of at most 200 ms, switched off under `prefers-reduced-motion`.
- **Primary action:** exactly one navy action. It is "{navn} våknet" (sun), which opens the Søvn wake-up form, or "Start søvn" (moon).
- **Legg til:** three equal add tiles (Amming, Flaske, Fast føde), each 76 px tall with an 18 px radius, opening `/mat/ny?type=…`. Below them, the 48 px secondary "Skriv en setning" opens the sentence step.
- **Week rows:** a white 56 px row with a 16 px radius, stepping 60 px. The top line holds the day label (13/600), totals in Caption (sleep and number of meals) and a chevron. The whole row opens `/oversikt/{dato}`. The meal lane is centred 33 px from the top and uses shape marks with a role-ink edge: amming is a 10 px circle, flaske a 7×14 tall pill and fast føde a 10 px square. Mark centres are pushed right to stay at least 13 px apart. The sleep lane sits 42 px from the top: an 8 px Quiet Lilac track with 10 px periwinkle bands (1.2 px sleep-ink edge) at least 20 px wide. Meals and sleep never overlap. The legend sits on its own line under "Siste 7 dager". Meaning is carried by shape as well as colour.
- **Day view (screen 04):** a back header with "{Ukedag} {d}. {måned}" and the subline "Søvn {varighet} · {n} måltider". Entries are 56 px rows in role fill, stepping 62 px: pictogram, time at 14/700, role and value at 14/600, and a detail line. Each row ends in a visible 44 px delete circle, white at 55% with the trash in role ink. Tapping it turns the row into a white inline confirmation with an Error Rose Edge: "Slette {rolle} kl. {tt:mm}?" / "Kan ikke angres.", with "Avbryt" and the danger button "Slett". If the delete fails, the row comes back with an error banner.
- **Empty states:**
  - Band (screen 03): two dashed tile slots and "Første hendelse havner her, i rekkefølge."
  - Empty week: the card "Uka fylles opp etter hvert som du logger." / "Hver dag får sin egen rad på en klokkeakse."
  - A single empty day in an otherwise filled week gets an empty row with zero totals.
  - Empty day (screen 20): three dashed slots, "Ingen hendelser denne dagen." / "Du kan legge inn søvn og måltider i ettertid.", and the compact secondary buttons "Søvn" (`/sovn/ny?dato=`) and "Måltid" (`/mat/ny?dato=`).
- **Wide layout (from 640 px):** the column is centred at up to 640 px. The band and the week rows use the full 640 px, so the band shows more tiles. The primary action and the add row stay in a centred block of up to 480 px. Tiles, marks, the 20 px band minimum and the 13 px mark spacing keep their mobile sizes.
- **Design rules:** role fills mean only Søvn, Amming, Flaske or Fast føde. There is one navy action per screen. Dashed edges mean only provisional states (the live sleep, an empty slot). The board is flat with no shadows, and all numbers use tabular numerals. The day is a sequence of tiles, never a table or a stats hero.

## Cross-Story Dependencies

- All three stories read the overview query that Epic 2 (sleep part) and Epic 3 (meals, with `first_for_child`) built. Without that data, the board falls back to its empty states.
- 5.1 reuses Epic 2's sleep start and wake-up flow and Epic 3/4's `mat/ny` (`?type=` and the sentence step).
- 5.2 adds `axisOffset` to `lib/time.ts`. 5.3 builds on 5.2's week rows, which link to the day view.
- 5.3 reuses Epic 2 and 3's delete endpoints. Its empty state links to `sovn/ny` and `mat/ny`, which already read `?dato=`.
