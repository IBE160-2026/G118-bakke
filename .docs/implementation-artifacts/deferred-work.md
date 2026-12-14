# Deferred work

- source_spec: `.docs/implementation-artifacts/spec-1-1-run-the-app-with-one-command.md`
  summary: Automate the grading-path smoke check (compose up, then `:3000/api/health`, `/api/nope`, `/api/docs`).
  evidence: Verification Gap review: compose order, rewrite and startup sequence are only checked by hand; planned as Playwright against compose in Story 6.1.
  resolved: Story 6.1 (`spec-6-1-the-three-journeys-pass-end-to-end.md`) -- `frontend/tests/e2e/grading-path.spec.ts` checks `/api/health` (200, `ai_mode: "mock"`), `/api/nope` (404 `not_found` envelope), `/api/docs` and `/api/openapi.json` through the frontend on the published port; the journeys then run against the same stack. That only the frontend port is published stays a compose-file fact, not a browser check.
- source_spec: `.docs/implementation-artifacts/spec-4-1-a-guard-that-only-keeps-what-the-sentence-says.md`
  summary: (RESOLVED 2026-12-13 in Story 3.1: inflection_bases() merge rule, see spec-3-1) Decide the canonical food name when a confirmed AI draft keeps a definite or plural form ("bananen", "bananer") so the catalog does not split one food into two.
  evidence: Blind Hunter review: the guard keeps the provider's sentence-matched words and `normalize_name()` does not strip suffixes; Story 3.1's upsert keys on `normalize_name()` only.
  resolved: Story 3.1 (2026-12-13) -- the food upsert merges inflected forms with `inflection_bases()` ("banan" and "bananene" share one food, named by the spelling logged first; `test_inflected_forms_share_one_food`); see `spec-3-1-meal-entries-with-one-create-contract.md`. Resolution line added by retro action 5.

- source_spec: `.docs/implementation-artifacts/spec-1-2-dagsrytme-look-and-shared-controls.md`
  summary: Add DESIGN.md frontmatter tokens for the sizes the components hard-code (header subline 14/400, chip text 13.5/500, avatar initials 18/600 and 28/600, confirm title 14/600, secondary heights 48 and 44, pressed-state mix ratios), then switch the components to them.
  evidence: Blind Hunter review; the values come from DESIGN.md prose and the generator, but without frontmatter tokens the drift test cannot guard them.

- source_spec: `.docs/implementation-artifacts/spec-1-3-sign-in-and-one-tap-demo.md`
  summary: Server-side session revocation (token version on `users`, checked in `current_user`) so logout and "sign out everywhere" end a copied token before its 30-day expiry.
  evidence: Blind Hunter review; AD-6 chose stateless HS256 cookies, so logout only clears the cookie.

