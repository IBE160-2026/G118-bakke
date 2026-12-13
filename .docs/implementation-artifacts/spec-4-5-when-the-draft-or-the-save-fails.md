---
title: 'Story 4.5: When the draft or the save fails'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'b801e3c0e21d06706fab50f39eaef59339a8300c'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-4-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 4.4 answers every draft that is not `ok` with a basic banner on the sentence step, so after a fallback, an empty draft, a network failure or a rate limit the parent must find "Fyll ut selv i stedet" and loses sight of the sentence (screen 16 is not built). A draft with `question_ignored` says nothing, and step changes leave keyboard focus on the body.

**Approach:** Frontend only. A fourth in-page step of `/mat/ny`, "fill yourself" (screen 16), takes over every draft that cannot seed the draft step and is not `declined`; it keeps the sentence in "Du skrev" and offers the empty manual fields of the known type, saving through the shared `useMealSave`. `declined` and other errors stay on the sentence step. Screen 17 (save failure on the draft step) is already built by 4.4 and gets its missing tests.

## Boundaries & Constraints

**Always:**
- Fill-yourself step (screen 16) for `fallback`, `empty`, `ok` without a meal type, network failure and 5xx: header "Nytt måltid" / "{Amming|Flaske|Fast føde} · fyll ut selv" ("Fyll ut selv" while no type) with an in-page back (→ sentence step, sentence kept, the picked type as hint; ignored while a save is pending or after success); info banner "Fikk ikke laget utkast nå" / "Fyll ut feltene selv. Setningen din står under, så ingenting er tapt."; the "Du skrev" block quoting «sentence sent» (the 4.4 figure); `MealTypePicker` (84 px) only when no type was known on entry, then kept; the empty `MealForm` of type `draft.meal_type ?? hint` (nothing from the draft seeds it: time follows the clock as in 3.2); the one primary "Lagre måltid".
- 429 `rate_limited`: the same step, banner lines `["For mange forsøk på kort tid. Vent litt og prøv igjen.", "Fyll ut feltene selv. Setningen din står under, så ingenting er tapt."]` (the first is `errorMessage("rate_limited")`).
- A save failure on the fill-yourself step: error banner "Fikk ikke lagret" / "Skjemaet er tatt vare på. Sjekk nettet." replaces the info banner at the top, above "Du skrev"; primary "Prøv igjen" resends the same body and id; any edit drops them (3.2 rules via `useMealSave`). Other save errors: the registry banner.
- `declined`: stay on the sentence step, sentence editable, the 4.4 info banner (title "Barneloggen beskriver bare det du logger, og gir ikke råd.", line "Skriv hva barnet spiste eller drakk, så lager vi et utkast."); no draft value is read or shown. Other errors (401, 404, 422 …): sentence step, error banner with `errorMessage(code)`.
- `ok` with `question_ignored: true`: the draft step shows a fixed info banner above "Du skrev": "Barneloggen beskriver bare det du logger, og gir ikke råd." / "Utkastet viser bare måltidet du skrev om." It gives way to the save-failure banner (one banner at a time).
- Screen 17 (built in 4.4): on the draft step a failed save shows "Fikk ikke lagret" / "Utkastet er tatt vare på. Sjekk nettet." above "Du skrev", edits kept, "Prøv igjen" resends the same `id`, any edit drops it.
- Every step change inside `/mat/ny` (sentence, draft, manual, fill-yourself) moves focus to the new step's `h1` (tabIndex −1), as Story 2.4 does after a delete; not on first load.
- One navy primary per step; role colours only via `roles.ts`; shared UI components unchanged; no horizontal scroll at 360 px; no model free text rendered anywhere (only enum-mapped labels and guard-kept values on the draft step).

