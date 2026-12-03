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
| Login / Demo login | App open (cold) | Sign in to the Real Account, or one-tap into the seeded Demo Account |
| Child profile | First login (setup) | Create/view the child profile (name, birth date, optional nickname/photo/comment) |
| 7-Day Overview | App open (authenticated) | Home surface — last 7 days of Sleep and Meal Entries, grouped per day |
| New entry | "+" from 7-Day Overview | Pick a type (Sleep or Meal); Meal flow includes the AI-assisted draft |
| Entry detail | Tap a row in 7-Day Overview | View one entry; complete an open Sleep Entry (add end time); delete |

No separate dashboard, history, or statistics surface in Tier 1 — those are Tier 2 upgrades layered onto this same overview later. Five surfaces total; no tab bar, no drawer, no hamburger menu needed at this size. Modal/sheet stacks one level deep, never two.

## Voice and Tone

Microcopy only — brand posture lives in `DESIGN.md.Brand & Style`. Norwegian, calm, direct, adult. The parent is addressed as "du." No gamification language, no exclamation marks, no baby-talk register — this is a tool a tired adult uses at 3am, not a toy.

| Do | Don't |
|---|---|
| "Bekreft." | "Yay, lagret!! 🎉" |
| "Søvn overlapper med en annen registrering." | "Oops, noe gikk galt." |
| "Ingen registreringer denne uken ennå." | "Tomt her inne 😢" |
| "Kunne ikke hente KI-forslag. Fyll inn manuelt." | "AI error: request failed" |
| Short, complete Norwegian sentences. | Exclamation marks, emoji, apologetic filler. |

## Component Patterns

Behavioral; visual specs live in `DESIGN.md.Components`.

| Component | Use | Behavioral rules |
|---|---|---|
| Primary button | Confirm/save actions | Disabled until the action is valid (e.g. an AI Draft can't be confirmed with a field the parent hasn't resolved). Never double-submits. |
| Secondary button | Edit / cancel | Always available alongside the primary action; never the only way forward. |
| Entry row | 7-Day Overview, per entry | Tap → opens Entry detail. No swipe gesture — tap-to-open is the only interaction, chosen deliberately as the natively understood pattern. |
| AI Draft confirm card | New entry → Meal | Shows the parent's original sentence next to the editable structured fields. Primary button reads "Bekreft"; nothing is saved until it's tapped. Works identically whether a real AI call or Mock Mode produced the draft — the parent never sees which. |
| Entry detail | Opened from a row | Shows the entry's fields and a delete action. For an open Sleep Entry (no end time yet), shows an "add end time" action instead of general field editing — editing an already-completed entry's saved values is a Tier 2 item, not available here. |

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| Empty week | 7-Day Overview | "Ingen registreringer denne uken ennå." with the "+" entry point prominent. |
| Open Sleep Entry | 7-Day Overview, Entry detail | Visibly marked as in progress (e.g. "Pågår") until an end time is added — never shown identically to a completed entry. |
| Overlapping sleep rejected | New entry → Sleep | Inline `alert-error`: "Søvn overlapper med en annen registrering." Entry is not saved; nothing already logged is changed. Stays visible until the parent changes the input — never auto-dismisses. |
| AI call failure | New entry → Meal | Falls back to an empty, manually-fillable draft (PRD FR-16): "Kunne ikke hente KI-forslag. Fyll inn manuelt." The entry flow is never blocked. |
| Saved | Any entry flow | Brief `badge-success` confirmation, then returns to the 7-Day Overview. |

## Interaction Primitives

- Tap to act. No swipe gestures anywhere in Tier 1 (delete goes through Entry detail, confirmed as the natively understood pattern over swipe-to-delete).
- The AI Draft's free-text field accepts the device keyboard's native voice-to-text directly — no custom in-app microphone button in Tier 1 (that's the distinct, deferred Tier 2 "dedicated voice input bar").
- Deleting an entry asks one lightweight confirmation, not a second screen.
- **Avoid:** swipe-to-delete, multi-step wizards for logging an entry (logging must stay fast and one-handed — PRD SM-1), auto-dismissing toasts for any blocking validation message.

## Accessibility Floor

Behavioral; visual contrast is specified and verified in `DESIGN.md.Colors`.

- Every text/background and button-text/button-background pairing meets WCAG AA (4.5:1 normal text, 3:1 large text/UI components) — already checked against this palette, not assumed.
- Every interactive element has a minimum 44×44px tap target, including both buttons in the AI Draft confirm card and every tappable entry row.
- No horizontal scrolling or element overlap at a 360px viewport width.
- Interactive elements are real buttons/links with labels, not styled `div`s; native focus indication is kept, not suppressed.
- Blocking messages (overlap rejection, AI-failure fallback) are always visible text, never color-only or icon-only.

## Responsive & Platform

Single breakpoint behavior: one column at every width. Phone renders edge-to-edge with `{spacing.4}` side margins; tablet and PC render the same column centered with more surrounding whitespace, not a second column or sidebar. No platform-specific navigation chrome — this is a plain responsive web app, not a native-feeling per-OS experience.

## Key Flows

Mirrors PRD UJ-1 / UJ-2 / UJ-3 verbatim by ID; see `prd.md` §2.3 for the full persona/edge-case detail. Restated here in terms of the surfaces and components above.

### UJ-1 — Logging a meal in seconds, AI fills in the rest

1. Parent opens the app (already authenticated), lands on **7-Day Overview**.
2. Taps **"+"** → **New entry** → selects "Måltid".
3. Types or dictates (device keyboard voice-to-text) a sentence describing the meal.
4. **AI Draft confirm card** appears beside the original sentence, fields filled in.
5. **Climax:** parent glances at the draft, sees it's right, taps **"Bekreft"** (`button-primary`).
6. Returns to **7-Day Overview**; the new entry appears in today's group.

Edge case: a misread amount/food is corrected directly in the draft's fields before confirming — nothing is invented, nothing saves until confirmed.

### UJ-2 — Logging a sleep that crosses midnight, in two steps

1. Child falls asleep; parent opens **New entry** → "Søvn", logs only the start time.
2. Entry appears in **7-Day Overview** marked **"Pågår"** (open state).
3. Next morning, parent taps that row → **Entry detail** → adds the end time.
4. **Climax:** duration computes automatically; the entry now reads as complete, no longer "Pågår".
5. Sets Sleep Quality (calm / restless / not rated) if desired.

Edge case: if the new interval would overlap an existing Sleep Entry, the `alert-error` message appears and the entry is rejected — nothing silently overwritten.

### UJ-3 — Checking last week before a pattern conversation

1. Parent opens the app, lands directly on **7-Day Overview**.
2. Scans the last 7 days, grouped per day, in one list — no navigation needed.
3. **Climax:** spots a pattern (e.g. solid-food introductions clustering on weekends) at a glance.
4. If an entry looks wrong, taps it → **Entry detail** → deletes it, right from this review.
