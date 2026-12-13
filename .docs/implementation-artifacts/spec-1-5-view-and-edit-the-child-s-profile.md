---
title: 'Story 1.5: View and edit the child''s profile'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '2062dc95cd0509971a7dc65d99f686eae18fffb9'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-1-context.md'
  - '{project-root}/.docs/planning-artifacts/epics.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The child's name, birth date and notes cannot be corrected after `/barn/ny`, and Profil is a placeholder with only "Logg ut".

**Approach:** Add `PATCH /api/children/{child_id}` (partial update through `require_owned_child`, same rules as create) and build screen 09: the profile card (with the Demo badge), the four pre-filled fields, "Lagre endringer", a kept-edits error banner with "Prøv igjen", the demo note and the "Logg ut" text link.

## Boundaries & Constraints

**Always:**
- PATCH changes only the fields present in the body; same validation as create (name trimmed 1–100 and not null, `birth_date` `YYYY-MM-DD` 1900-01-01..UTC+14 today and not null, nickname ≤ 100 / comment ≤ 1000, blank or null stored as null, NUL/lone surrogate refused); 422 `validation_error` with `fields`; unknown keys (`id`, `user_id`) are ignored. Other account's or unknown child → 404 before the body is looked at. `require_same_origin`.
- The form is seeded once from the active child (via `useActiveChild()`), so a background refetch never overwrites edits; after a successful save it re-seeds from the response, and the card shows the saved child (not live typing).
- The client sends only the changed fields; client rules = Story 1.4's `validateChild` (device today), run on tap and then on every keystroke; server field errors map to the designed messages.
- Copy is screen 09. Decided copy for undrawn states: save failure banner title "Fikk ikke lagret – sjekk nettet" (other codes: registry text) with line "Endringene dine er tatt vare på.", primary then "Prøv igjen" (retry); success status "Endringene er lagret."; tap with nothing changed "Ingen endringer å lagre." (no request); real account bottom row "Logget inn som {email}" left of "Logg ut".
- Demo badge: Quiet Lilac fill, 1 px Control Edge, 32 px pill, 13/600 navy "Demo", right side of the card; demo note "Du er logget inn i demo-kontoen." / "Alle data her er fiktive.".

**Never:** No delete of a child, no child switching, no photo, no logging of child values, no restyling of `components/ui/*`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Partial | `{"nickname": " Mini "}` | 200, nickname "Mini", other fields unchanged | |
| Clear optional | `{"comment": ""}` or `null` | comment null | |
| Empty name | `{"name": "  "}` / `{"name": null}` | 422 `fields.name`; form "Skriv inn navnet til barnet." | input kept |
| Future / null date | tomorrow (UTC+14) / `null` | 422 `fields.birth_date`; form "Datoen kan ikke være frem i tid." (device today) | |
| Empty body | `{}` | 200, child unchanged | |
| Not mine | other account's id, any body | 404 `not_found` | |
| No session | PATCH | 401 | `/logg-inn` |
| Save fails | network / 5xx | banner + line, edits kept, "Prøv igjen" | |
| Demo | `is_demo` | badge + note; next `reset-demo` restores Emma | |

</frozen-after-approval>

## Code Map

- `backend/app/modules/children/{schemas,service,router,repository}.py` -- `ChildCreate` validators and `clean_text`/`_optional` to share with `ChildUpdate`; `create_child`; router uses `require_owned_child` from `core/auth.py` and `require_same_origin`.
- `backend/tests/api/test_children.py` -- `signed_in`, `real_user` fixtures; `test_every_child_scoped_route_hides_other_accounts` already probes every `{child_id}` route with `json={}` (PATCH joins automatically).
- `backend/app/seed/demo.py` -- `reset_demo_in(session)`; used to show demo edits are wiped.
- `frontend/src/modules/children/{api.ts,hooks.ts}` -- add `updateChild`, `useUpdateChild` (replace the child in `CHILDREN_KEY`, invalidate).
- `frontend/src/modules/children/components/NewChildForm.tsx` -- reuse `validateChild`, `serverFieldErrors`, `saveFailureTitle`, `MESSAGES`, `*_MAX`.
- `frontend/src/modules/children/components/ChildCard.tsx` -- add an optional `demo` badge.
- `frontend/src/app/(app)/profil/page.tsx` -- placeholder to replace; `useMe` / `useLogout` from `modules/identity/hooks.ts`.
- `frontend/src/lib/time.ts` -- `formatNbDate`, `parseNbDate`, `localToday`, `ageLabel`.
- `frontend/tests/unit/{children,identity}.test.tsx` -- fetch-mock pattern; identity's Logg ut tests render ProfilePage and now need a children response.

