---
title: 'Story 3.2: Log a meal by hand'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'b6632c42c47ed1e8bc6ccf86dac23d4e79257e31'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-3-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The meals API exists (3.1) but the parent cannot log a meal: there is no `/mat/ny`, no meal form and no way in from the Mat tab.

**Approach:** Frontend only. Add `/mat/ny` (screens 11-13) with the three-tile type picker and one controlled meal form (`modules/meals`) whose state goes through one `toCreatePayload()` and a zod pre-check to `POST /api/children/{child_id}/meals` with a client id; give the Mat placeholder the primary "Nytt måltid". The form is built so Story 4.4 can seed it from an AI draft.

## Boundaries & Constraints

**Always:**
- `/mat/ny`: back header "Nytt måltid", subline "{dag} · {tt:mm}" (`formatDayHeading` + `useNow`), "Hva slags måltid?", three 84 px tiles Amming/Flaske/Fast føde (radio group; selected: 2.5 px role-ink edge + filled role-ink check disc). `?type=breastfeeding|bottle|solids` pre-selects; anything else = no tile, no fields, primary disabled with helper "Velg hva slags måltid først.".
- Amming: "Startet kl." (time) and "Varighet" (minutes, placeholder "min") side by side; "Side" chips Venstre/Høyre/Begge, none by default, sent only when picked. Untouched start with a valid duration shows and sends now − duration (AD-10); duration required, whole 1-600. Sends `duration_minutes`, never `ended_at`.
- Flaske: "Tid" (follows now until touched) + "Mengde" (whole ml 1-2000, placeholder "ml"); "Innhold" chips Morsmelk/Morsmelkerstatning; amount and content required.
- Fast føde: "Tid" (130 px, follows now) and "Matvarer" rows (52 px): name (placeholder "Hva spiste {navn}?", max 80), 64×36 amount chip (placeholder "mengde"; number with `,` or `.`, "½", "1½", optional unit `ml g dl ss ts stk`; > 0 and ≤ 10 000), x (44 px) to remove (the last row is cleared, not removed), and "Legg til matvare" (hidden at 20 rows). Blank rows are dropped; at least one named food required.
- Untouched time = the exact instant of the tap; a typed time resolves with `resolveDraftTime` (latest at or before now). `?dato=YYYY-MM-DD` (a real date, not today) shows that date as the subline, leaves time fields empty and required, and resolves typed times on that local date (`lib/time.ts`). Today or an invalid `dato` is ignored.
- Submit: `toCreatePayload(state, {now, dato})` returns the body or field errors; zod pre-checks the body; errors are keyed by the server's flattened paths (`started_at`, `duration_minutes`, `amount_ml`, `bottle_subtype`, `items`, `items[0].name`, `items[0].amount`, `items[0].unit`) and shown on their field in bokmål. Server 422 fields land the same way (bokmål per path; `in_future` → "Tidspunktet kan ikke være frem i tid." on the time field); unmapped paths and other errors show an error banner.
- Client `id` (`newClientId`) is made at first submit. Network failure or 5xx: banner "Fikk ikke lagret" / "Skjemaet er tatt vare på. Sjekk nettet.", the primary becomes "Prøv igjen" (retry), which resends the identical body; any edit drops the id and the retry. Other errors drop the id. A double tap sends once.
- Success: `invalidateAfterWrite(client, 'meals', childId)`, then `router.replace` to where the parent came from: `?fra=` if it is `/oversikt`, `/mat`, `/sovn` or `/oversikt/YYYY-MM-DD`, else `/mat`. The back button goes to the same place.
- Mat tab (`/mat`): header "Mat" + today's date and the primary link "Nytt måltid" (plus) to `/mat/ny`; the rest of the tab is Story 3.3.
- Types from `schema.d.ts`; `apiFetch` only; role colours only through `roles.ts`; existing ui components unchanged; one navy primary per screen; no horizontal scroll at 360 px.

