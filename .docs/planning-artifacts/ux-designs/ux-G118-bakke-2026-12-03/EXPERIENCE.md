---
title: Barneloggen
status: final
created: 2026-12-03
updated: 2026-12-03
name: Barneloggen
sources:
  - .docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/prd.md
  - .docs/planning-artifacts/briefs/brief-G118-bakke-2026-09-19/product_brief.md
  - .docs/planning-artifacts/briefs/brief-G118-bakke-2026-09-19/tilbakemelding-product-brief.md
---

# Barneloggen — Experience Spine

## Foundation

Responsive web, mobile-first: phone is the primary surface (one-handed use is the core job-to-be-done). Tablet and PC get the same single-column layout, rendered wider with more whitespace — no separate desktop layout (the nav bar's anchor edge is the one responsive exception; see Responsive & Platform). No UI system is named yet: using an existing component library is committed (PRD §8.1), but which one is an architecture-phase decision (PRD §10, Open Question 2). `DESIGN.md` tokens are defined system-agnostic for this reason and should map cleanly onto whichever library is chosen. UI language is Norwegian only for Tier 1 (`lang="nb"` on the document) — no language switcher, no bilingual UI. Light mode only; dark mode ("nattmodus") is a Tier 2 item.

Visual references live in `mockups/` and are linked at the sections they illustrate. The spines win on any conflict with a mockup.

## Information Architecture

| Surface | Reached from | Purpose |
|---|---|---|
| Logg inn / Opprett konto | App open (cold, not authenticated) | "Logg inn" (default-expanded) or "Opprett konto" (email+password), accordion-style; a "Prøv demo" button sits above both, always visible. [Mockup](mockups/key-login.html) |
| Child profile | After "Opprett konto", or after "Logg inn" on an account with no child (create); tapping the child's name in the Oversikt header (view/edit) | Create, view, and edit the child profile (name, birth date, optional nickname/photo/comment); same field list in both modes, saved with "Lagre". [Mockup](mockups/key-barneprofil.html) |
| Oversikt (7-Day Overview) | App open (authenticated) **and** its own nav-bar tab | Home surface — child's name in the header, then the last 7 days of Sleep and Meal Entries, grouped per day; always reachable. [Mockup](mockups/key-oversikt.html) |
| Søvn | Nav-bar tab | Start/end a Sleep Entry; see and edit Sleep Quality. [Mockup](mockups/key-sovn.html) |
| Mat | Nav-bar tab | Log a Meal Entry, AI-assisted by default, manual as a fallback. [Mockup](mockups/key-mat-accordion.html) |
| Bleie | Nav-bar tab, disabled | Tier 2 — visible now in a disabled state, not functional in Tier 1 |
| Entry detail | Tap a row in Oversikt (bottom sheet) | View one entry; complete an open Sleep Entry (add end time); edit Sleep Quality; delete. [Mockup](mockups/key-registrering.html) |

Routing on entry: "Opprett konto" → Child profile (create) → Oversikt. "Prøv demo" → Oversikt directly (the Demo Account has a seeded child and entries). "Logg inn" → Oversikt, or Child profile first if the account has no child yet. The nav bar is not shown until a child exists.

No separate dashboard, history, or statistics surface in Tier 1 — those are Tier 2 upgrades layered onto Oversikt later. Each functional nav tab *is* its entry point; there is no intermediate type-picker screen. Entry detail is a bottom sheet over Oversikt, not a separate full screen; the delete confirm dialog is the only thing ever stacked on top of it.

## Data Labels

The UI is Norwegian; the PRD's data values are English. Builders map them one-to-one:

| UI label (nb) | PRD value |
|---|---|
| Amming | `Breastfeeding` |
| Flaske | `Bottle` |
| Fast føde | `Solids` |
| Morsmelk | `expressed breast milk` |
| Morsmelkerstatning | `formula` |
| Venstre / Høyre / Begge | side `left` / `right` / `both` |
| Rolig | `calm` |
| Urolig | `restless` |
| Ikke vurdert | `not rated` |

## Voice and Tone

Microcopy only — brand posture lives in `DESIGN.md.Brand & Style`. Norwegian, calm, direct, adult. The parent is addressed as "du." No gamification language, no exclamation marks, no baby-talk register — this is a tool a tired adult uses at 3am, not a toy.

| Do | Don't |
|---|---|
| "Bekreft." | "Yay, lagret!! 🎉" |
| "Søvn overlapper med en annen registrering." | "Oops, noe gikk galt." |
| "Ingen registreringer." | "Tomt her inne 😢" |
| "Kunne ikke hente KI-forslag. Fyll inn manuelt." | "AI error: request failed" |
| "Kunne ikke lagre. Prøv igjen." | "500 Internal Server Error" |
| "Slett" / "Behold" on a delete confirmation | "Ja" / "Nei" or "OK" / "Avbryt" on any confirm step |
| Short, complete Norwegian sentences. | Exclamation marks, emoji, apologetic filler. |

## Component Patterns

Behavioral; visual specs live in `DESIGN.md.Components`.

| Component | Use | Behavioral rules |
|---|---|---|
| Logg inn / Opprett konto accordion | Cold open | Two headers, "Logg inn" default-expanded, "Opprett konto" collapsed. Opening one collapses the other (mutually exclusive). Logg inn: email+password. Opprett konto: email+password only. A "Prøv demo" button sits above the accordion, always visible, unaffected by which header is open. |
| Input | Login, Child profile, Mat free text, AI Draft and manual meal fields, backdate | Always a visible `<label>` above the field — a placeholder is only an example, never the label. Native input types: `email` (with `autocomplete="email"`), `password` (`current-password` on Logg inn, `new-password` on Opprett konto; paste allowed), `number` with `inputmode="numeric"` for ml, native `date` / `time` / `datetime-local` for dates and times. A field error shows as text under the field and sets `aria-invalid` + `aria-describedby` on it. |
| Option group | Søvnkvalitet (Rolig / Urolig / Ikke vurdert), Velg selv (Amming / Flaske / Fast føde), Amming side, Flaske subtype | A single-choice group (`role="radiogroup"` or native radios styled as buttons). The selected option is shown by fill **and** a ✓ mark, never by color alone. Options sit side by side when they fit and stack vertically when they don't (e.g. at 320px or 200% text). |
| Nav bar | Every authenticated screen | Four tabs: Oversikt, Søvn, Mat, Bleie, inside a `<nav>` landmark. The current tab has `aria-current="page"` and a visible indicator bar, not just a color change. Oversikt is both the default landing surface *and* its own tab, so it's reachable from anywhere. Bleie is disabled — see the Bleie state below. |
| Søvn state button | Søvn tab | One primary button whose label and action depend on state: **no open Sleep Entry →** "Start søvn" (starts immediately, at the current time). **Open Sleep Entry exists →** "Avslutt søvn" (shows elapsed time so far; tap ends it at the current time). After any tap the button is disabled for 2 seconds before its new label becomes active, so a double-tap can't end one sleep and immediately start the next. The elapsed-time text updates visually only and is not a live region. |
| Backdate action | Søvn tab, both states | A link-style text button with a 44px hit area under the state button ("Startet på et annet tidspunkt?" / "Avsluttet på et annet tidspunkt?"). Opens a native `datetime-local` field (date + time, so the end of a cross-midnight sleep can be set) and a primary button to save it. Opt-in, never the default path. |
| Søvnkvalitet accordion | Søvn tab after "Avslutt søvn"; Entry detail for sleep | Auto-expands immediately once sleep ends (no tap needed to reveal it). Contains the Sleep Quality option group — Rolig / Urolig / Ikke vurdert. A new Sleep Entry is stored as "Ikke vurdert" until the parent picks another, so the field is never empty. Tapping an option saves it at once. Remains editable afterward from Entry detail — the one field exempted from the no-in-place-editing rule (PRD FR-6). |
| Mat accordion | Mat tab | Two headers, mirroring Logg inn / Opprett konto exactly: "Beskriv måltidet" (default-expanded; a labelled free-text field, "Hva spiste barnet?", whose placeholder gives an example sentence; submit button reads "Fortsett" — deliberately not "Lagre," since nothing is saved yet) and "Velg selv" (collapsed; the Amming / Flaske / Fast føde option group, each swapping in that Meal Type's manual fields below — not nested accordions). Opening one collapses the other. |
| Meal fields | Manual "Velg selv" path and the AI Draft card (same fields) | **Amming:** start time (required, defaults to now), duration in minutes (required), side Venstre / Høyre / Begge (optional). **Flaske:** time (required, defaults to now), amount in ml (required), Morsmelk / Morsmelkerstatning (required). **Fast føde:** time (required, defaults to now), one or more foods (at least one required; a new food name is added to the Food Catalog automatically, PRD FR-11), amount + unit per food (optional). The save button ("Lagre" on the manual path, "Bekreft" on the AI Draft) stays disabled until every required field has a value, and a short line under it names what is missing. Manual "Lagre" saves directly — no extra confirm, since nothing was inferred. |
| AI Draft confirm card | Result of tapping "Fortsett" | Shows the parent's original sentence above the editable Meal fields, for whichever Meal Type the AI inferred. Anything the sentence didn't state stays blank (PRD FR-15) — a blank optional field shows "Ikke oppgitt". Primary button reads "Bekreft" — the actual save step (PRD FR-14: an AI Draft is never saved without this explicit confirmation). Works identically whether a real AI call or Mock Mode produced the draft — the parent never sees which. [Mockup](mockups/key-ki-utkast.html) |
| Screen header | Every screen | The screen title is the page's single `<h1>` (Oversikt, Søvn, Mat, Barnets profil). On Oversikt, the child's name sits at the right of the header as a link-style button (44px hit area) that opens the Child profile. |
| Day group | Oversikt | One section per day, most recent day first ("I dag" at top, oldest of the 7 at bottom). The day label is an `<h2>`: "I dag" / "I går" for the two most recent days; weekday + date (e.g. "Man 1. des") for older ones — same weekday+date convention as the Tier 2 chart target in this folder's `addendum.md`. An entry belongs to the local calendar day it started: a sleep from 22:40 to 03:15 is listed under the day of 22:40 (PRD FR-17). An empty day still renders with a no-entries message, never skipped. |
| Entry row | Oversikt, per entry, within a day group | Sorted most-recent-first within the day (latest entry at the top). Shape: time (or time range for sleep) + type label + short detail — e.g. "22:40–03:15 · Søvn · Rolig", "22:40– · Søvn · Pågår" (open), "10:00 · Fast føde · Banan, havregrøt", "10:00 · Flaske · 120 ml, morsmelk", "10:00 · Amming · 15 min, venstre". The whole row is one button, with an accessible name written out in words (e.g. "Søvn fra 22:40 til 03:15, rolig"), so the dashes and dots aren't read aloud. No per-type color — type is conveyed by the text label. Tap → opens Entry detail. No swipe gesture. |
| Entry detail (bottom sheet) | Opened from a row | Shows the entry's fields. For an open Sleep Entry, shows "Avslutt søvn" and the backdate action (same as the Søvn tab) instead of an end time and duration. For a Sleep Entry, Sleep Quality is editable here via its accordion. A "Slett" button opens the confirm dialog. Closes with a visible "Lukk" button, a tap on the dimmed background, or Escape — there is no save step to close. |
| Confirm dialog | Any destructive action (currently: delete) | A one-sentence question ("Slette denne registreringen?") and two buttons that name the action — "Slett" / "Behold." Never "Ja"/"Nei" or "OK"/"Avbryt." |

## Modal Layers

Applies to the Entry detail sheet and the confirm dialog.

- The sheet is a modal dialog (`role="dialog"`, `aria-modal="true"`, labelled by its title). The confirm dialog is an `alertdialog`. A native `<dialog>` opened with `showModal()` provides most of this.
- While open, focus is trapped inside it and the page behind is inert.
- Opening the sheet moves focus to its title. Opening the confirm dialog moves focus to "Behold", the safe choice.
- Escape closes the top layer: on the dialog it acts as "Behold"; on the sheet it acts as "Lukk".
- Closing returns focus to what opened it: the entry row for the sheet, the "Slett" button for the dialog. After a delete, focus goes to the day group's heading.

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| Empty week | Oversikt | All 7 day groups render with the empty-day message — no special "whole week is empty" variant. |
| Empty day | Oversikt, one day group | "Ingen registreringer." under that day's label — shown explicitly, never skipped, so the week's shape stays visible even on quiet days. |
| Loading | Oversikt, Child profile | The screen title and nav bar show at once; the list area shows "Henter …" until data arrives. No skeleton animation. |
| Load failed | Oversikt, Child profile | `alert-error` in the content area with a "Prøv igjen" button: "Kunne ikke hente registreringene. Prøv igjen." on Oversikt, "Kunne ikke hente profilen. Prøv igjen." on Child profile. |
| Open Sleep Entry | Oversikt, Søvn tab, Entry detail | Marked as in progress ("Pågår") until an end time is added — never shown identically to a completed entry. The Søvn tab's primary button reflects this state. |
| Overlapping sleep rejected | Søvn tab (start or backdated start/end) | `alert-error`: "Søvn overlapper med en annen registrering." The entry is not saved; nothing already logged is changed. Announced at once (`role="alert"`); the backdate field, if used, gets `aria-invalid`. Stays visible until the parent changes the input — never auto-dismisses. |
| AI working | Mat tab, after "Fortsett" | "Fortsett" is disabled and reads "Henter forslag …"; a polite status message says the same. After 10 seconds without an answer the call counts as failed (next row). |
| AI call failure | Mat tab | Opens the same AI Draft card with empty fields (PRD FR-16) and the `alert-error` "Kunne ikke hente KI-forslag. Fyll inn manuelt." (`role="alert"`). The parent picks the Meal Type and fills in the fields; the flow is never blocked. |
| Missing required field | Mat (manual and AI Draft), Child profile | The save button stays disabled; a line under it names what is missing (e.g. "Fyll inn mengde i ml."). Child profile requires name and birth date. |
| Login failed | Logg inn | `alert-error` above the fields: "Feil e-post eller passord." Fields keep their values. |
| Account exists | Opprett konto | `alert-error`: "Det finnes allerede en konto med denne e-posten." with a link that opens the Logg inn panel. |
| Save or delete failed | Any save or delete | `alert-error` near the button: "Kunne ikke lagre. Prøv igjen." (or "Kunne ikke slette. Prøv igjen."). What the parent entered is kept; nothing is half-saved. |
| Delete requested | Entry detail | Confirm dialog appears: "Slett" / "Behold." Nothing is removed until "Slett" is tapped. |
| Bleie tab | Nav bar | Shown disabled (`aria-disabled="true"`) with a visually hidden "kommer senere" in its accessible name. Tapping it does nothing — no screen change, no error. |
| Saved — Mat | Mat flow ("Bekreft" on the AI Draft, or "Lagre" on the manual path) | Returns to Oversikt, where `badge-success` with the visible text "Lagret" shows for 1.5 seconds in a polite status region. The new entry appears in its day group. |
| Saved — Søvn | Søvn tab ("Start søvn" / "Avslutt søvn") | `badge-success` with the visible text "Lagret" (plus the time, e.g. "Lagret · 13:15–14:40") for 1.5 seconds in a polite status region; stays on the Søvn tab. After "Start søvn" the button reads "Avslutt søvn" (after the 2-second lock); after "Avslutt søvn" the Søvnkvalitet accordion is open. The parent leaves via the nav bar. |

## Interaction Primitives

- Tap to act. No swipe gestures anywhere in Tier 1 — delete goes through Entry detail → confirm dialog.
- The Mat tab's free-text field accepts the device keyboard's native voice-to-text directly — no custom in-app microphone button in Tier 1 (that's the deferred Tier 2 "dedicated voice input bar").
- Exactly one accordion panel open at a time, everywhere the accordion component is used (Logg inn/Opprett konto, Beskriv måltidet/Velg selv) — opening one always collapses its sibling. Søvnkvalitet is a single panel.
- Backdating (start/end time, on Søvn) is always a secondary action next to the primary one-tap default — never the default path itself.
- Any button that saves or calls the AI is disabled while its request runs, so a second tap can't send it twice. The Søvn state button additionally stays disabled for 2 seconds after each tap.
- Any destructive action asks exactly one confirmation, with action-naming buttons, never a second full screen.
- **Avoid:** multi-step wizards for logging an entry (logging must stay fast and one-handed — PRD SM-1), auto-dismissing toasts for any error, custom time-picker wheels instead of native date/time inputs.

## Accessibility Floor

Target: WCAG 2.1 AA. Visual contrast ratios are listed and verified in `DESIGN.md.Colors`. Each item below is checkable:

- `lang="nb"` on the document; any non-Norwegian text (e.g. an English error from an external service) is marked `lang="en"`.
- One `<h1>` per screen (the screen title); each Oversikt day label is an `<h2>`. The page `<title>` names the screen ("Søvn – Barneloggen").
- The nav bar is a `<nav>` landmark; the current tab has `aria-current="page"`.
- Every input has a visible `<label>`; errors are tied to their field with `aria-invalid` and `aria-describedby`.
- Interactive elements are real `<button>`/`<a>`/form elements, not styled `div`s. Accordion headers are buttons with `aria-expanded`; their ▲/▼ glyph is `aria-hidden`.
- Option groups are single-choice groups; the selected option is conveyed by state, not by color alone.
- The sheet and dialog follow `Modal Layers` above.
- Errors use `role="alert"`; success and progress messages use a polite status region (`role="status"`). Live counters (sleep elapsed time) are not announced.
- Every interactive element has a minimum 44×44px tap target, including entry rows, the name button in the Oversikt header, and the backdate link.
- A visible focus ring on every focusable element (`DESIGN.md` component `focus-ring`), never removed. A focused element is never hidden behind the sticky nav bar (scroll padding equal to the nav height).
- No horizontal scrolling and no lost content at 320px width, nor at 200% text size.
- `prefers-reduced-motion`: the bottom sheet and accordions appear without sliding.
- Before Tier 1 counts as done: one full pass of UJ-1–UJ-3 with VoiceOver or TalkBack, and one with keyboard only.

## Responsive & Platform

One column at every width — phone renders edge-to-edge with `{spacing.4}` side margins; tablet and PC render the same column centered with more surrounding whitespace, never a second column or sidebar.

The nav bar is the one piece that repositions by width: bottom-anchored on mobile/narrow viewports (thumb's natural reach), moved to the top of the screen as a header-style bar on tablet/laptop/desktop widths, where a bottom bar would sit far from the pointer/hand. Same four tabs, same active/inactive/disabled treatment either way — only the anchor edge changes.

## Key Flows

Mirrors PRD UJ-1 / UJ-2 / UJ-3 by ID; see `prd.md` §2.3 for the full persona and edge-case detail. Restated here in terms of the surfaces and components above.

### UJ-1 — Logging a meal in seconds, AI fills in the rest (parent, one hand free, right after the meal)

1. Parent opens the app (already authenticated), lands on **Oversikt**.
2. Taps the **Mat** tab — opens directly on "Beskriv måltidet" (expanded by default).
3. Types or dictates (device keyboard voice-to-text) a sentence describing the meal, taps **"Fortsett"** — it reads "Henter forslag …" while the AI works.
4. **AI Draft confirm card** appears under the original sentence, fields filled in for whichever Meal Type the AI inferred. [Mockup](mockups/key-ki-utkast.html)
5. **Climax:** parent glances at the draft, sees it's right, taps **"Bekreft"** (`button-primary`).
6. Returns to **Oversikt**, where "Lagret" shows briefly; the new entry appears in today's group.

Edge cases: a misread amount or food is corrected in the draft's fields before confirming — nothing is invented, nothing saves until confirmed. If the AI call fails or takes longer than 10 seconds, the same card opens empty with "Kunne ikke hente KI-forslag. Fyll inn manuelt." and the parent fills it in. If the parent would rather not use AI, expanding "Velg selv" offers the manual Amming / Flaske / Fast føde fields instead, saved with "Lagre".

### UJ-2 — Logging a sleep that crosses midnight, in two steps (parent, in the dark, child just fell asleep)

1. Child falls asleep; parent taps the **Søvn** tab, taps **"Start søvn"** — logs the start time immediately, no further input needed. "Lagret" shows; the parent stays on the Søvn tab. [Mockup](mockups/key-sovn.html)
2. The entry appears in **Oversikt** marked **"Pågår"** under the day it started; after a 2-second lock, the Søvn tab's button reads **"Avslutt søvn"** with elapsed time shown.
3. Next morning, parent taps **Søvn** → **"Avslutt søvn"** (or sets the end date and time via "Avsluttet på et annet tidspunkt?" if they didn't catch it right away).
4. **Climax:** duration computes automatically; the parent stays on the Søvn tab, where the **Søvnkvalitet accordion auto-expands** with "Ikke vurdert" selected, and one tap sets Rolig or Urolig.
5. Entry now reads as complete, no longer "Pågår", and stays listed under the evening it started. Quality can be changed again later from Entry detail.

Edge case: if the new interval would overlap an existing Sleep Entry, the `alert-error` message appears on the Søvn tab and is announced, and the entry is rejected — nothing silently overwritten. Same for a backdated start or end that would overlap.

### UJ-3 — Checking last week before a pattern conversation (parent, at the table, a few quiet minutes)

1. Parent opens the app, lands directly on **Oversikt** (also reachable anytime via its nav-bar tab).
2. Scans the last 7 days, grouped per day, in one list — no navigation needed.
3. **Climax:** spots a pattern (e.g. solid-food introductions clustering on weekends) at a glance.
4. If an entry looks wrong, taps it → **Entry detail** bottom sheet → taps **"Slett"** → confirms via **"Slett"** in the dialog (not "Behold") → entry is removed, the sheet closes back to Oversikt. [Mockup](mockups/key-registrering.html)

Edge case: if the delete fails, "Kunne ikke slette. Prøv igjen." shows in the sheet and the entry stays.
