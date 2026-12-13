# Epic 2 Context: Sleep logging

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

The parent starts a sleep with one tap when the child falls asleep, sees it running, records the wake-up later (also the next morning, across midnight), logs a forgotten sleep after the fact, rates it calm / restless / not rated (changeable any time) and deletes a mistake. Overlapping sleeps are rejected in 100% of cases with a clear bokmål message, and nothing is ever changed silently. The epic delivers the `sleep` slice, the Søvn tab and `sovn/ny`, the shared overview read endpoint and its client query (sleep part, later extended by meals and the Oversikt board), and four weeks of fictional demo sleep so the grader sees patterns right after "Prøv demo". Final deadline 2026-12-15.

## Stories

- Story 2.1: Sleep entries that can never overlap
- Story 2.2: One shared read of the day and week
- Story 2.3: Start a sleep and record the wake-up
- Story 2.4: Rate and delete today's sleeps
- Story 2.5: Log a sleep after the fact
- Story 2.6: Demo sleeps for four weeks

## Requirements & Constraints

- Start a sleep with only a start time; add the end later (including the next day). Duration is computed, never typed. An open sleep is visibly distinct from a completed one.
- Overlap rejection holds in 100% of test cases, including cross-midnight; touching endpoints are allowed. Never relaxed for UX. Covered by automated tests before Tier 1 is done.
- Quality is `calm`, `restless` or `not_rated`; `not_rated` is never shown or counted as calm. Quality is the only in-place edit; wrong timestamps are fixed by delete and re-log.
- Logging a sleep takes under 10 seconds, one-handed. Tap targets ≥ 44 px, WCAG AA, no horizontal page scroll at 360 px.
- Every screen has a visible empty state and error state (failed save, network error). Error copy says what is kept and what to do next.
- Demo data is fictional only; `reset-demo` never touches Real Accounts. Logs never contain entry values or names.

## Technical Decisions

- **Interval semantics:** half-open `[started_at, ended_at)`; open sleep = `[started_at, +∞)`; at most one open sleep per child; `ended_at > started_at`. `sleep/domain.py::overlaps()` is the only overlap test (pure, no FastAPI/SQLAlchemy/other-slice imports). Every write path locks the child row (`SELECT … FOR UPDATE`) and checks the final interval once.
- **DB:** `sleep_entries` (`id`, `child_id` FK `ON DELETE CASCADE`, `started_at` timestamptz, nullable `ended_at`, `quality` NOT NULL default `not_rated`, `created_at`). Migration enables `btree_gist` and adds `EXCLUDE USING gist (child_id WITH =, tstzrange(started_at, coalesce(ended_at, 'infinity'), '[)') WITH &&)` as the race backstop. The global handler maps SQLSTATE `23P01` → 409 `sleep_overlap` (no `details`). Duration is derived on read, floored to whole minutes, never stored; `null` while open.
- **API** (nested under `/api/children/{child_id}/sleeps`, child via `require_owned_child`, state-changing routes use `require_same_origin`):
  - `POST` takes `started_at`, optional `ended_at` (after-the-fact sleep), optional `quality`, optional client `id`.
  - `PATCH /{id}` accepts only `ended_at` (when open) and `quality`, `exclude_unset`; explicit `null` → 422; `ended_at` on a completed sleep → 200 if equal, else 409 `sleep_already_completed`; quality patchable on open and completed.
  - `DELETE /{id}` → 204, also when already gone under an owned child.
  - Errors: 409 `sleep_overlap` with optional `details.conflict {id, started_at, ended_at}`; 422 `sleep_end_before_start`; 422 `in_future` for any time more than 5 min past the server clock.
