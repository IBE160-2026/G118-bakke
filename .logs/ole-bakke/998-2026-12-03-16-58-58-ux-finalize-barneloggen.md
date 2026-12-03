# Finalize UX for Barneloggen

## 2026-12-03 kl. 16:58 — ole-bakke

### Oppgave
Finalize the UX spines (`DESIGN.md` + `EXPERIENCE.md`) via `bmad-ux` in Update mode: check them against every decision in `.memlog.md`, fix any drift, and set both to `status: final`, so `bmad-architecture` can build on them.

### Plan
- Drift check of both spines against the memlog (Fortsett label, responsive nav bar, Oversikt grouped list, newest-first rows, Tier 2 bar chart in addendum only).
- Ask the user about gaps that were their call, rather than guessing.
- Render key-screen mockups for every surface and promote them to `mockups/`.
- Reviewer Gate: rubric walker + accessibility lens (user's choice), then fix the findings.
- Structure + prose polish, then set status final.

### Resultat
Workspace: `.docs/planning-artifacts/ux-designs/ux-G118-bakke-2026-12-03/`.

- `DESIGN.md` and `EXPERIENCE.md` are both `status: final`. Every decision is logged in `.memlog.md`.
- The five items to check were already correct. Smaller drift was fixed: "Rediger/Avbryt" example, text-style count, empty-week copy, nav-bar border, and missing Flaske/Amming row examples.
- User decisions:
  - Norwegian login labels: "Logg inn" / "Opprett konto" / "Prøv demo".
  - Søvn stays on its tab after saving.
  - The child's name in the Oversikt header opens the Child profile, which is editable after setup.
  - The manual Mat path saves directly with "Lagre".
  - A new Sleep Entry defaults to "Ikke vurdert".
  - The error message is red text on white with a light-red border and ⚠ (option A, 5.24:1).
  - The Søvn button is locked for 2 seconds after each tap.
- Reviews: `review-rubric.md` (0 critical / 6 high / 11 medium / 16 low) and `review-accessibility.md` (1 critical / 4 high / 10 medium / 7 low). All findings were fixed:
  - **New DESIGN.md tokens:** input, option, focus-ring, entry-row, button-link, scrim, lineHeight, plus a contrast table.
  - **New in EXPERIENCE.md:** a Data Labels table (nb → PRD values), required meal fields, a Modal Layers section, error/loading states, a checkable Accessibility Floor, and the rule that an entry is listed under the day it started.
- 7 key-screen mockups plus the palette sheet are in `mockups/` and linked from the spines.
- Follow-up: "Lagret" badge set to 1.5 s (user). PRD FR-2 updated to "create, view, and edit" the Child profile, logged in the PRD memlog.
- UX + PRD changes committed in `675d377`, pushed to `origin/main` (`c225f8a..276b8f0`).

### Åpne punkter
- Defaults Claude chose under the user's "fix the fixes" approval, still open to change:
  - error and loading copy
  - 10 s AI timeout
  - name + birth date required on the profile
  - field label "Hva spiste barnet?"
- Next BMad step: `bmad-architecture`, in a fresh context. It decides the stack, the OpenRouter model and the component library. Use `architecture/technology.md` as input.
