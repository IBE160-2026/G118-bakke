# Epic 7 Context: Diaper logging

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Diaper logging was cut to Tier 2 in the PRD, then moved back into this release on 2026-12-13 as a course correction: Epics 1–6 were done and accepted two days before the 2026-12-15 deadline, the brainstorm had it in Tier 1, and daily use showed it was missed. The parent logs a diaper change on its own Bleie tab (time, wet / dirty / both, optional colour and consistency, optional comment), and diapers appear in the day band, the week rows and the day view like any other role, with delete. The work is built on the branch `feature/bleier` and merged to `main` only when every test is green, with a production backup before the migration rolls out.

## Stories

- Story 7.1: Diaper entries in the API
- Story 7.2: Demo diapers for four weeks
- Story 7.3: The Bleie role in Dagsrytme
- Story 7.4: Log a diaper change on the Bleie tab
- Story 7.5: Diapers on the board, the week and the day view
- Story 7.6: Journeys, README and demo script with diapers

## Requirements & Constraints

- A Diaper Entry belongs to a Child and has a time (`changed_at`), a kind (`wet`, `dirty`, `both`), an optional colour (`yellow`, `brown`, `green`, `black`, `other`) and an optional consistency (`runny`, `soft`, `firm`), both only for `dirty` or `both`, plus an optional comment (at most 500 characters). It has no duration and never interacts with sleep overlap.
- Correction is delete and re-log; there is no edit.
- Diapers show in the 7-day overview and the day view next to sleeps and meals, and can be deleted from the day view.
- UI copy is sentence-case bokmål. Role name "Bleie"; kinds "Våt", "Skitten", "Begge"; colours "Gul", "Brun", "Grønn", "Svart", "Annen"; consistencies "Rennende", "Myk", "Fast".
- Logging a diaper takes under 10 seconds with one hand; every tap target is at least 44×44 px; no horizontal page scroll at 360 px.
- The demo child gets about four weeks of fictional diaper changes, deterministic for the same "now".

## Technical Decisions

- Table `diaper_entries`, API resource `diapers` under `/api/children/{child_id}/diapers` (POST create, DELETE; no PATCH). Migration `0005_diapers`.
- Existing rules apply unchanged: ownership checks per child (demo account only reaches the demo child), instants in UTC with `Z` and naive times rejected, one overview read that returns everything the board needs (extended with `diapers[]` and `last_diaper_changed_at`), and a client-supplied `id` that makes create idempotent (same user → 200 with the stored entry; another user's id → 409).
- `frontend/src/lib/api/schema.d.ts` is regenerated from OpenAPI, never hand-edited.
- Root `DESIGN.md` front-matter is the single token source; `globals.css` declares each token exactly once and a Vitest drift test enforces it. Role colours are used only through `components/ui/roles.ts` (Roles Only Rule).

## UX & Interaction Patterns

- A fifth role pair, **Lemon Bleie** (`diaper-fill` / `diaper-ink`), distinct from the other four fills with ink on fill at least 4.5:1. Used for diaper tiles and a droplet mark on the week axis (shape encodes role as well as colour).
- A new line pictogram `diaper` in the same 24 px, 2 px stroke, round-cap style as the others.
- Tab bar with five tabs: Oversikt, Søvn, Mat, Bleie (`/bleier`, owns `/bleier/*`), Profil.
- The Bleie tab mirrors the Mat/Søvn tabs: header, one navy primary ("Nytt bleieskift" → `/bleier/ny`), a "last diaper" card and today's count, with a dashed empty card when there is nothing.
- Diapers are day tiles in time order in the "I dag" band, droplet marks in the week row's meal lane (13 px spacing rule), and entry rows with delete in the day view.

## Cross-Story Dependencies

- 7.1 (API) comes first; 7.4 and 7.5 need its endpoints and the regenerated schema. 7.2 needs 7.1's service.
- 7.3 (tokens, pictogram, role, tab) is frontend-only and independent of the API; 7.4 and 7.5 build on it.
- 7.6 needs all of the above and runs the full Playwright suite in Mock Mode.