## Tasks & Acceptance

**Execution:**
- [x] `backend/app/modules/children/{schemas,service,router}.py` -- `ChildUpdate`, `update_child` (sets only `model_fields_set`), `PATCH /api/children/{child_id}`.
- [x] `backend/tests/api/test_children.py` -- every matrix row on the server, cross-site 403, unknown keys ignored, demo edit wiped by `reset_demo_in`.
- [x] `frontend/src/lib/api/schema.d.ts` -- regenerate.
- [x] `frontend/src/modules/children/{api.ts,hooks.ts,components/ChildCard.tsx,components/ProfileForm.tsx}` -- update call/hook, demo badge, screen 09 form.
- [x] `frontend/src/app/(app)/profil/page.tsx` -- render the profile screen.
- [x] `frontend/tests/unit/{profile,identity}.test.tsx` -- matrix rows on the client (new `profile.test.tsx`; identity's Logg ut tests now route fetch by URL).

**Acceptance Criteria:**
- Given a signed-in account with a child, when Profil loads, then the card shows the initial, name and age, and the four fields are pre-filled (birth date as dd.mm.åååå).
- Given an edited field, when I tap "Lagre endringer", then only the changed fields are sent, the card updates, and Oversikt's header shows the new name without a reload.
- Given Profil, when I tap "Logg ut", then I land on `/logg-inn`.

## Implementation Notes

- Implemented directly in the planning session (no separate implementation subagent), as in Story 1.4; the orchestrator asked for an autonomous run, so the checkpoint was auto-approved. Spec kept over the 1600-token guide (one cohesive DB-free API+UI story).
- Backend: the create rules are declared once as `Annotated` types in `children/schemas.py` (`ChildName`, `BirthDate`, `Nickname`, `Comment`) and shared by `ChildCreate` and the new `ChildUpdate`. `ChildUpdate.name`/`birth_date` default to `None` without being nullable: the default is never validated, an explicit `null` fails (422). OpenAPI therefore types them `name?: string`, `birth_date?: string`. `service.update_child` sets only `model_fields_set`; `PATCH /api/children/{child_id}` resolves the child through `require_owned_child` before the body is validated, so an unowned id is 404 even with a bad body. No migration.
- Frontend: `modules/children/components/ProfileForm.tsx` (`ProfileScreen`, `ProfileForm`, `draftOf`, `changedFields`, `PROFILE_MESSAGES`), reusing Story 1.4's `validateChild`, `serverFieldErrors`, `saveFailureTitle` and limits. The form keeps `base` (the child it was seeded from, re-seeded from each save response) and diffs against it, so a background refetch neither overwrites typing nor gets reverted by a save. `ProfileForm` is keyed by `child.id`. `useUpdateChild` replaces the child in `["children"]` and invalidates it, so Oversikt's header updates at once. `ChildCard` gains `demo` (the badge). `/profil` is a server page rendering the client `ProfileScreen`, like `/barn/ny`.
- Profil's Navn field has no "Vises bare i appen" note (screen 09 draws none). The status line (`role="status"`) under the primary keeps its height so the layout does not jump.
- Test note: React Query notifies through `setTimeout(0)`, so a test that refetches must `waitFor` a visible effect before acting; the refetch test was rewritten that way after a mutation check (diffing against `child` instead of `base`) first passed by accident.
- Review fix: a successful save re-seeds only fields still equal to what was sent, so keystrokes typed while the PATCH runs are kept.
- `sprint-status.yaml` was not synced (in-progress/review): the orchestrator reserved that file; the sprint key is `1-5-view-and-edit-the-child-s-profile`.
- `schema.d.ts` regenerated; `tests/api/test_db_smoke.py` fails on the private `barneloggen_test_1_5` DB as expected.

## Spec Change Log

## Review Triage Log

Reviewers: Blind Hunter (13), Edge Case Hunter (4), Verification Gap (2 gaps + 1 other). 20 findings; 4 merged as duplicates -> 16 distinct: 7 patched, 0 deferred, 9 rejected (2 of them false).

| # | Finding | Verdict / route |
|---|---------|-----------------|
| 1 | Typing while a PATCH is in flight is overwritten by `setDraft(draftOf(saved))` (BH, ECH) | medium, patch: on success only fields still equal to what was sent are re-seeded; test types during a pending save, mutant (re-seed all) fails |
| 2 | Re-typing a server-rejected field never clears its message, untested (VG) | low, patch: 422 test now edits the field and asserts the message and `aria-invalid` are gone; no-op mutant fails |
| 3 | Card/Oversikt update does not depend on `setQueryData`; the refetch hides its removal (VG, filed `defer`) | low, patch instead of defer (one test): list request hangs after the PATCH, card must show the saved name; no-op mutant fails |
| 4 | "Earliest time zone" PATCH test at 09:00 UTC cannot tell UTC+14 from UTC (BH) | low, patch: clock 10:30 UTC, 14th accepted and 15th refused; `_EARLIEST_ZONE = 0` mutant fails |
| 5 | Backend tests hard-code 101/1001 instead of the limits (BH) | low, patch: `NAME_MAX + 1` etc. |
| 6 | Non-object bodies and wrong-typed values untested (BH) | low, patch: `null`, `[]`, `"Emma"`, `{` and `{"name": 123}`, `{"nickname": 5}` are 422 and change nothing |
| 7 | 422 on nickname/comment shows the generic banner and a retry loop (BH, ECH) | low, reject: as Story 1.4 #10, `maxLength` counts UTF-16 units (>= code points), so only a pasted NUL/lone surrogate reaches it |
| 8 | Server name/date 422 always maps to "Skriv inn navnet…"/"…frem i tid." (BH, ECH) | low, reject: as Story 1.4 #11, the client rules run first; only NUL/surrogate or clock skew reach the server |
| 9 | 404 on PATCH after the child vanished leaves a dead "Prøv igjen" (BH, ECH) | low, reject: no delete exists; only a demo reset at backend restart, and the children query refetches on focus, which re-keys the form to the new child |
| 10 | Card and fields disagree after another device edits; re-typing the old value reads "Ingen endringer" (BH) | low, reject: needs concurrent editing on two devices; the fix adds a conflict notice |
| 11 | Unknown keys accepted silently (BH) | reject: frozen intent says unknown keys are ignored; the client sends the generated `ChildUpdate` type |
| 12 | Leaving the tab drops unsaved edits (BH) | low, reject: the kept-edits promise is about the failed save on this screen; a draft store adds machinery |
| 13 | No "saving" feedback; double submit untested (BH) | low, reject: the primary is disabled while pending, as on `/barn/ny` |
| 14 | OpenAPI publishes `default: null` on non-nullable fields (BH) | false: the generated `ChildUpdate` properties carry no `default` key (checked `create_app().openapi()`) |
| 15 | Shared rules live in `NewChildForm.tsx`; `ProfileForm.tsx` mainly exports `ProfileScreen` (BH) | low, reject: no rule diverges, since both screens share one source on purpose; a move is churn without a named failure |
| 16 | A pre-1900 birth date gets "frem i tid" from the server (VG other) | false: `parseNbDate` refuses years before 1900 locally ("Skriv datoen som dd.mm.åååå."), so no request is sent |

## Verification

**Commands:**
- `cd backend && TEST_DATABASE_URL=…/barneloggen_test_1_5 uv run pytest` -- all pass except `test_db_smoke` (expects the DB name `barneloggen_test`).
- `cd frontend && npm run typecheck && npm test && npm run build` -- success.

**Results (after review patches):** backend 556 passed, 1 failed (`test_db_smoke`, expected on the private DB); `npm run gen:api` against the backend on :8015; frontend typecheck clean, 182 tests passed (11 files), build succeeded.
