---
title: Barneloggen
status: draft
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

Responsive web, mobile-first: phone is the primary surface (one-handed use is the core job-to-be-done), tablet and PC are supported by the same single-column layout at a wider, more whitespace-generous rendering — no separate desktop layout. No UI system is named yet; the component library is an architecture-phase decision (PRD §10, Open Question 2). `DESIGN.md` tokens are defined system-agnostic for this reason and should map cleanly onto whichever library is chosen. UI language is Norwegian only for Tier 1 — no language switcher, no bilingual UI. Light mode only; dark mode ("nattmodus") is a Tier 2 item.

## Information Architecture

| Surface | Reached from | Purpose |
|---|---|---|
| Login / Create account | App open (cold) | Login (default-expanded) or Create account (email+password), accordion-style; a Demo-login button sits above both, always visible |
| Child profile | First login after account creation | Create/view the child profile (name, birth date, optional nickname/photo/comment) |
| Oversikt (7-Day Overview) | App open (authenticated) **and** its own nav-bar tab | Home surface — last 7 days of Sleep and Meal Entries, grouped per day; always reachable |
| Søvn | Nav-bar tab | Start/end a Sleep Entry; see and edit Sleep Quality |
| Mat | Nav-bar tab | Log a Meal Entry, AI-assisted by default, manual as a fallback |
| Bleie | Nav-bar tab, disabled | Tier 2 — visible now in a greyed-out state, not functional in Tier 1 |
| Entry detail | Tap a row in Oversikt (bottom sheet) | View one entry; complete an open Sleep Entry (add end time); edit Sleep Quality; delete |

No separate dashboard, history, or statistics surface in Tier 1 — those are Tier 2 upgrades layered onto Oversikt later. A persistent nav bar (Oversikt / Søvn / Mat / Bleie) replaces the earlier generic "+" idea: each functional tab *is* its entry point, no intermediate type-picker screen. Entry detail is a bottom sheet over Oversikt, not a separate full screen — it stacks exactly one level, never two.

## Voice and Tone

Microcopy only — brand posture lives in `DESIGN.md.Brand & Style`. Norwegian, calm, direct, adult. The parent is addressed as "du." No gamification language, no exclamation marks, no baby-talk register — this is a tool a tired adult uses at 3am, not a toy.

| Do | Don't |
|---|---|
| "Bekreft." | "Yay, lagret!! 🎉" |
| "Søvn overlapper med en annen registrering." | "Oops, noe gikk galt." |
| "Ingen registreringer denne uken ennå." | "Tomt her inne 😢" |
| "Kunne ikke hente KI-forslag. Fyll inn manuelt." | "AI error: request failed" |
| "Slett" / "Behold" on a delete confirmation | "Ja" / "Nei" or "OK" / "Avbryt" on any confirm step |
| Short, complete Norwegian sentences. | Exclamation marks, emoji, apologetic filler. |

## Component Patterns

Behavioral; visual specs live in `DESIGN.md.Components`.