**Never:** no backend change, migration or `schema.d.ts` regeneration; no `POST …/meals` without the parent's tap; no draft in the query cache; no Mat tab, Oversikt or `form.ts`/`messages.ts` edits (Stories 3.3, 5.1); no retry of the draft request itself.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Fallback, hinted | hint Fast føde, `fallback` | fill-yourself, "Fast føde · fyll ut selv", Matvare 1 empty, no picker; save → `POST …/meals` solids with client id | |
| Empty with type | no hint, `empty {meal_type: bottle, time: "10:00"}` | Flaske fields empty, Tid shows now (14:30) | |
| No type known | no hint, network failure / 5xx / ok without type | picker shown, no fields until picked; subline "Fyll ut selv" then "{type} · fyll ut selv" | |
| Rate limited | 429 | fill-yourself with the 429 lines, sentence kept | |
| Declined | `declined` with junk in `draft` | sentence step, declined banner, box editable, no draft value in the DOM | |
| Back | fill-yourself, type picked | sentence step, sentence kept, that type as hint; no save | ignored while saving |
| Save fails | fill-yourself, network on save | "Fikk ikke lagret" banner, info banner gone, "Prøv igjen" resends same body; an edit → new id | |
| Draft save fails / edit | draft step, 503 then edit | retry banner; after an edit the next save has a new id | |
| Question ignored | `ok` + `question_ignored` | fixed banner on the draft step | |
| Focus | any step change | `document.activeElement` is the new `h1` | |

</frozen-after-approval>

## Code Map

