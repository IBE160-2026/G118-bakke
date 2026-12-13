---
title: 'Announce form field errors to screen readers (retro action 4)'
type: 'bugfix'
created: '2026-12-13'
status: 'done'
route: 'dispatch'
baseline_commit: '247e5acd0f9284bec999a496de02e360c159693c'
review_loop_iteration: 0
context:
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Field errors are only linked to their field through `aria-describedby`, and no form moves focus. A screen-reader user who taps "Lagre søvn" (or any save) with an empty, unreadable or clashing value hears nothing. The same happens when a save fails twice in a row, because the retry banner stays mounted and is not announced again. Source: deferred from Story 2.5, retro 2026-12-13 action 4.

**Approach:** Add one shared hook. After a submit ends with field errors, either the client check or the server's answer, it moves focus to the first invalid control in the form, so the label and the error are read when focus lands. Build on what already exists: `Field` already sets `aria-invalid` and `aria-describedby`, food rows and the sentence box mark themselves, and `Banner` already has `role="alert"` (error) or `role="status"` (info). Fill the two gaps where no control is marked invalid: the "Innhold" chips and the "Matvarer" list.

## Boundaries & Constraints

**Always:**
- Focus moves only after a submit: the client check, or the server's answer to that submit. It never moves while the parent types, including in forms whose rules follow every keystroke.
- The target is the first focusable control with `aria-invalid="true"`, in DOM order. If there is none, it is the first focusable control inside the first invalid group. If nothing is invalid, focus stays where it is.
- When the target already has focus (Enter in the field), blur it and focus it again so the error is read.
- Form-level errors stay in `Banner` (`role="alert"`). A retry banner that stays mounted through a resend is remounted on each failure, so the next failure is announced again.
- No visual change. Controls keep their 44 px targets. The copy is unchanged.
- Decision (user's recommended approach, no dialog): move focus to the first invalid field, not to a live error summary. On a phone this opens the keyboard on that field.

**Never:**
- Do not change `frontend/src/lib/time.ts` or the `@/lib/time` import lines (merged in parallel).
- Change `NewChildForm.tsx` only with the hook line, the form `ref` and the one call in its validation branch. Do not touch the `create.mutate` call (AD-26 is built in parallel).
- No backend change. No new copy. Do not touch `sprint-status.yaml`, `deferred-work.md`, `.logs/` or `.docs/planning-artifacts/`.
- Out of scope: focus after a draft answer keeps the parent on the sentence step (the separate deferred item from 4.5), and focus loss on banner-only failures.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Empty submit | `/registrer`, `/barn/ny`, `/sovn/ny`, Profil with name cleared, sentence step blank | focus on the first invalid field (E-post, Navn, Sovnet, Navn, sentence box) | no request |
| Server field error | 409 email taken, 422 child, sleep_overlap, meal 422, wrong login | focus on the mapped field (E-post, Fødselsdato, Sovnet/Våknet, meal field, Passord) | banner stays `role="alert"` |
| Typing after errors | rules follow keystrokes (register, child, profile) | focus never moves | — |
| Bottle without Innhold | Flaske, amount OK, no subtype | radiogroup `aria-invalid`, first radio focused, its `aria-describedby` reads the error | no request |
| List-level error | `errors.items` only | "Matvarer" group `aria-invalid`, focus on "Matvare 1" | — |
| Network fails twice | retry banner shown, "Prøv igjen" fails again | banner remounted, so `role="alert"` fires again | retry body kept |
| Banner-only failure | network or 500, no field | focus unchanged, banner announced | — |

</frozen-after-approval>

## Code Map

- `frontend/src/components/ui/field.tsx` -- `Field` already wires `aria-invalid` and `aria-describedby` to `${id}-help`. Leave `Field` as is. The new hook goes here.
- `frontend/src/components/ui/banner.tsx` -- `role` is `alert` for errors and `status` for info. Leave it as is.
- `frontend/src/components/ui/choice-chips.tsx` -- no error support. Add an `error` prop.
- `frontend/src/modules/identity/components/{LoginForm,RegisterForm}.tsx` -- errors derive from `signIn.error`/`demo.error`/`signUp.error`. Register validates in `onSubmit`.
- `frontend/src/modules/children/components/{NewChildForm,ProfileForm}.tsx` -- same pattern (`create.error`, `update.error`).
- `frontend/src/modules/sleep/components/{NewSleepForm,WakeForm}.tsx` -- local `setFieldErrors`/`setFieldError` in submit and `onError`. `retryBody` keeps the retry banner mounted.
- `frontend/src/modules/meals/use-meal-save.ts` -- the one save hook for `ManualMealForm` (in `NewMealScreen.tsx`), `DraftStep` and `FillYourselfStep`. `setErrors` in `submit` and in the 422 `onError`. `retry` keeps the banner mounted.
- `frontend/src/modules/meals/components/MealForm.tsx` -- `FoodList` group (`role="group"`, `errors.items`), bottle `ChoiceChips` plus a separate `ErrorHelp`.
- `frontend/src/modules/meals/components/SentenceStep.tsx` -- the textarea already has `aria-invalid`. The blank check runs in the parent's `makeDraft`.
- Pattern to follow: `NewMealScreen.tsx` step-focus effect and `DayScreen.tsx` `pendingFocus` (focus after commit).

## Tasks & Acceptance

**Execution:**
- [x] `frontend/src/components/ui/field.tsx` -- new `useFocusFirstInvalid<T>(answer?)` returns `{ ref, focusFirstInvalid }`, plus `firstInvalidControl(root)`. A state tick plus an effect focuses after the commit. A new truthy `answer` (a mutation error) also requests focus. The target rule is the one under Always.
- [x] `frontend/src/components/ui/choice-chips.tsx` -- `error?: string`. Group `aria-invalid`, each radio `aria-describedby`, and the help rendered in the same slot and style as `ErrorHelp`.
- [x] `frontend/src/modules/meals/components/MealForm.tsx` -- pass `error` to the bottle chips and drop the separate `ErrorHelp`. `FoodList` group gets `aria-invalid` when `errors.items` is set.
- [x] `frontend/src/modules/meals/use-meal-save.ts` -- own the hook, call it on client and 422 field errors, return `formRef` and a `failures` count. The three meal forms take `ref={save.formRef}` and key the retry banner on `failures`.
- [x] Login, Register, NewChild, Profile, NewSleep, Wake, SentenceStep -- attach the hook. Request focus in each validation branch. Mutation forms pass their error as `answer`. Local-state forms call it in `onError`. NewSleep and Wake key the retry banner on a failure count.
- [x] `frontend/tests/unit/*` -- a hook unit test (target rule, group fallback, refocus, no move on typing) and per-form focus and `aria-invalid` tests in the existing files.
- [x] `frontend/tests/e2e/signup.spec.ts`, `uj2-sleep.spec.ts` -- empty "Opprett konto" focuses E-post (accessible description = error). Empty "Lagre søvn" focuses Sovnet. Overlap focuses the marked field.

**Acceptance Criteria:**
- Given any form in the I/O matrix, when a submit ends with field errors, then `document.activeElement` is the first invalid control, it has `aria-invalid="true"`, and its accessible description contains the error.
- Given the full suites, when Vitest, typecheck, `next build` and Playwright run, then all pass.

## Implementation Notes

- Planning ran autonomously, because the user prefers action over dialog. The checkpoint was auto-approved. The spec is about 2,000 tokens, over the 1,600 guide. It was kept whole, because it is one user goal: the same fix applied in every form. Splitting it by form would be artificial.
- Build ran directly in this session, without a separate implementation subagent, because the full context was already loaded. Story 2.5 did the same.
- The hook lives in `frontend/src/components/ui/field.tsx` (`useFocusFirstInvalid`, `firstInvalidControl`), not in a new `lib/` file. Forms import it on their existing `@/components/ui/field` line, so no edit sits next to an `@/lib/time` import line that is being merged in parallel. `NewChildForm` changes only on the Field import line, the hook line, the form `ref` and one call.
- Mutation-backed forms pass the mutation's `error` as `answer`. Register, NewChild and Profile pass it only when the error maps to a field (`server ? error : null`). Login passes it every time, because it has no local rules. Local-state forms (NewSleep, Wake, `useMealSave`) call `focusFirstInvalid()` in the branches that set field errors. `SentenceStep` calls it after `onMakeDraft()`.
- A programmatic focus on a time field runs that field's own `onFocus`. In the meal form this pins an untouched time and clears its draft mark, the same as a tap. In the Wake form it stops the field following the clock. Both are accepted.
- Tests: new `tests/unit/field-focus.test.tsx` covers the hook and the NewChild focus cases. Those cases are kept out of `children.test.tsx` so they do not collide with the parallel AD-26 work. Focus asserts were added to the register, identity, profile, sleep-new, sleep, meals, meal-draft and controls tests. Playwright: `signup.spec.ts` (empty form focuses E-post, mismatch focuses Gjenta passord) and `uj2-sleep.spec.ts` (empty "Lagre søvn" focuses Sovnet, overlap focuses Sovnet).

- Review patches:
  - the first food row's name also reads a list-level error (`listHelpId`);
  - banner-only failures in Register, NewChild and Profile no longer move focus to a field the parent broke while the request ran;
  - the "Start søvn" retry banner (`StartSleepButton`) is keyed on a failure count like the others;
  - `NewSleepForm` requests focus only in the field branches.

  Tests were added for these, and for a second failure on the fill-yourself step.
- Verification:
  - Vitest: 654 of 654 pass (631 before);
  - `npm run typecheck` and `npm run build` are clean;
  - Playwright: 15 of 15 pass on a separate Mock Mode stack (`-p bl-e2e-a11y`, port 3100), which was taken down afterwards.
- Deferred, reported to the user rather than written to `deferred-work.md` (the user's rule for this run):
  - whether a same-task blur and refocus is re-announced. Settle it by pressing Enter in an already focused invalid field with NVDA + Chrome and with VoiceOver on iOS. If it is silent, refocus on the next frame;
  - the draft "missing" notes under the Side and Innhold chips are still not linked to the chips. This predates the change and comes from Story 4.4.

## Spec Change Log

## Review Triage Log

| # | Finding (layer) | Verdict and evidence | Route |
|---|---|---|---|
| 1 | List-level "Matvarer" error is not in the focused "Matvare 1" description (BH, ECH, VG other) | medium: the row's `aria-describedby` pointed only at its own help or the draft note | patch: `listHelpId` on row 0, test checks the focused input's description |
| 2 | The target rule prefers a later focusable invalid control over an earlier invalid group (BH) | false: no form renders an invalid group before a separate invalid field. The bottle chips come last, Side and quality are never invalid, and the food rows sit inside their group, where the invalid row is the better target. It matches the frozen rule | reject |
| 3 | Same-task blur and focus may not be re-announced, and it runs blur and focus handlers (BH) | maybe-false: it depends on the screen reader's focus-event dedupe; jsdom cannot tell. It would be medium if true. The handlers only reformat the time, as leaving the field does | defer (reported) |
| 4 | The `answer` effect fires on banner-only errors when a local rule was broken during the request (BH, ECH) | low: real, if rare. The fix is a direct argument change | patch: pass the error only with server field errors, plus a register test |
| 5 | Focus speech may cut off the overlap or wrong-login alert (BH) | maybe-false and low: the focused field still reads its own corrective error | reject |
| 6 | A focused chip shows no ring after a pointer tap on Lagre (BH) | low: `:focus-visible` follows the last input modality as designed. Adding a red chip edge would be a visual change (Never) | reject |
| 7 | ChoiceChips takes no caller `aria-describedby`, the draft chip notes are unlinked, and the error class string is duplicated (BH) | low: predates this change (Story 4.4 notes). The class duplication is cosmetic | defer (reported) and reject |
| 8 | No browser test for the meal rows of the matrix (BH) | low: the jsdom tests now check the focused control's description. Playwright covers register and sleep | reject |
| 9 | Brittle `getElementById(aria-describedby)` lookups and weak "focus unchanged" asserts (BH) | low: the lookups fail loudly if ids are ever merged. The weak asserts were a direct fix | patch: record `activeElement` before and compare |
| 10 | SentenceStep relies on the parent validating synchronously (BH) | false: `makeDraft` sets the error in the same batch, so the outcome does not happen today | reject |
| 11 | `NewSleepForm.onError` requests focus for every branch; `failures` doc says "banners" (BH) | low: harmless today, but a hidden ordering dependency. Direct fix | patch |
| 12 | Fill-yourself step has no test that a second failure re-announces (VG) | low: a regression gap, verified by reading `meal-draft.test.tsx` | patch: twice-failing test |
| 13 | `StartSleepButton` retry banner not remounted (VG) | medium: the same silent repeat failure the Problem names, on "Start søvn" | patch: failure key plus a test |
| 14 | Programmatic focus runs the time fields' `onFocus` (pins an untouched time, clears the draft mark) (ECH) | low: it happens only after a 422 on an untouched time, which needs device clock skew. It equals a tap. The fix needs a guard flag through Field | reject |
| 15 | A checked radio in an invalid group is not the focus target (ECH) | low: no 422 can hit a chosen `bottle_subtype` (client enum). The fix adds a branch | reject |
| 16 | An invalid group with no enabled control stops the search (ECH) | false: groups are invalid only after a failed submit, when nothing is locked | reject |
| 17 | The focused chip itself lacks `aria-invalid` (ECH) | low: the frozen matrix puts `aria-invalid` on the radiogroup. Each radio's description reads the error | reject |

## Design Notes

DOM query over refs per field: the forms already render `aria-invalid` exactly where the error shows, so one rule covers every form without threading refs through `Field`, `MealForm` or the food rows. A tick state (not a ref flag) guarantees a re-render even when the same error string is set again.

## Verification

**Commands:**
- `cd frontend && npx vitest run` -- expected: all pass
- `cd frontend && npm run typecheck && npm run build` -- expected: clean
- `E2E_BASE_URL=http://localhost:3100 E2E_COMPOSE_PROJECT=bl-e2e-a11y npm run test:e2e` (stack `-p bl-e2e-a11y`, FRONTEND_PORT=3100, empty key) -- expected: all pass
