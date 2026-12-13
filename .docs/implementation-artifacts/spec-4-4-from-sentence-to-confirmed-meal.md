---
title: 'Story 4.4: From sentence to confirmed meal'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '30b96db21873ad0ecc41fbc1303fd0a8ea069689'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-4-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The draft endpoint (4.2/4.3) and the manual meal form (3.2) exist, but the parent cannot describe a meal in a sentence: `/mat/ny` opens straight into the manual form.

**Approach:** Frontend only. `/mat/ny` becomes three steps inside one page (AD-12): the sentence step (screen 07, default), the draft step "Sjekk utkastet" (screens 08/14/15) and the manual form (3.2). The draft is a `useMutation` (`modules/ai_draft/{api,hooks}.ts`) whose `ok` response seeds the shared `MealForm` state once; "Lagre måltid" saves through the same `toCreatePayload()` and `POST …/meals` with a client id as the manual form.

## Boundaries & Constraints

**Always:**
- Sentence step: header "Nytt måltid" + the 3.2 subline and back link; `MealTypePicker` with 104 px tiles (optional hint, `?type=` pre-selects); label "Beskriv det med en setning"; a 132 px sentence box (18 px radius, 1.5 px Control Edge, 2 px navy outline while focused, Title Large text, max 500 chars) holding the mic hint "Du kan også diktere med tastaturet."; primary "Lag utkast" (pen); centred note "Ingenting lagres før du har sjekket utkastet."; secondary "Fyll ut selv i stedet" → manual form with the picked type. The manual form gets the secondary "Skriv en setning i stedet" (pen, 48 px) under its primary → sentence step, sentence and type kept.
- "Lag utkast": a blank sentence shows "Skriv en setning først." on the box and sends nothing. Otherwise POST `/children/{id}/ai/meal-draft` `{sentence (trimmed), meal_type? (hint), client_local_time (device HH:MM; "23:59" with `?dato=`)}`. Box, picker and buttons lock while pending; the primary reads "Lager utkast …". Only the newest request may change the step; a response that arrives after leaving the sentence step is ignored.
- `ok` with a `meal_type` → draft step, seeded once from that response: header "Sjekk utkastet" / "{Amming|Flaske|Fast føde} · ikke lagret ennå" with an in-page back button (→ sentence step, sentence kept, nothing saved); "Du skrev" block (Quiet Lilac, 18 px) quoting «sentence sent»; dashed role-ink draft card (22 px, role fill) headed by the role pictogram + "Utkast", holding `MealForm` in draft mode (role-ink labels); primary "Lagre måltid" (check) beside a 120 px "Forkast" that `router.replace`s to the return path (`safeReturnPath(fra)`) without saving.
- Seeding: `time` → typed time (resolved with `resolveDraftTime`, or on `?dato=`); numbers as text; food amounts as chip text ("½", "1½", "1,5", "2 ss"); no item → one blank row. Missing time stays untouched: it shows now (breastfeeding: now − duration once the duration is valid), follows the clock and is saved as the tap instant, like the manual form.
- `missing[]` marks (dashed role-ink edge + role-ink note), each kept until that field is touched (edited; a time field also on focus) or the meal is confirmed: `time` → time field ("Starttid står ikke i setningen. Fyll inn." for breastfeeding, else "Tiden står ikke i setningen. Fyll inn."); `duration_minutes` "Varigheten står ikke i setningen. Fyll inn."; `amount_ml` "Mengden står ikke i setningen. Fyll inn."; `side` "Siden står ikke i setningen. Velg, eller la den stå tom." and `bottle_subtype` "Innholdet står ikke i setningen. Velg." as notes under the chips (chips have no dashed state); `items` → first name row, "Matvaren står ikke i setningen. Fyll inn."; `items[k].amount` → that row's chip dashed with placeholder "?", and below the list "Mengden for {matvare[, …] og …} står ikke i setningen." / "Fyll inn, eller la den stå tom.". Notes of side-by-side fields sit full width under the pair.
- Saving (manual and draft) shares one controller: client id at first send, network/5xx keeps body and id for "Prøv igjen", any edit drops them, success → `invalidateAfterWrite` + `router.replace(back)`. On the draft step the retry banner reads "Fikk ikke lagret" / "Utkastet er tatt vare på. Sjekk nettet." above "Du skrev".
- Basic non-`ok` path (4.5 replaces it): stay on the sentence step, sentence kept, one banner: `fallback`/`empty`/network/5xx/ok-without-type → info "Fikk ikke laget utkast nå" / "Skriv setningen på en annen måte, eller fyll ut selv."; `declined` → info "Barneloggen beskriver bare det du logger, og gir ikke råd. Skriv hva barnet spiste eller drakk, så lager vi et utkast."; other errors (429 included) → error banner with `errorMessage(code)`.
- Types from `schema.d.ts`; `apiFetch` only; role colours only via `roles.ts`; meals imports only `ai_draft/hooks.ts`; one navy primary per step; no horizontal scroll at 360 px.

