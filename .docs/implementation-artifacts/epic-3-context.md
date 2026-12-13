# Epic 3 Context: Meal logging and the Food Catalog

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

The parent logs breastfeeding, bottle or solids with one manual form, picks the type by tile, can delete a mistake (API here; the designed delete surface is the day view in Epic 5), and sees on the Mat tab when the child last ate and a Food Catalog that grows by itself (first time, times logged, "Ny" badge). The epic delivers the `meals` slice (incl. `foods`), the single meal create contract that the AI draft confirm (Epic 4) must reuse, `mat/ny` with the manual forms, the Mat tab, the meal part of the shared overview endpoint, and four weeks of fictional demo meals so the grader sees a full catalog right after "Prøv demo". Final deadline 2026-12-15.

## Stories

- Story 3.1: Meal entries with one create contract
- Story 3.2: Log a meal by hand
- Story 3.3: The Mat tab and the Food Catalog
- Story 3.4: Demo meals for four weeks

## Requirements & Constraints

- Meal type is `breastfeeding`, `bottle` or `solids`, chosen by tile. Breastfeeding: start time, duration or end time, optional side (`left/right/both`). Bottle: time, amount in ml, subtype (`expressed_breast_milk`/`formula`), both required. Solids: time and ≥ 1 food item, each with optional amount/unit (`ml, g, dl, ss, ts, stk`).
- An unknown food name is created in the catalog automatically and never blocks the entry. The catalog shows first logged date and times logged per child.
- Meals are create and delete only; correction is delete and re-log (no PATCH, no in-place edit).
- Logging takes under 10 seconds, one-handed. Tap targets ≥ 44 px, WCAG AA, no horizontal page scroll at 360 px.
- Every screen has a visible empty and error state; error copy says what is kept and what to do next.
- Demo data is fictional only; `reset-demo` never touches Real Accounts. Logs never contain entry values, food names or child names.

## Technical Decisions