- **Idempotent create:** the client generates a UUID `id` at first submit, reuses it only for "Prøv igjen" with an unchanged payload, drops it on success or any edit. The server looks it up before validation, locking and overlap: same child → 200 with the stored entry (payload ignored); other child → 409 `conflict`. A retry never overlaps itself.
- **Time:** server stores and returns UTC ISO-8601 with `Z` and never derives a local day. `frontend/src/lib/time.ts` is the only local-time code: `sevenDayWindow(localDate)`, `dayKey(started_at)` (grouping by start; a sleep is never split at midnight), `resolveDraftTime(hhmm, now)` (latest local instant at or before now), `nb-NO` formatting ("Lørdag 12. desember", "09:30", "45 min", "1 t 25 min"). It already holds Epic 1 helpers (`localToday`, `formatDayHeading`, …); extend it, don't duplicate.
- **Overview contract:** `GET /api/children/{child_id}/overview?from=&to=` (`from` inclusive, `to` exclusive, local midnights from `sevenDayWindow()`) returns `{open_sleep, last_sleep_ended_at, last_meal_started_at, sleeps[], meals[]}`. `sleeps[]` = completed sleeps whose `started_at` is in the window; `open_sleep` and `last_*` returned regardless of window. `meals[]` empty and `last_meal_started_at` null until Epic 3. The `overview` service is the only slice that reads another slice's repository.
- **Client data:** `modules/overview/hooks.ts` `useOverview()` is one TanStack query keyed `['overview', child_id, localDate]`, refetched on focus and at local midnight, shared by Søvn, Mat, Oversikt and the day view. Query keys are `[slice, child_id, …]`; every sleep mutation invalidates `overview` and `sleep`. The client sums the server's `duration_minutes`; the live timer floors to whole minutes. All types come from the generated `schema.d.ts` (regenerate after schema changes); `apiFetch` is the only `fetch` caller; `lib/errors.ts` maps codes to bokmål, including missing `details` and an open ("pågår") conflict.
- **Demo seed:** `seed/demo.py` generates ~28 days of naps and night sleeps (several crossing midnight) in `DEMO_TZ=Europe/Oslo` with a fixed RNG seed, mixed qualities, every time ≤ now − 1 min, no open sleep. Writes through the `sleep` service (so `overlaps()` applies) in the same transaction as the demo child. The generator is a pure function, deterministic for a given "now".
- **Tests:** `backend/tests/fixtures/sleep_overlap_cases.json` (cross-midnight, touching endpoints, contained, containing, open vs completed, two open sleeps, retry of a committed sleep) drives unit tests of `overlaps()`. API tests run against `TEST_DATABASE_URL` with per-test rollback; the concurrency test uses two connections and truncates (exactly one of two overlapping creates wins). Vitest covers `lib/time.ts` cross-midnight and both Europe/Oslo DST days. Seed tests run "now" at 00:05, 06:00, 23:55 and both DST days and assert Real Account rows untouched.

## UX & Interaction Patterns

- **Søvn awake (screen 19):** subline "Emma har vært våken i {varighet}" from `last_sleep_ended_at` (date when none); primary "Start søvn" (moon) creates a sleep at now in one tap; secondary "Legg inn søvn i ettertid" (clock) → `sovn/ny`; "I dag" with total "{varighet} søvn"; footnotes "Søvnkvalitet kan endres når som helst." / "Tidspunkter rettes ved å slette og legge inn på nytt.". Empty list: "Ingen søvn logget i dag.".
- **Søvn sleeping (screen 05):** live sleep card (2 px dashed sleep-ink edge on sleep fill, 22 px radius, moon + "Sover nå", running duration in Display 44/600 — its only use — and "Startet kl. {tt:mm}"); field "Våknet kl." pre-set to now with "Satt til nå. Trykk for å endre."; chips "Rolig / Urolig / Ikke vurdert" (default "Ikke vurdert"); primary "Lagre oppvåkning" (sun); "Tidligere i dag" list.
- **Sleep cards:** white card with sleep icon square, range "09:30 – 10:15", duration, delete control, editable quality chips. A failed quality PATCH reverts the chip with an error banner.
- **Delete:** 44 px round trash control (Quiet Lilac with Dusk Violet trash on white cards); tap turns the card into an inline confirm "Slette søvn kl. {tt:mm}?" / "Kan ikke angres." with "Avbryt" and danger "Slett". A failed delete restores the card with a banner.
- **Legg inn søvn (screen 06, `sovn/ny`):** back header, "Sovnet" / "Våknet" side by side, quality chips, primary "Lagre søvn". Without a date, "Våknet" resolves to the latest such time ≤ now and "Sovnet" to the latest before that; optional `?dato=YYYY-MM-DD` pins the date (used by Epic 5). On overlap: banner "Overlapper med en annen søvn" / "Emma sov {start}–{slutt}. Endre tidene, eller slett den andre søvnen først.", clashing field in error ("Må være {start} eller tidligere" / "… eller senere"), primary disabled with "Lagres når tidene ikke overlapper." until a time changes.
- **Design rules:** sleep role colours (sleep-fill `#cfd8ff`, sleep-ink `#1f2a6b`) only for sleep; one navy primary per screen; dashed edge only for the live sleep; selected chips use the role fill, a 2 px role-ink edge and a check; control boundaries in Control Edge; no shadows; sentence-case bokmål; tabular numerals.

## Cross-Story Dependencies

- Builds on Epic 1: `children` table and `require_owned_child`, `require_same_origin`, error envelope and handlers, `apiFetch`, `lib/errors.ts`, `lib/time.ts`, `useActiveChild()`, shared components (buttons, chips, fields, banners, delete control, pictograms), the `(app)` shell and the demo seed with child Emma.
- 2.1 provides the table, rules and API used by 2.3–2.6. 2.2 provides the overview endpoint, `useOverview()` and the time helpers that 2.3–2.5 read from.
- 2.3 and 2.4 build the two Søvn tab states; 2.5 adds `sovn/ny` and the full overlap UI; 2.6 extends the demo seed via the `sleep` service.
- Epic 3 extends the overview endpoint with meals (build after this epic); Epic 5 reuses the overview query, `sovn/ny?dato=` and sleep delete in the day view.