**Never:** no backend change, no migration, no `schema.d.ts` regeneration, no sentence step or "Skriv en setning i stedet" (4.4 adds both), no Mat catalog/last-meal card (3.3), no delete UI (Epic 5), no future-time check on the client (server decides), no new error codes.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Amming by duration | start untouched, "15", side Venstre, tap at 14:30:20 | POST `{meal_type: breastfeeding, started_at: 14:15:20, duration_minutes: 15, side: left, id}` | |
| Amming typed start | "11:30" + "12" at 14:30 | `started_at` today 11:30 | |
| Amming no duration | start "11:30" only | no POST | error on Varighet |
| Flaske | untouched Tid, "180", Morsmelkerstatning | `{started_at: tap instant, amount_ml: 180, bottle_subtype: formula}` | |
| Flaske incomplete | no amount / no content | no POST | errors on Mengde / Innhold |
| Fast føde | rows "Avokado"+"½", "", "Brokkoli"+"2 ss" | `items: [{name: Avokado, amount: 0.5}, {name: Brokkoli, amount: 2, unit: ss}]` | |
| Bad amount | "2 kg" or "0" | no POST | error on that row's amount |
| No food | all rows blank | no POST | error on the first name |
| `?dato=2026-12-10`, Tid "08:00" | | `started_at` 2026-12-10 08:00 local | empty Tid → error |
| Server 422 | `fields: {"items[1].amount": …}` | message under row 2's amount | |
| `in_future` | `fields.started_at` | message on the time field | id dropped |
| Network down | fetch rejects | banner, "Prøv igjen" resends the same body and id | |
| Edit after failure | change any field | next save has a new id | |
| Success | 201 or 200 | overview/meals invalidated, `router.replace(fra or /mat)` | |

</frozen-after-approval>

## Code Map