- source_spec: `.docs/implementation-artifacts/spec-1-4-add-the-first-child.md`
  summary: Decide whether the shared demo account should stay writable by every visitor (children now, profile edits and entries later) or become read-only / per-visitor, since one visitor's input (possibly a real name) is visible to all demo visitors until the next reset-demo.
  evidence: Blind Hunter review; `POST /api/children` (and Story 1.5's PATCH) accept writes on the single demo user, which AD-6/AD-17 define as one ordinary shared account wiped only at startup.
  resolved: 2026-12-13, decided by the user (retro action 6) -- the demo stays writable for every visitor so the grader can log entries; it is reset on Railway (`railway restart --service backend`, whose start runs `reset-demo`) just before hand-in, when the user says so.

- source_spec: `.docs/implementation-artifacts/spec-1-4-add-the-first-child.md`
  summary: Make child creation retry-safe (client_id per AD-26) so 'Prøv igjen' after a lost reply cannot create a second child.
  evidence: Story 1.4 build note; AD-26 currently covers only sleeps and meals, and the app keeps using the earliest child.
  resolved: Retro action 7 (2026-12-13, `8e77ba8`, spec `spec-retro-7-retry-safe-child-create.md`) -- `POST /api/children` takes an optional client `id`; the same id from the same user returns 200 with the stored child, another user's id is 409 `conflict`; `/barn/ny` reuses the id only for an unchanged retry after a network error or 5xx and blocks double taps. Leftover: see the retro-7 entry below.

- source_spec: `.docs/implementation-artifacts/spec-2-1-sleep-entries-that-can-never-overlap.md`
  summary: Add a migration round-trip test (downgrade to the previous revision and upgrade to head, on an isolated database) covering 0001-0003.
  evidence: Verification Gap and Blind Hunter review; no test calls `alembic downgrade`, so a broken `downgrade()` (e.g. 0003 dropping `sleep_entries`) would only surface on a manual rollback. Checked by hand in Story 2.1.

- source_spec: `.docs/implementation-artifacts/spec-2-1-sleep-entries-that-can-never-overlap.md`
  summary: Type the error envelope's `details` (e.g. a `SleepConflictDetails {id, started_at, ended_at}` model) so `schema.d.ts` describes `details.conflict` and Story 2.5 needs no hand-written type (AD-4).
  evidence: Blind Hunter review; `ErrorBody.details` is `dict[str, Any]` since Story 1.1, so the generated client has no type for the `sleep_overlap` conflict.
  resolved: Story 2.5 (`spec-2-5-log-a-sleep-after-the-fact.md`) -- `app/core/errors.py` `ErrorDetails {conflict?: SleepConflict {id, started_at, ended_at}}`, `ApiError.details` typed, `schema.d.ts` regenerated; the frontend reads `ApiError.details.conflict` without a cast.

- source_spec: `.docs/implementation-artifacts/spec-2-2-one-shared-read-of-the-day-and-week.md`
  summary: Refuse bare numeric strings (e.g. "1765062000", ".5") for `started_at`/`ended_at` on `POST/PATCH /sleeps`, as the overview query already does, ideally with one shared ISO-only validator in `app/core`.
  evidence: Blind Hunter review of Story 2.2; `sleep/schemas.py::_iso_text_only` passes any `str`, and Pydantic's `AwareDatetime` reads numeric strings as Unix times (verified with `TypeAdapter(AwareDatetime).validate_python("1765062000")`).
  resolved: Story 2.5 -- one `app/core/instants.py` (`iso_text_only`, `Instant`) refuses numbers and number-only text; used by `sleep/schemas.py` (POST/PATCH) and the overview query; API tests added.

- source_spec: `.docs/implementation-artifacts/spec-2-4-rate-and-delete-today-s-sleeps.md`
  summary: Let the parent delete the open (running) sleep on the Søvn tab, so a sleep started by mistake or left running for over a day can be removed and re-logged.
  evidence: Story 2.4 planning; screen 05 has no delete control on the live sleep card and the AC covers completed sleep cards only, while 'Tidspunkter rettes ved å slette og legge inn på nytt.' assumes every sleep can be deleted (the API already allows DELETE of an open sleep).

- source_spec: `.docs/implementation-artifacts/spec-2-5-log-a-sleep-after-the-fact.md`
  summary: Announce form field errors to screen readers (move focus to the first invalid field or add a live error summary) across all forms, starting with `components/ui/field.tsx`.
  evidence: Blind Hunter review of Story 2.5; field help is only linked via `aria-describedby` and no form calls `focus()`, so a screen-reader user tapping "Lagre søvn" with an empty or clashing time hears nothing (WCAG AA aim, NFR).
  resolved: Retro action 4 (2026-12-13, `0863b08`, spec `spec-retro-4-announce-field-errors.md`) -- `useFocusFirstInvalid` in `components/ui/field.tsx` moves focus to the first `aria-invalid` control after a submit with field errors (client or server) in sign-in, sign-up, new child, profile, new sleep, wake-up and every meal step; error banners remount so `role="alert"` speaks on every failure. Leftovers: see the retro-4 entries below.

- source_spec: `.docs/implementation-artifacts/spec-3-2-log-a-meal-by-hand.md`
  summary: Merge the duplicate local-date validators `parseLocalDate` (Story 2.5) and `isIsoDate` (Story 3.2) in `frontend/src/lib/time.ts` into one, and use it for every `?dato=` reader.
  evidence: Stories 2.5 and 3.2 were built in parallel and each added its own YYYY-MM-DD check (2.5 also rejects dates before 1900; 3.2 checks that in the caller).
  resolved: Retro action 3 (2026-12-13, `fba7ebd`) -- `isIsoDate` is the one check (`parseLocalDate` removed; `NewSleepForm` reads `?dato=` with it); also `meals/schemas.py` now uses `app.core.instants.iso_text_only` instead of its own copy.

- source_spec: `.docs/implementation-artifacts/spec-4-4-from-sentence-to-confirmed-meal.md`
  summary: Move focus to the new heading (or the sentence box) when `/mat/ny` changes step (sentence, draft, manual), so keyboard and screen-reader users hear "Sjekk utkastet" and keep their place.
  evidence: Blind Hunter review of Story 4.4; the tapped button unmounts on each step change and focus falls to the body; `ScreenHeader` has no way to focus its heading.
  resolved: Story 4.5 (`spec-4-5-when-the-draft-or-the-save-fails.md`) -- `NewMealFlow` focuses the new step's `h1` (tabIndex -1) on every step change (sentence, draft, manual, fill yourself), not on first load; same pattern as Story 2.4's delete; `ScreenHeader` unchanged.

- source_spec: `.docs/implementation-artifacts/spec-4-4-from-sentence-to-confirmed-meal.md`
  summary: Decide in Story 4.5 whether a draft with `question_ignored: true` shows a fixed bokmål line (for example that questions are not answered), since 4.4 shows nothing.
  evidence: Blind Hunter review of Story 4.4; the endpoint reports the flag but no screen or AC gives it copy.
  resolved: Story 4.5 -- yes: the draft step shows a fixed info banner above "Du skrev", "Barneloggen beskriver bare det du logger, og gir ikke råd." / "Utkastet viser bare måltidet du skrev om." (undesigned copy); it gives way to the save-failure banner.

- source_spec: `.docs/implementation-artifacts/spec-5-1-today-on-the-board.md`
  summary: Check the Oversikt board in a real browser at 360, 390 and 640 px (no horizontal page scroll, the band spans the 640 px column, primary and add row in the 480 px block) against screens 02, 02-360 and 03.
  evidence: Blind Hunter review of Story 5.1; `board.test.tsx` asserts class names only (jsdom has no layout), and no dev server or Playwright run was available during the build. Natural home: Story 6.1's 360 px Playwright journeys.
  resolved: Story 6.1 -- Playwright runs every journey at 360, 390, 640 and 1280 px: no horizontal page scroll on any screen, the band spans the column (`checkBoard`), and from 640 px every form block (primary, add row) is centred at up to 480 px. The run found and fixed one bug: an Amming tile's sr-only side text escaped the band's scroller and widened the page when the tile lay right of the view (`DayTile` is now `relative`).

- source_spec: `.docs/implementation-artifacts/spec-5-1-today-on-the-board.md`
  summary: Test the day band's landing memory when sessionStorage throws (private mode / blocked storage), so new tiles still land from the in-page fallback.
  evidence: Verification Gap review of Story 5.1; replacing the `memory` fallback in `DayBand.tsx` with `undefined` still passed every test.

- source_spec: `.docs/implementation-artifacts/spec-4-5-when-the-draft-or-the-save-fails.md`
  summary: When a draft answer keeps the parent on the `/mat/ny` sentence step (declined, or an error such as 404), move focus to the new banner or the sentence box so keyboard and screen-reader users hear why.
  evidence: Blind Hunter and Edge Case Hunter review of Story 4.5; "Lag utkast" is disabled while the request runs, so focus falls to the body, and a `role="status"` banner mounted with its text may not be announced. Story 4.5 moves focus only on step changes.

- source_spec: `.docs/implementation-artifacts/spec-5-2-the-last-week-as-rows-on-a-clock-axis.md`
  summary: Check the week rows in a real browser at 360, 390 and 640 px: no horizontal page scroll, the legend on one line, marks and bands in the generator's places.
  evidence: The jsdom tests assert only classes and CSS strings; layout needs a browser run (Playwright, Story 6.1), as with 5.1's band.
  resolved: Story 6.1 -- at 360, 390, 640 and 1280 px: no horizontal page scroll, the legend on one line, six rows spanning the column less the gutters, and yesterday's row's meal marks counted against its "{n} mål" before and after a delete (UJ-3). Exact mark and band positions against the generator are still only covered by the jsdom CSS-string tests.

- source_spec: `.docs/implementation-artifacts/spec-5-3-open-a-day-and-delete-a-mistake.md`
  summary: Let `/sovn/ny` read `?fra=` (via `safeReturnPath`) so a sleep logged from the empty day view returns to `/oversikt/{dato}` instead of the Søvn tab.
  evidence: Blind Hunter and Edge Case Hunter review of Story 5.3; `NewSleepForm` always calls `router.replace(SLEEP_PATH)` and its back button goes to `/sovn`, while the "Måltid" link already returns with `fra`.

- source_spec: `.docs/implementation-artifacts/spec-5-3-open-a-day-and-delete-a-mistake.md`
  summary: Check the day view in a real browser at 360, 390 and 640 px (no horizontal page scroll, long food lists truncating, the live row's dashed edge) against screens 04 and 20.
  evidence: Blind Hunter review of Story 5.3; `day-view.test.tsx` runs in jsdom without layout, and no dev server or Playwright run was available during the build. Natural home: Story 6.1.
  resolved: Story 6.1 -- UJ-2 and UJ-3 open the empty day, a day with one night sleep and a full demo day (incl. the inline delete confirmation) at 360, 390, 640 and 1280 px with no horizontal page scroll and every target at least 44 px. The live row's dashed edge is not reached: a running sleep only shows in today's day view, which has no in-app entry point (entry below).

- source_spec: `.docs/implementation-artifacts/spec-5-3-open-a-day-and-delete-a-mistake.md`
  summary: Give today's day view an in-app entry point (for example the "I dag" band heading or a tile tap), so a meal logged today by mistake can be deleted without waiting a day.
  evidence: Story 5.3 planning; 5.2's week rows cover only the 6 days before today and the 5.1 band is not tappable, so `/oversikt/{today}` is reachable only by URL while FR-12 names the day view as the meal delete surface.
  note: Story 6.1 left this open; UJ-3 deletes a meal from yesterday's day view (the first week row).
  resolved: 2026-12-13 (user-approved) -- the "I dag" heading in the day band is a link (with a chevron, 44 px hit area) to `/oversikt/{today}`; `board.test.tsx` checks the href.

- source_spec: `.docs/implementation-artifacts/spec-1-6-create-an-account-in-the-app.md`
  summary: Bring the spine in line with open signup: AD-20 still says "There is no IP-based limiting" and that Next adds no X-Forwarded-For, and the out-of-scope list (and the Railway section) still says the one Real Account is created only by CLI.
  evidence: Blind Hunter review of Story 1.6; AD-6 was amended 2026-12-13, but the build was not allowed to edit `.docs/planning-artifacts/`. Sign-up now has a per-IP limit (rightmost X-Forwarded-For, IPv6 per /64) plus a global cap of 50/h.
  resolved: 2026-12-13 (`fe98225`, then `7f51add`) -- spine AD-6 is "Cookie session, demo login and open signup"; AD-20 has the signup limits (10/h per IP, 50/h global) and the X-Real-IP rule; the Real Account line names `/registrer`; the out-of-scope list says "IP-based rate limiting beyond signup". Resolution line added by retro action 5.

- source_spec: `.docs/implementation-artifacts/spec-1-6-create-an-account-in-the-app.md`
  summary: On Railway, check that the per-IP sign-up key is the real client: two sign-ups from different networks land in different buckets, and a forged X-Forwarded-For does not escape the bucket.
  evidence: Story 1.6 confirmed locally that the Next rewrite passes X-Forwarded-For through unchanged and adds none; whether Railway's edge appends the client IP as the rightmost entry is unverified without a deploy (Story 6.3). If it does not, the global cap (50/h) is the only bound. Unverified severity: medium.
  resolved: Story 6.3 (2026-12-13, `7f51add`) -- on Railway a forged X-Forwarded-For reached the backend as the rightmost entry (11 requests, all 409), so `client_ip` now prefers X-Real-IP, which Railway's edge overwrites; after redeploy the same forged requests gave 10 x 409 then 429. Test `test_client_ip_prefers_x_real_ip`. Resolution line added by retro action 5.

- source_spec: `.docs/implementation-artifacts/spec-retro-7-retry-safe-child-create.md`
  summary: After a lost reply on `/barn/ny`, editing a field before "Prøv igjen" sends a new id (AD-26 drops it after any edit), so a second, hidden child can be created; the earliest child stays active and children cannot be deleted. Fix idea: while the form holds an unconfirmed id and the content changed, GET that id and PATCH the change instead of a new POST.
  evidence: Retro action 7 build review; the same rule is harmless for sleeps (the overlap check refuses the copy) and meals (visible and deletable), but not for children. Severity: medium, needs a lost reply plus an edit.

- source_spec: `.docs/implementation-artifacts/spec-retro-4-announce-field-errors.md`
  summary: Check with NVDA + Chrome and VoiceOver on iOS that a field which already had focus (Enter pressed in it) is announced again after blur-then-focus; if a reader stays silent, refocus in the next animation frame.
  evidence: Retro action 4 build review; jsdom and Playwright confirm the focus moves, but not what a screen reader speaks.

- source_spec: `.docs/implementation-artifacts/spec-retro-4-announce-field-errors.md`
  summary: Link the draft's "Mangler" notes under «Side» and «Innhold» on `/mat/ny` to their choice groups (`aria-describedby`), so the note is read when focus lands on the group.
  evidence: Retro action 4 build review; carried over from Story 4.4, the notes are plain text beside the choices.

- source_spec: `.docs/implementation-artifacts/spec-7-3-the-bleie-role-in-dagsrytme.md`
  summary: Bring `.impeccable/design.json` in line with root `DESIGN.md` (the Lemon Bleie pair, the droplet mark, the five-tab bar and the 2×2 add row), e.g. with `/impeccable document`.
  evidence: Story 7.3 and 7.4/7.5 build reports; DESIGN.md was updated by hand, the Impeccable sidecar was not.
  resolved: Epic 7 retro (2026-12-14, `epic-7-retro-2026-12-14.md`) -- `.impeccable/design.json` regenerated: Lemon Bleie in `colorMeta`, five tabs, droplet marks and "· n bleier" in Week Row, a diaper Day Tile, the 400 px breakpoint, and the narrative taken verbatim from DESIGN.md.

- source_spec: `.docs/implementation-artifacts/spec-7-4-7-5-diapers-frontend.md`
  summary: The week legend with five roles fits on one line at 360 px with about 4 px to spare; below 360 px whole items wrap to a second line.
  evidence: Story 7.5 build report and screenshot `b-360-oversikt.png`; 360 px is the smallest width NFR2 requires.
  resolved: Epic 7 retro (2026-12-14, finding C2) -- 8 px between legend items below a 400 px viewport (10 px from it), about 12 px to spare at 360 px; `checkBoard` now requires at least 8 px to spare on every Playwright width. Below 360 px whole items still wrap (outside NFR2).

- source_spec: `.docs/implementation-artifacts/epic-7-retro-2026-12-14.md`
  summary: Extend the migration round-trip test above to 0004 and 0005 (`0005_diapers` downgrade drops `diaper_entries`); epic 7 retro action 1.
  evidence: Epic 7 retro finding C3; `0005_diapers` was taken down and up by hand only (spec-7-1-7-2, Implementation Notes), and no test calls `alembic downgrade`.