**Never:** no backend change, migration or `schema.d.ts` regeneration; no `POST …/meals` without the confirm tap; no draft kept in the query cache; no model text shown; no type picker on the draft step; no screen 16/17 layouts beyond the banners above (Story 4.5); no Mat tab or Oversikt edits (3.3, 5.1).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Solids (08) | ok `{solids, time 10:00, items [Banan 0.5, Havregrøt]}`, missing `[items[1].amount]` at 14:30 | Tid 10:00, Banan "½", Havregrøt "?" dashed + note; save → `started_at` today 10:00, items `[{Banan, 0.5}, {Havregrøt}]`, client id | |
| Amming (14) | ok `{breastfeeding, duration 15, side left}`, missing `[time]` | start shows 14:15, dashed, note; focus clears the mark; save → tap − 15 min | |
| Flaske (15) | ok `{bottle, 15:00, 150, expressed_breast_milk}` | no marks; save → today 15:00, 150, expressed_breast_milk | |
| Edits kept | edit a field, then window focus / clock tick | value stays | |
| Any status | ok, empty, declined, fallback, 429 | no `POST …/meals` until "Lagre måltid" | |
| Forkast / back | draft step | replace(back) / sentence step with sentence; nothing saved | |
| Stale draft | "Fyll ut selv i stedet" while pending | late response ignored | |

</frozen-after-approval>

## Code Map