- **DB (migration in the same change):** `meal_entries` (`id`, `child_id` FK cascade, `meal_type`, `started_at` NOT NULL = always the start, nullable `ended_at`, `side`, `amount_ml`, `bottle_subtype`, `created_at`, one CHECK per type); `foods` (`id`, `user_id` FK cascade, `name`, `normalized_name`, unique `(user_id, normalized_name)`); `meal_items` (`id`, `meal_entry_id` FK cascade, `food_id`, nullable `amount`, nullable `unit`). Deleting a meal deletes its items but keeps the food row.
- **Create contract:** `POST /api/children/{child_id}/meals` takes a discriminated union on `meal_type`: `BreastfeedingCreate {started_at, ended_at | duration_minutes, side?}` (server normalizes to `ended_at`), `BottleCreate {started_at, amount_ml, bottle_subtype}`, `SolidsCreate {started_at, items[1..]{name, amount?, unit?}}`. Items go by `name`, never `food_id`. The existing `MealDraft` (Epic 4) uses the same field names, all optional, with `time` instead of `started_at`; keep them aligned.
- **Errors/validation:** 422 field paths flattened without the union tag (`items[0].amount`), matching the draft's `missing[]`; any time more than 5 min past the server clock → 422 `in_future`. Codes only from the closed registry. `DELETE /{id}` → 204, also when already gone under an owned child. Child via `require_owned_child` (404 if not owned); state-changing routes use `require_same_origin`.
- **Idempotent create:** client UUID `id` generated at first submit, reused only for "Prøv igjen" with an unchanged payload, dropped on success or any edit. Server looks it up first: same child → 200 with the stored entry; other child → 409 `conflict`. Follow the sleep slice's create order.
- **Food normalization:** `core/text.py::normalize_name()` (NFC, trim, casefold, collapse whitespace) is the only normalizer (also used by the AI guard). Upsert in the meal-create transaction with `ON CONFLICT (user_id, normalized_name) DO UPDATE SET name = foods.name RETURNING id`; display name = first spelling. Known open item: definite/plural forms ("bananen", "bananer") are not merged by the normalizer.
- **Derived catalog stats (per child, at read time, never stored):** `first_logged_at = min(started_at)`, `times_logged = count(meal_items)`, `first_for_child` = item with minimum `(started_at, meal_entry.id, meal_item.id)`. "Ny" = `first_logged_at` inside the current `sevenDayWindow()`. Foods with 0 items for the child are hidden, not deleted. `GET /api/children/{child_id}/foods` returns them sorted newest first by `first_logged_at`.
- **Overview extension:** `meals[]` (currently typed as unknown items) becomes the window's meals with type fields and items (food name, amount, unit, `first_for_child`); `last_meal_started_at` ignores the window. The `overview` slice remains the only one reading another slice's repository. Server never derives a local day.
- **Client:** one meal form component and one `toCreatePayload()` in `modules/meals` serve the manual and (later) the draft path; zod pre-checks only, the server decides. Breastfeeding with only a duration pre-fills start = now − duration. Writes call `invalidateAfterWrite(client, 'meals', childId)` (invalidates `overview` and `meals`); Mat reads `useOverview()`; query keys `[slice, child_id, …]`. Types only from the regenerated `schema.d.ts`; `apiFetch` is the only `fetch` caller; `lib/errors.ts` maps codes to bokmål. Local-time logic only in `lib/time.ts` (extend, don't duplicate).
- **Demo seed:** extend the pure, deterministic generator (`DEMO_TZ=Europe/Oslo`, fixed RNG seed, per-day RNG) with ~28 days of all three meal types and gradually introduced foods; write through the `meals` service in the same transaction as the demo child and sleeps; every time ≤ now − 1 min. The last 7 days contain ≥ 1 first-time food and exactly one day with no sleeps and no meals (the sleep seed's empty day, today − 3). Seed tests run at 00:05, 06:00, 23:55 and both DST days and assert Real Account rows are untouched.
- **Tests:** unit tests for `normalize_name()` without a DB; API tests against `TEST_DATABASE_URL` with per-test rollback.

## UX & Interaction Patterns

- **`mat/ny` (screens 11–13):** back header "Nytt måltid" + date and time; "Hva slags måltid?" with the 84 px type picker (selected tile: 2.5 px role-ink edge + filled check disc). `?type=` pre-selects; without it no tile and no fields. Optional `?dato=YYYY-MM-DD` resolves times on that date and shows it in the subline (used by Epic 5).
  - Amming: "Startet kl." + "Varighet" side by side; "Side" chips "Venstre / Høyre / Begge" (none by default).
  - Flaske: "Tid" (now) + "Mengde" (ml); "Innhold" chips "Morsmelk / Morsmelkerstatning"; amount and content required.
  - Fast føde: "Tid" (130 px, now) and "Matvarer" rows (52 px: name with placeholder "Hva spiste {navn}?", 64×36 amount chip "mengde" (amount + optional unit, "½" = 0.5), x to remove) plus "Legg til matvare"; ≥ 1 named food required.
  - Primary "Lagre måltid" (check); secondary "Skriv en setning i stedet" (pen, 48 px). On success return to where the user came from. Server 422 messages land on their fields; `in_future` on the time field. Network failure: error banner saying the form is kept, "Prøv igjen" resends the same `id`.
- **Mat tab (screens 10, 21):** header "Mat" + date; primary "Nytt måltid" (plus); card "Siste måltid kl. {tt:mm}" with "{rolle} · {varighet} siden"; "Matkatalog" (17/600) with "{n} matvarer · nyeste først"; 56 px rows with name 15/600, "Første gang {d. mnd}", "1 gang" / "{n} ganger", and an apricot "Ny" badge. Empty: dashed card "Matkatalogen er tom." / "Hver ny matvare du logger under fast føde havner her, med datoen den ble smakt første gang.". Foods request failure: error banner with "Prøv igjen" while "Nytt måltid" still works.
- **Design rules:** role colours only for their role: Amming blush (`#ffd6e1`/`#6e1d3b`), Flaske mint (`#cdeedc`/`#14532d`), Fast føde apricot (`#ffe1b6`/`#6b3c08`; also the "Ny" badge). Selected chips use the form's role fill, 2 px role-ink edge and a check. One navy primary per screen; Control Edge on control boundaries; no shadows; sentence-case bokmål; tabular numerals.

## Cross-Story Dependencies

- Builds on Epic 1 (children, ownership/same-origin guards, error envelope, `apiFetch`, `lib/errors.ts`, `lib/time.ts`, `useActiveChild()`, shared buttons/chips/fields/banners/type tiles/pictograms, `(app)` shell, demo seed) and Epic 2 (overview endpoint and `useOverview()`, `invalidateAfterWrite`, the sleep slice's idempotent-create pattern, the pure seed generator and its tests).
- 3.1 provides the tables, create contract, `normalize_name()` and overview meals used by 3.2–3.4. 3.2 builds `mat/ny` on it; 3.3 adds the foods endpoint and the Mat tab; 3.4 extends the demo seed via the `meals` service.
- Epic 4 (4.4, 4.5) reuses the meal form, `toCreatePayload()` and `POST …/meals` for the draft confirm in `mat/ny`. Epic 5 reuses overview meals, `mat/ny?dato=` and meal delete in the day view.