- `frontend/src/modules/meals/components/NewMealScreen.tsx` -- `Step` union gains `{kind: "fill"; seq; sentence; type: MealType | null; lines: string[]}`; `makeDraft` routes non-ok results through a new pure `draftOutcome(result, error, hint)` (replaces `draftNotice`; returns `{kind: "fill", type, lines}` or `{kind: "notice", notice}`); a root `div.contents` ref + effect focuses the `h1` on step change (skip first mount); `toSentence(type)` reused by the new step's back. Keep `ManualMealForm`, `parseDato`, `draftClientTime` unchanged.
- `frontend/src/modules/meals/components/FillYourselfStep.tsx` (new) -- header + info/save banner + "Du skrev" + optional picker + `MealForm` + primary; uses `useMealSave({initial: () => emptyMealForm(type)})`.
- `frontend/src/modules/meals/components/DraftStep.tsx` -- optional `questionIgnored` prop → banner; extract the "Du skrev" figure as an exported `YouWrote` component reused by the new step.
- `frontend/src/modules/meals/draft.ts` -- copy: `fillYourselfSubline`, `noDraftLine` becomes the screen-16 line, `questionTitle/Line`; keep keys used elsewhere.
- Reuse unchanged: `components/ui/{banner,screen-header,button,layout}.tsx`, `MealForm`, `MealTypePicker`, `use-meal-save.ts`, `lib/errors.ts::errorMessage`, `messages.ts::{isRetryable, MEAL_MESSAGES}`, `roles.ts::ROLE_NAME`.
- `frontend/tests/unit/meal-draft.test.tsx` -- replace the "no draft" block (its `draftNotice` import) with fill-yourself, declined, 429, focus, question and screen-17 edit tests.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/modules/meals/draft.ts` -- copy keys.
- [x] `frontend/src/modules/meals/components/DraftStep.tsx` -- `YouWrote`, question banner.
- [x] `frontend/src/modules/meals/components/FillYourselfStep.tsx` -- screen 16.
- [x] `frontend/src/modules/meals/components/NewMealScreen.tsx` -- `draftOutcome`, fill step, focus on step change.
- [x] `frontend/tests/unit/meal-draft.test.tsx` -- every matrix row.

**Acceptance Criteria:**
- Given any draft answer or failure, when it shows, then the sentence is still readable on screen and the meal can be saved without leaving `/mat/ny`.
- Given the frontend, when typecheck, Vitest and build run, then they pass.

## Design Notes

`draftOutcome` decides once per answer: `ok` with type → draft step (unchanged); `declined` → sentence notice; `ok`-without-type/`empty`/`fallback` or a retryable error → fill with `type = result?.draft.meal_type ?? hint`; 429 → fill with the rate-limit lines; any other error → sentence notice. The fill step is keyed by `seq` like the others, so a new failure starts a fresh form.

## Verification

**Commands:**
- `cd frontend && npm ci && npm run typecheck && npm test && npm run build` -- all pass.

**Manual checks:**
- At 360 px screen 16 does not scroll horizontally.

## Implementation Notes

- Built autonomously in an isolated worktree (user prefers action over dialogs): no open questions; defaults recorded in the frozen block; checkpoint approved by default. Worktree fast-forwarded from 30b96db to main b801e3c first (4.4 and 3.3 were merged after the worktree was cut).
- Decisions: `empty` seeds nothing, not even a guard-kept time (AC: "empty manual fields"); the 429 copy keeps the registry text (AR8) and adds the screen-16 line; `question_ignored` gets a fixed banner (resolves the 4.4 deferred entry); focus moves to the step's `h1` (resolves the 4.4 deferred entry); screen 16 has no "Skriv en setning i stedet" (design shows the primary only; header back goes to the sentence).

- Spec kept above the 1600-token guide (about 2000 tokens; one cohesive flow). Implemented directly from the spec rather than through an implementation subagent (low memory on the host; the planner held the full context), as in 4.4. `sprint-status.yaml` and `.logs/` not touched.
- Code names differ from the Code Map: the subline helper is `DRAFT_MESSAGES.fillSubline`, and the question banner reuses `declinedTitle` as its title (the frozen copy is the same sentence) with a new `questionLine`; no `questionTitle` key. `YouWrote` is exported from `DraftStep.tsx` and imported by `FillYourselfStep.tsx`.
- The fill step's subline does not show a `?dato=` day (same as the draft step in 4.4); the time is empty and required there, as in 3.2.
- Verified before review: typecheck, Vitest 461 tests (17 files), build pass.
- Review patches: back from the fill step passes a type only when the parent picked it there (an answer-derived type no longer overwrites the hint); the `FillYourselfStep` comment now says the type comes from the answer; test helper `failMealPosts` only intercepts POSTs. Tests added: `?dato=` on the fill step, non-retryable save errors hiding the info and question banners, back after an answer-derived type, focus on fill -> back.
- Verified after review: typecheck, Vitest 465 tests (17 files), build pass. The 360 px check was not done in a browser.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (11), Edge Case Hunter (5), Verification Gap (2 gaps). 18 findings, grouped into 14 entries: 5 patched, 1 deferred, 8 rejected.

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Back from the fill step turns an answer-derived type into the parent's hint, unlike back from the draft step (ECH, BH) | low, patch: `onBack(showPicker ? state.type : null)`; test added |
| 2 | Comment says nothing from the answer seeds the form, but the type does (ECH claim) | low, patch: comment corrected |
| 3 | `?dato=` on the fill step untested (VG gap, BH) | gap, patch: test added (empty required time, saved on that day) |
| 4 | Info and question banners giving way to a non-retryable save error untested (VG gap, BH) | gap, patch: tests added for both steps |
| 5 | `failMealPosts` logs any request to the meals URL as a POST (BH) | low, patch: checks `init.method === "POST"`; the two older inline mocks stay (pre-existing tests) |
| 6 | Focus falls to the body and the banner may not be announced when an answer keeps the parent on the sentence step (declined, other errors) (ECH, BH) | low, defer: the notice path is 4.4's; no step change happens; logged in deferred-work.md |
| 7 | Picker hidden when the type came from the answer, so a wrong type needs back (ECH, BH) | low, reject: the guard keeps a type only when the sentence or the hint names it (AD-13); the AC and screen 16 show the fields of the known type without a picker; back keeps the sentence |
| 8 | Any non-`ApiError` counts as retryable and opens the fill step (ECH) | low, reject: `apiFetch` wraps every network and HTTP failure in `ApiError`, so only a client bug reaches it, and the fill step is the safe outcome (AD-14) |
| 9 | Focusing the `h1` means the new step's `role=status` banner may not be read (BH) | low, reject: the banner is the first content after the focused heading; naming the heading by the banner needs id plumbing through `ScreenHeader` |
| 10 | The info banner comes back after an edit that follows a failed save (BH) | low, reject: the step returns to its state before the save; tracking "tried to save" adds state for a cosmetic difference |
| 11 | The 429 line "Vent litt og prøv igjen" sits beside "Fyll ut feltene selv" with no draft retry (BH) | low, reject: the fix edits the frozen copy decision (registry text per AR8); back keeps the sentence for a later try |
| 12 | Code names differ from the Code Map; `declinedTitle` reused for the question banner (BH) | reject: the fix edits this spec; recorded in Implementation Notes; the frozen copy is the same sentence |
| 13 | Focus effect sets `tabIndex` on a React-rendered node and finds the `h1` by query (BH) | low, reject: React does not manage `tabIndex` on that `h1`; every step renders exactly one `h1` (`ScreenHeader`); same pattern as Story 2.4 |
| 14 | Remaining test gaps (junk in fill answers, back after success, picker disabled while saving, focus manual -> back) and `YouWrote` living in `DraftStep.tsx` (BH) | low, reject: the ok-without-type test already shows the answer's `amount_ml` is not filled; back and the picker use `save.locked` (tested on the draft step); manual -> back is covered by the focus test; the module split is cosmetic |