| Component | Use | Behavioral rules |
|---|---|---|
| Login/Create-account accordion | Cold open | Two headers, "Login" default-expanded, "Create account" collapsed. Opening one collapses the other (mutually exclusive). Login: email+password. Create account: email+password only. A Demo-login button sits above the accordion, always visible, unaffected by which header is open. |
| Nav bar | Every authenticated screen | Four tabs: Oversikt, Søvn, Mat, Bleie. Oversikt is both the default landing surface *and* its own tab, so it's reachable from anywhere. Bleie renders disabled (color-only, no label change) — Tier 2. |
| Søvn state button | Søvn tab | One primary button whose label and action depend on state: **no open Sleep Entry →** "Start søvn" (taps starts immediately, at the current time). **open Sleep Entry exists →** "Avslutt søvn" (shows elapsed time so far; tap ends it at the current time). |
| Backdate action | Søvn tab, both states | A smaller secondary action near the state button ("Startet/avsluttet på et annet tidspunkt?") opens a time picker to set a past start or end time — opt-in, not the default, since parents don't always have their phone the moment something happens. |
| Søvnkvalitet accordion | Søvn tab, after "Avslutt søvn" | Auto-expands immediately once sleep ends (no tap needed to reveal it). Shows the three Sleep Quality options. Remains editable afterward from Entry detail — the one field exempted from the no-in-place-editing rule (PRD FR-6). |
| Mat accordion | Mat tab | Two headers, mirroring Login exactly: "Beskriv måltidet" (default-expanded, the free-text/voice AI-entry field, submit button reads "Fortsett" — deliberately not "Lagre," since nothing is saved yet at this step) and "Velg selv" (collapsed, three plain buttons — Amming / Flaske / Fast føde — each swapping the field area below when tapped, not nested accordions). Opening one collapses the other. |
| AI Draft confirm card | Result of tapping "Fortsett" | Shows the parent's original sentence next to the editable structured fields, for whichever Meal Type the AI inferred. Primary button reads "Bekreft" — the actual save step (PRD FR-14: an AI Draft is never saved without this explicit confirmation). Works identically whether a real AI call or Mock Mode produced the draft — the parent never sees which. |
| Day group | Oversikt | One section per day, most recent day first ("I dag" at top, oldest of the 7 at bottom). Label: "I dag" / "I går" for the two most recent days; weekday + date (e.g. "Man 1. des") for older ones — same weekday+date convention as the Tier 2 chart target in `addendum.md`. An empty day still renders with a no-entries message, never skipped. |
| Entry row | Oversikt, per entry, within a day group | Sorted most-recent-first within the day (latest entry at the top). Shape: time (or time range for sleep) + type label + short detail — e.g. "22:40–03:15 · Søvn · Rolig", "22:40– · Søvn · Pågår" (open), "10:00 · Fast føde · Banan, havregrøt". No per-type color — type is conveyed by the text label, per `DESIGN.md`'s one-accent rule. Tap → opens Entry detail as a bottom sheet. No swipe gesture — tap-to-open is the only interaction, chosen deliberately as the natively understood pattern over swipe-to-delete. |
| Entry detail (bottom sheet) | Opened from a row | Shows the entry's fields. For an open Sleep Entry, shows the "add end time" action (same as the Søvn tab) rather than general field editing. Sleep Quality is editable here via its accordion. A "Slett" button triggers the delete confirm dialog. Dismiss by tapping outside — no mandatory save step. |
| Confirm dialog | Any destructive action (currently: delete) | Buttons always name the action — "Slett" / "Behold." Never "Ja"/"Nei" or "OK"/"Avbryt." |

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| Empty week | Oversikt | All 7 day groups render with the empty-day message — no special "whole week is empty" variant needed beyond that. |
| Empty day | Oversikt, one day group | "Ingen registreringer." under that day's label — shown explicitly, never skipped, so the week's shape stays visible even on quiet days. |
| Open Sleep Entry | Oversikt, Søvn tab, Entry detail | Visibly marked as in progress (e.g. "Pågår") until an end time is added — never shown identically to a completed entry. The Søvn tab's primary button reflects this state everywhere it's checked. |
| Overlapping sleep rejected | Søvn tab (start or backdated end) | Inline `alert-error`: "Søvn overlapper med en annen registrering." Entry is not saved; nothing already logged is changed. Stays visible until the parent changes the input — never auto-dismisses. |
| AI call failure | Mat tab, "Beskriv måltidet" | Falls back to an empty, manually-fillable draft (PRD FR-16): "Kunne ikke hente KI-forslag. Fyll inn manuelt." The entry flow is never blocked — the parent can still finish via the same draft card, just empty. |
| Delete requested | Entry detail | Confirm dialog appears: "Slett" / "Behold." Nothing is removed until "Slett" is tapped. |
| Bleie tab tapped | Nav bar | No screen change, no error — the tab is inert while disabled. (Not a Tier 1 state to design further; just don't let it do anything broken.) |
| Saved | Søvn or Mat flow | Brief `badge-success` confirmation, then returns to Oversikt. |

## Interaction Primitives

- Tap to act. No swipe gestures anywhere in Tier 1 — delete goes through Entry detail → confirm dialog, deliberately chosen over swipe-to-delete as the natively understood pattern.
- The Mat tab's free-text field accepts the device keyboard's native voice-to-text directly — no custom in-app microphone button in Tier 1 (that's the distinct, deferred Tier 2 "dedicated voice input bar").
- Exactly one accordion panel open at a time, everywhere the accordion component is used (Login/Create-account, Søvnkvalitet, Beskriv måltidet/Velg selv) — opening one always collapses its sibling(s).
- Backdating (start/end time, on Søvn) is always a secondary, smaller action next to the primary one-tap default — never the default path itself.
- Any destructive action asks exactly one confirmation, with action-naming buttons, never a second full screen.
- **Avoid:** swipe-to-delete, multi-step wizards for logging an entry (logging must stay fast and one-handed — PRD SM-1), auto-dismissing toasts for any blocking validation message, generic Yes/No confirm buttons anywhere.

## Accessibility Floor

Behavioral; visual contrast is specified and verified in `DESIGN.md.Colors`.

- Every text/background and button-text/button-background pairing meets WCAG AA (4.5:1 normal text, 3:1 large text/UI components) — already checked against this palette, not assumed.
- Every interactive element has a minimum 44×44px tap target, including both buttons in the AI Draft confirm card and every tappable entry row.
- No horizontal scrolling or element overlap at a 360px viewport width.
- Interactive elements are real buttons/links with labels, not styled `div`s; native focus indication is kept, not suppressed.
- Blocking messages (overlap rejection, AI-failure fallback) are always visible text, never color-only or icon-only.

## Responsive & Platform

One column at every width — phone renders edge-to-edge with `{spacing.4}` side margins; tablet and PC render the same column centered with more surrounding whitespace, never a second column or sidebar.

The nav bar is the one piece that does reposition by width: bottom-anchored on mobile/narrow viewports (thumb's natural reach), repositioned to the top of the screen as a header-style bar on tablet/laptop/desktop widths, where a bottom bar would sit far from the pointer/hand. Same four tabs, same active/inactive/disabled treatment either way — only the anchor edge changes. No other platform-specific navigation chrome.

## Key Flows

Mirrors PRD UJ-1 / UJ-2 / UJ-3 verbatim by ID; see `prd.md` §2.3 for the full persona/edge-case detail. Restated here in terms of the surfaces and components above.

### UJ-1 — Logging a meal in seconds, AI fills in the rest

1. Parent opens the app (already authenticated), lands on **Oversikt**.
2. Taps the **Mat** tab — opens directly on "Beskriv måltidet" (expanded by default).
3. Types or dictates (device keyboard voice-to-text) a sentence describing the meal.
4. **AI Draft confirm card** appears beside the original sentence, fields filled in for whichever Meal Type the AI inferred.
5. **Climax:** parent glances at the draft, sees it's right, taps **"Bekreft"** (`button-primary`).
6. Returns to **Oversikt**; the new entry appears in today's group.

Edge case: a misread amount/food is corrected directly in the draft's fields before confirming — nothing is invented, nothing saves until confirmed. If the parent would rather not use AI this time, expanding "Velg selv" collapses the text field and offers the three manual meal-type buttons instead.

### UJ-2 — Logging a sleep that crosses midnight, in two steps

1. Child falls asleep; parent taps the **Søvn** tab, taps **"Start søvn"** — logs the start time immediately, no further input needed.
2. The entry appears in **Oversikt** marked **"Pågår"** (open state); the Søvn tab's button now reads **"Avslutt søvn"** with elapsed time shown.
3. Next morning, parent taps **Søvn** → **"Avslutt søvn"** (or backdates the end time via the secondary action if they didn't catch it right away).
4. **Climax:** duration computes automatically; the **Søvnkvalitet accordion auto-expands** right there, letting the parent set quality without a separate step.
5. Entry now reads as complete, no longer "Pågår". Quality can be changed again later from Entry detail if needed.

Edge case: if the new interval would overlap an existing Sleep Entry, the `alert-error` message appears on the Søvn tab and the entry is rejected — nothing silently overwritten. Same for a backdated start/end that would overlap.

### UJ-3 — Checking last week before a pattern conversation

1. Parent opens the app, lands directly on **Oversikt** (also reachable anytime via its nav-bar tab).
2. Scans the last 7 days, grouped per day, in one list — no navigation needed.
3. **Climax:** spots a pattern (e.g. solid-food introductions clustering on weekends) at a glance.
4. If an entry looks wrong, taps it → **Entry detail** bottom sheet → taps **"Slett"** → confirms via **"Slett"** in the dialog (not "Behold") → entry is removed, sheet closes back to Oversikt.