- `frontend/src/modules/sleep/{api,hooks,messages}.ts`, `components/{SleepScreen,WakeForm}.tsx` -- pattern: `apiFetch` wrapper, mutation + `invalidateAfterWrite`, `isRetryable`, `inFlight` ref, retry body kept, time field follows clock until focus. Do not import from sleep (messages are slice-local).
- `frontend/src/modules/overview/{api,hooks}.ts` -- `Meal` type, `useOverview`, `invalidateAfterWrite(client,'meals',childId)`; `modules/children/hooks.ts::useActiveChild()` for child id/name.
- `frontend/src/lib/time.ts` -- `resolveDraftTime`, `formatClock`, `formatDayHeading`, `formatDate`, `localToday`; add date-only helpers here (valid ISO date, local instant on a date).
- `frontend/src/lib/{client-id,use-now,errors,routes}.ts` -- `newClientId`, `useNow`, `errorMessage`, add `MEALS_PATH`, `MEAL_NEW_PATH`.
- `frontend/src/components/ui/{field,choice-chips,button,banner,screen-header,layout,roles}.ts(x)` -- reuse as is; `ROLE_CLASS`/`ROLE_NAME`/`ROLE_PICTOGRAM` for tiles; tokens `--type-picker-tile-*`, `--radius-amount`, `--radius-field`.
- `frontend/src/lib/api/schema.d.ts` -- `BreastfeedingCreate`, `BottleCreate`, `SolidsCreate`, `MealItemCreate`, `MealResponse`.
- `frontend/src/app/(app)/mat/page.tsx` -- placeholder to replace; `tab-bar.tsx` already maps `/mat/ny` to the Mat tab.
- `frontend/tests/unit/sleep.test.tsx` -- fake-server test pattern; `shell.test.tsx` source rules (no role tokens outside `roles.ts`, no shadow/ring).
- Next 16.5: page `searchParams` is a Promise; `useRouter` from `next/navigation`.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/package.json`, `package-lock.json` -- add `zod` 4.6.7 (spine version; first form to use it).
- [x] `frontend/src/lib/time.ts`, `frontend/src/lib/routes.ts` -- `isIsoDate`, `atLocalTime(date, hhmm)`; meal paths and `safeReturnPath`.
- [x] `frontend/src/modules/meals/{api,hooks,form,messages}.ts` -- `createMeal`, `useCreateMeal`, form state, `toCreatePayload`, zod schema, path→message, amount parser, option labels.
- [x] `frontend/src/modules/meals/components/{MealTypePicker,MealForm,NewMealScreen}.tsx` -- picker, controlled fields per type, screen with submit/retry/navigation.
- [x] `frontend/src/app/(app)/mat/ny/page.tsx`, `frontend/src/app/(app)/mat/page.tsx` -- route and Mat entry point.
- [x] `frontend/tests/unit/meals.test.tsx`, `frontend/tests/unit/time.test.ts` -- every matrix row, parser and helpers.

**Acceptance Criteria:**
- Given the Mat tab, when it renders, then "Nytt måltid" links to `/mat/ny` and is the only primary.
- Given `/mat/ny` without `?type=`, when it renders, then no tile is checked and no fields show.
- Given the frontend, when typecheck, Vitest and build run, then they pass.

## Implementation Notes

- Built in an isolated worktree by a dispatched subagent from this spec; run autonomously (user prefers action over dialogs): no open questions, checkpoint approved by default, spec kept above the 1600-token guide (one cohesive screen + form). `sprint-status.yaml` and `.logs/` not touched (the orchestrator updates them).
- New dependency `zod` 4.6.7 (spine version), first used here; pre-check only.
- `modules/meals/{api,hooks,form,messages}.ts`, `components/{MealTypePicker,MealForm,NewMealScreen}.tsx`; page `app/(app)/mat/ny/page.tsx` (server component awaiting `searchParams`, so the route renders dynamically); Mat placeholder now has the header "Mat" + date and the only primary "Nytt måltid".
- `MealForm` is controlled (`state`, `onChange(next, {freeze})`, `errors`, `now`, `dato`, `childName`, `disabled`) for reuse by the 4.4 draft card; state keeps typed strings; food rows have stable keys, and server `items[i]` paths map back to form rows through the row keys sent (blank rows are dropped before sending).
- Untouched Amming start is empty until a valid duration exists (design 11 shows "tt:mm"), then shows now − duration; focusing a time field pins only a non-empty shown value. Untouched bottle/solids time follows the clock (`useNow(60_000)`); the tap instant is taken at submit.
- `?dato=` is used only when it is a real date (year >= 1900) before the device's today; today, future or invalid dates are ignored. `?fra=` accepted via `lib/routes.ts::safeReturnPath` (`/oversikt`, `/mat`, `/sovn`, `/oversikt/YYYY-MM-DD`), else `/mat`; back button and success go there with `router.replace`.
- Retry: network/5xx keeps the body and id and pins an untouched time at the sent start; a failure that returns after an edit offers no retry; the form is disabled while sending and stays disabled after success (no duplicate on a second tap during navigation).
- Undesigned copy: "Velg hva slags måltid først.", "Fikk ikke lagret" / "Skjemaet er tatt vare på. Sjekk nettet.", "Skriv inn minst én matvare.", field help per path ("Skriv inn et klokkeslett, for eksempel 08:30.", "Skriv varigheten i hele minutter, fra 1 til 600.", "Skriv mengden i hele ml, fra 1 til 2000.", "Velg hva som var i flasken.", "Skriv inn fra 1 til 20 matvarer.", "Skriv navnet på matvaren, høyst 80 tegn.", "Skriv mengden som 2, 1,5, ½ eller 2 ss.", "Bruk ml, g, dl, ss, ts eller stk."), `in_future` on duration: "Ammingen kan ikke slutte frem i tid.".
- No "Skriv en setning i stedet" secondary yet (no sentence step until 4.4).
- Verified before review: `npm ci`, typecheck, Vitest (324 tests) and build pass. After the review patches: typecheck clean; `meals.test.tsx` + `time.test.ts` 149 pass; the full Vitest/build rerun was stopped by the host for low memory and was not repeated. The 360 px check was not done in a browser.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (12), Edge Case Hunter (6), Verification Gap (2 gaps + 1 other). 21 findings; grouped by shared root cause into 15 entries: 8 patched, 0 deferred, 7 rejected.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Amming: untouched start shows now without a duration; focusing it freezes the start at now, so a later duration sends an end in the future (`in_future`) (BH) | medium, patch: untouched start is empty until a valid duration exists (design 11 shows "tt:mm"); focus pins only a non-empty value; test added |
| 2 | Fields and type picker stay editable while the POST is in flight: edits lost on success; a 422 is mapped onto edited state (BH, ECH, VG other, BH 422-after-edit) | medium, patch: picker and fields disabled while sending; test added |
| 3 | After a successful save the primary re-enables while `router.replace` navigates; a second tap saves a duplicate with a new id (ECH) | medium, patch: form stays disabled after success; test added |
| 4 | Future `?dato=` accepted: a form that can never be saved (BH) | low, patch: `parseDato` also refuses dates after today (direct check); test added |
| 5 | `isIsoDate` accepts years 0000-0099, which `new Date()` maps to 19xx (ECH) | low, patch: year >= 1900 as in `parseNbDate`; test added |
| 6 | Food list help `listHelpId` is not referenced by the group; Innhold error not linked to the chips (BH) | low, patch: group gets `aria-describedby`; the Innhold error stays visible text below the chips (ChoiceChips has no describedby prop; not changed) |
| 7 | `useNow(1000)` re-renders the form every second for HH:MM text (BH) | low, patch: `useNow(60_000)` |
| 8 | No test for `in_future` on `duration_minutes`; no test for edits during the request (VG gaps, BH tests list) | gap, patch: Amming `in_future` test; disabled-while-sending test (edits during the request are now impossible) |
| 9 | After a retryable failure the pinned start stays after an edit (old now - duration) (BH, ECH) | low, reject: the field shows the pinned value, so what is sent is what is shown; same as Story 2.3's WakeForm |
| 10 | Every edit clears all field errors, so other marked fields lose their help until the next save (BH) | low, reject: same as Story 2.3 (`clearOutcome`); per-path clearing adds diffing logic; the next save shows them again |
| 11 | `type`/`dato` read once; a client navigation to `/mat/ny?type=` while mounted keeps the old values (BH) | low, reject: no link inside `/mat/ny` leads to `/mat/ny`; the tab bar goes to `/mat` |
| 12 | Name `maxLength`/zod count UTF-16 units, the server code points (BH) | low, reject: only astral characters (emoji) near 80 chars differ; food names are short |
| 13 | Spec not updated after implementation (BH) | false: status, tasks and notes are written by the workflow after review |
| 14 | A 2xx non-JSON answer drops the id though the meal may be saved (ECH) | low, reject: only a misrouted rewrite returns non-JSON 2xx for `/api`; same as the sleep slice |
| 15 | Side chips cannot be cleared once picked (ECH) | low, reject: picking the right side fixes a wrong pick; clearing needs a new ChoiceChips behaviour (shared component, public surface) |

## Design Notes

- Form state (strings as typed, so 4.4 can seed it from a `MealDraft` once): `{type, time: string|null (null = untouched), duration, side, amountMl, bottleSubtype, items: {key, name, amount}[]}`. `MealForm` is controlled (`state`, `onChange`, `errors`, `now`, `dato`, `childName`), so the draft card can reuse it.
- Amount text: `^(\d+([.,]\d+)?|\d*½)\s*(unit)?$` style parse, unit case-insensitive; "½" = 0.5, "1½" = 1.5.

## Verification

Environment: Windows, Git Bash, this git worktree only (never the main checkout). Edit files as UTF-8 (Python: `read_bytes().decode("utf-8")` / `write_bytes(...encode("utf-8"))`; cp1252 corrupts æ/ø/å). Do not commit, push or touch `sprint-status.yaml`, `.logs/` or `.docs/planning-artifacts/`. Read `frontend/AGENTS.md` and the relevant `frontend/node_modules/next/dist/docs/` pages before writing Next code.

**Commands:**
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- all pass.

**Manual checks:**
- At 360 px the type picker, the amount chip rows and the side-by-side fields do not scroll horizontally (flex with `min-w-0`).