- `frontend/src/modules/meals/components/NewMealScreen.tsx` -- splits into the step owner (sentence/draft/manual) and the save controller (extract the existing submit/retry logic into `modules/meals/use-meal-save.ts` unchanged in behaviour).
- `frontend/src/modules/meals/components/MealForm.tsx` -- add optional `draft: {marks}` mode: role-ink labels (`Field.labelRole`), `Field.missing`, dashed "?" amount chips, borderless rows, full-width notes; manual mode unchanged.
- `frontend/src/modules/meals/form.ts` -- add `draftToForm(draft, missing)` → `{state, marks}`, `formatAmount`, `clearTouched(marks, prev, next)`; reuse `newFoodRow`, `parseAmount`, `toCreatePayload`.
- `frontend/src/modules/meals/components/MealTypePicker.tsx` -- optional `tall` (104 px).
- `frontend/src/components/ui/{screen-header,button}.tsx` -- `ScreenHeader.onBack` / `BackButton onClick` (in-page back button, same look); `Field`, `Banner`, `PrimaryButton`, `SecondaryButton` reused unchanged.
- `frontend/src/modules/ai_draft/{api,hooks}.ts` (new) -- `requestMealDraft`, `useMealDraft(childId)` (`useMutation`, no cache), types `GuardedDraft`, `MealDraft`.
- `frontend/src/lib/{time,routes,client-id,errors}.ts`, `modules/overview/hooks.ts::invalidateAfterWrite` -- reuse.
- `frontend/tests/unit/meals.test.tsx` -- its `renderNewMeal` now taps "Fyll ut selv i stedet" first.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/modules/ai_draft/api.ts`, `hooks.ts` -- draft request + mutation.
- [x] `frontend/src/modules/meals/form.ts`, `messages.ts`, `use-meal-save.ts` -- seeding, marks, copy, shared save controller.
- [x] `frontend/src/components/ui/screen-header.tsx`, `button.tsx`, `modules/meals/components/MealTypePicker.tsx` -- in-page back, tall tiles.
- [x] `frontend/src/modules/meals/components/{MealForm,NewMealScreen,SentenceStep,DraftStep}.tsx` -- steps and draft mode.
- [x] `frontend/tests/unit/meal-draft.test.tsx`, `meals.test.tsx` -- every matrix row, sentence-step layout, non-ok banners, seeding helpers.

**Acceptance Criteria:**
- Given `/mat/ny`, when it opens, then the sentence step shows and the only primary is "Lag utkast".
- Given the frontend, when typecheck, Vitest and build run, then they pass.

## Design Notes

Seeding happens in the mutate call's `onSuccess` into a new `DraftStep` keyed by the request number; its state lives in `useState` initialisers, so re-renders and refetches cannot overwrite edits. Marks are a set of form paths (`started_at`, `duration_minutes`, `side`, `amount_ml`, `bottle_subtype`, `items[key].name`, `items[key].amount` keyed by row key).

## Verification

**Commands:**
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- all pass.

**Manual checks:**
- At 360 px the draft card's side-by-side fields and the "Lagre måltid" / "Forkast" row do not scroll horizontally.

## Implementation Notes

- Built in an isolated worktree by a dispatched agent, autonomously (user prefers action over dialogs): no open questions; checkpoint approved by default; spec kept above the 1600-token guide (one cohesive flow). Implemented directly from the spec rather than through a second implementation subagent (low memory on the host; the planner already held the full context). `sprint-status.yaml` and `.logs/` not touched.
- New files: `modules/ai_draft/{api,hooks}.ts`; `modules/meals/{draft.ts, use-meal-save.ts}`; `modules/meals/components/{SentenceStep,DraftStep}.tsx`. `NewMealScreen.tsx` now owns the three steps; its 3.2 submit/retry logic moved unchanged into `useMealSave` (manual form and draft confirm share it). Draft copy lives in `draft.ts` (not `messages.ts`) to stay clear of Story 3.3's parallel edits.
- Shared UI additions (no restyle): `BackButton` takes `onClick` as an alternative to `href` (in-page step back, never history), `ScreenHeader.onBack`; `ROLE_CLASS[role].placeholder` (role-ink "?" of a missing amount); `MealTypePicker.tall` (104 px tiles).
- "Fyll ut selv i stedet" stays enabled while a draft is pending (escape from a slow model, AI_TIMEOUT_SECONDS up to 10 s); the late answer is dropped (request numbering + `mutation.reset()`). Box, hint and "Lag utkast" lock.
- Manual → "Skriv en setning i stedet" keeps the sentence and passes the picked type as the hint; the manual fields are not kept (a fresh form next time).
- The sentence uses Title Large (17/600) per DESIGN.md typography (the generator draws 400).
- Draft mode: labels of fields in role ink (`Field.labelRole`), "Matvarer" in role ink; the `ChoiceChips` labels stay ink (shared component has no label colour). Food rows lose their edge; filled amount chips get the lilac ground; "Legg til matvare" gets a role-ink edge and text. Side/content marks are role-ink notes only (chips have no dashed state). A mark hides while its field shows an error; confirming clears all marks.
- `client_local_time` is the device HH:MM, or "23:59" with `?dato=` (the whole past day has passed); with `?dato=` the draft time resolves on that day and an untouched time is empty and required, as in 3.2.
- `question_ignored` is not shown (no designed copy; nothing model-written is rendered).
- Verified before review: `npm ci`, typecheck, Vitest 410 tests (16 files), build pass.
- Review patches: `DraftStep` renders its own header; back is ignored while a save is pending or after success; "Forkast" locks the step while it navigates; `useMealSave.submit()` returns whether it sent, and the marks clear only on a sent confirm (a confirm stopped by field errors keeps the marks of fields not in error); focusing a time field clears its mark even when nothing is frozen (`?dato=`, Amming without a valid duration), via `MealForm` `draft.onTouch`; missing-amount and missing-name rows point `aria-describedby` at the list note; the amount note turns general when a marked row has no name. Tests added for every mark and note rendered, `?dato=` through the page (23:59, saved on that day, empty required start), back during a save, "Forkast" then save, 5xx and ok-without-type drafts.
- Verified after review: typecheck, Vitest 419 tests (16 files), build pass. The 360 px check was not done in a browser.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (15), Edge Case Hunter (13), Verification Gap (2 gaps + 1 other). 31 findings; grouped by shared root cause into 19 entries: 6 patched, 0 deferred, 13 rejected.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Header back on the draft step stays live during a save: `DraftStep` unmounts, `leave()` never runs, the parent can save the meal again (BH, ECH) | medium, patch: `DraftStep` owns the header and ignores back while locked; test added |
| 2 | "Lagre måltid" still works after "Forkast" until the navigation lands: a discarded draft can be saved (ECH) | low, patch: "Forkast" locks both buttons; test added |
| 3 | Every confirm tap clears all marks, even one stopped by field errors, so untouched missing values lose their mark; the "error hides a mark" rule was unreachable (BH, VG other) | medium, patch: `submit()` returns whether it sent; marks clear only then; bottle test rewritten |
| 4 | Focusing the time field does not clear its mark with `?dato=` or for Amming without a valid duration (no freeze edit) (BH) | low, patch: `draft.onTouch("started_at")` on focus; tests added |
| 5 | Missing-amount/name notes are not linked to the row inputs; chip notes not linked to their radio group (BH, ECH) | low, patch for the rows (`aria-describedby` → list note); chips keep a visible note only (`ChoiceChips` has no describedby prop; adding one widens a shared component) |
| 6 | "Mengden for …" lists fewer foods than marked when a marked row has a blank name (BH, ECH) | low, patch: general note unless every marked row has a name; test added |
| 7 | No rendered test for duration/side/content/food-name marks, multiple names, `?dato=` request body; matrix cases 5xx, ok-without-type, back/Forkast during save untested (VG gaps, BH) | gap, patch: tests added (36 in `meal-draft.test.tsx`) |
| 8 | Back while "Prøv igjen" shows drops the retry id; a new draft could save the meal twice (ECH) | low, reject: same rule as AD-26/3.2 (any edit, here a new sentence, makes a new meal); "Forkast" stays the way out |
| 9 | Draft step never shows the day (`?dato=` date lost; a typed time later than now resolves to yesterday) (BH) | low, reject: the subline is designed copy ("{type} · ikke lagret ennå"); the guard resolves 12-hour times to the past, so a later time needs an explicit 24-hour reading; nothing links `?dato=` yet |
| 10 | `draftToForm` marks duration/amount/side/content even if filled (BH, ECH) | false: the guard's `_missing()` lists only blank fields of the result it returns |
| 11 | Seeded values not clamped: > 20 items, names > 80, negative/exponent/long amounts, non-integer duration/ml (BH, ECH) | false: `MealDraft`/`DraftItem` limit items to 20, names to 80, amounts > 0, duration/ml to ints; the guard keeps only numbers written in the sentence |
| 12 | `missing` may contain `items[i].name` (ECH) | false: the guard emits only `items` and `items[i].amount` |
| 13 | The type hint cannot be removed once picked (BH, ECH) | low, reject: native radio group (shared picker, 3.2); a type word in the sentence overrides the hint, and a wrong tile can be changed |
| 14 | `draftNotice` treats any non-`ApiError` as "no draft"; a 422 on the sentence shows a generic banner (BH) | low, reject: only a client bug reaches the first; the box's `maxLength` (UTF-16) is stricter than the server's 500 code points |
| 15 | `cn()` used to join id lists (BH) | low, reject: the pattern `Field` already uses; ids are not Tailwind classes, so nothing is merged away |
| 16 | `ScreenHeader` accepts `back` and `onBack` together; `href!` in `BackButton` (BH) | low, reject: no caller passes both; the union type forbids it on `BackButton` |
| 17 | Focus is not moved on step changes (BH) | low, reject: needs a focus API on `ScreenHeader`; logged in deferred-work.md with the other screen-reader gaps |
| 18 | Manual edits are dropped by "Skriv en setning i stedet" (ECH); `question_ignored` never shown (BH) | low, reject: spec decisions (fresh manual form; no designed copy, no model text); question flag noted for Story 4.5 in deferred-work.md |
| 19 | Spec tasks name `form.ts`/`messages.ts`, but seeding and copy live in `draft.ts` (ECH claim) | reject: fix would edit this spec; the Implementation Notes say where the code is |
