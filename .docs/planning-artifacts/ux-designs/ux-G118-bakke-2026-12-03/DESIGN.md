---
title: Barneloggen
status: draft
created: 2026-12-03
updated: 2026-12-03
name: Barneloggen
description: Calm, uncluttered baby-logging companion. White base, one muted pastel accent, no per-entry-type color-coding, no subscription paywall.
colors:
  surface-base: '#FFFFFF'
  surface-raised: '#FAF9FC'
  ink-primary: '#3F3B45'
  ink-secondary: '#6B6474'
  border-hairline: '#E9E5EE'
  accent-soft: '#9B8AC4'
  accent-strong: '#73619C'
  success: '#8FB9A8'
  warning-surface: '#E0918A'
  warning-text: '#B8473D'
typography:
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 20px
    fontWeight: 600
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 15px
    fontWeight: 400
  meta:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 13px
    fontWeight: 400
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 11px
    fontWeight: 600
    letterSpacing: 0.03em
rounded:
  sm: 9px
  md: 10px
  lg: 14px
  full: 9999px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 20px
  '6': 24px
  '7': 32px
components:
  button-primary:
    background: '{colors.accent-strong}'
    color: '{colors.surface-base}'
    radius: '{rounded.sm}'
    minHeight: 44px
    paddingX: '{spacing.6}'
  button-secondary:
    background: transparent
    color: '{colors.accent-strong}'
    border: '1px solid {colors.accent-soft}'
    radius: '{rounded.sm}'
    minHeight: 44px
    paddingX: '{spacing.6}'
  card:
    background: '{colors.surface-base}'
    border: '1px solid {colors.border-hairline}'
    radius: '{rounded.lg}'
    padding: '{spacing.5}'
  surface-block:
    background: '{colors.surface-raised}'
    border: '1px solid {colors.border-hairline}'
    radius: '{rounded.md}'
    padding: '{spacing.4}'
  alert-error:
    background: '{colors.warning-surface}'
    text: '{colors.warning-text}'
    radius: '{rounded.md}'
  badge-success:
    background: '{colors.success}'
    text: '{colors.ink-primary}'
    radius: '{rounded.full}'
  accordion-group:
    background: '{colors.surface-base}'
    border: '1px solid {colors.border-hairline}'
    radius: '{rounded.lg}'
    headerMinHeight: 44px
    activeHeaderColor: '{colors.ink-primary}'
    inactiveHeaderColor: '{colors.ink-secondary}'
  nav-bar:
    background: '{colors.surface-base}'
    borderTop: '1px solid {colors.border-hairline}'
    activeColor: '{colors.accent-strong}'
    inactiveColor: '{colors.ink-secondary}'
    disabledColor: '{colors.border-hairline}'
    minHeight: 56px
  bottom-sheet:
    background: '{colors.surface-base}'
    radius: '{rounded.lg}'
    cornersAffected: top-only
  confirm-dialog:
    background: '{colors.surface-base}'
    radius: '{rounded.lg}'
    primaryAction: '{components.button-primary}'
    secondaryAction: '{components.button-secondary}'
---

## Brand & Style

Barneloggen is a quiet utility, not a showcase. A parent reaches for it one-handed, in the dark, half paying attention — the design has to disappear and let the task (log this, glance at that) happen without friction. No mascots, no celebratory animations, no streaks. The personality comes through in restraint: one calm accent color, generous whitespace, plain Norwegian sentences.

The visual language is white and clean by default, lifted only by a single muted pastel accent ("Pastell ro") used consistently everywhere — the same accent for sleep and meals, not a color-coded system per entry type. Barneloggen does not compete with established baby-log apps on features; it competes on staying out of the way, and on not charging for the privilege.

## Colors

The palette is small and every color carries exactly one job.

- **White (`{colors.surface-base}`)** is the page background everywhere. No per-screen or per-entry-type background changes.
- **Soft Lavender Surface (`{colors.surface-raised}`)** lifts cards and inner content blocks very slightly off white — just enough to show grouping, never enough to compete with it.
- **Ink (`{colors.ink-primary}` / `{colors.ink-secondary}`)** are the only text colors besides the accent and warning tones. Primary ink for anything the parent must read; secondary ink only for genuinely secondary information (labels, timestamps) — and even then it is dark enough to clear WCAG AA on white.
- **Accent — soft and strong (`{colors.accent-soft}` / `{colors.accent-strong}`)** are the same hue at two depths. `accent-soft` decorates (borders, icons, light fills) and must never carry text. `accent-strong` is the only color allowed to sit behind text (buttons, links) — it is the one verified to hold 4.5:1 contrast with white text.
- **Success (`{colors.success}`)** marks a saved entry. Used as a small fill behind dark ink, never as the text color itself.
- **Warning — surface and text (`{colors.warning-surface}` / `{colors.warning-text}`)** exist as a pair for the same reason as the accent split: the light tone fills an alert's background or icon, the darker tone is the only one ever used for the warning's actual text, because the light tone alone fails contrast on white.

Avoid: a different color per entry type (sleep vs. meal) — the brief for Tier 1 deliberately drops that idea in favor of one shared scheme; introducing a second chromatic color anywhere "for variety."

## Typography

One font stack throughout: the system UI font (`-apple-system`, Segoe UI, Roboto, etc.) — no webfont to load, no licensing, renders natively on every device immediately. Three roles: `title` for screen headers, `body` for anything the parent reads as content (entry values, confirmations), `meta`/`label` for secondary information (timestamps, section labels like "MÅLTID"). No display sizes, no decorative type.

## Layout & Spacing

Scale: `{spacing.1}` through `{spacing.7}` (4 → 32px). Tight spacing (`{spacing.1}`–`{spacing.2}`) between closely related elements inside a card (a value and its label); generous spacing (`{spacing.5}`–`{spacing.7}`) between unrelated blocks (between cards, between a card and the page edge). Single column, mobile-first. On tablet/PC, the same single-column layout simply centers with more surrounding whitespace rather than introducing a second column — Barneloggen does not need a multi-column layout to stay usable at desktop width, and multi-column adds complexity this project's timeline does not have room for.

## Elevation & Depth

No drop shadows. Every surface (card, alert, confirm card) is distinguished from the page only by `{colors.surface-raised}` or a `{colors.border-hairline}` border — flat, paper-like, consistent with the "clean" direction. Hierarchy comes from spacing and the one accent color, not from shadow.

## Shapes

`{rounded.sm}` (9px) for buttons and small controls. `{rounded.md}` (10px) for inner content blocks (e.g. the AI draft's field list). `{rounded.lg}` (14px) for cards — the outermost container on any screen. `{rounded.full}` only for the small success badge. Nothing else is a pill or a perfect circle; Barneloggen is soft-cornered, not bubbly.

## Components

- **Primary button** (`button-primary`) — e.g. "Bekreft." Filled `accent-strong`, white text, `44px` minimum height (hard floor, not a suggestion), `rounded.sm`.
- **Secondary button** (`button-secondary`) — e.g. "Rediger," "Avbryt." Outlined in `accent-soft`, text in `accent-strong`, same 44px minimum height.
- **Card** (`card`) — the outer container for any screen's main content block (an entry's detail, the AI draft, a day group in the overview).
- **Surface block** (`surface-block`) — a lighter inset block inside a card (the structured field list inside an AI draft card).
- **Error alert** (`alert-error`) — `warning-surface` background, `warning-text` text, used for the sleep-overlap rejection and any other blocking validation message. Always visible until the parent acts — never a toast that disappears on its own.
- **Success badge** (`badge-success`) — a small filled circle with a checkmark glyph, `success` background, `ink-primary` glyph color (not white — the light success tone doesn't clear AA with white text at that size).
- **Accordion group** (`accordion-group`) — Barneloggen's single recurring disclosure pattern, reused everywhere two or three mutually-exclusive options need their own fields: Login/Create-account, the Søvnkvalitet panel after ending sleep, and Mat's "Beskriv måltidet"/"Velg selv" choice. Exactly one header is expanded at a time (opening one collapses the others); each header is a 44px-minimum tap target in `label` type; the active header's text uses `ink-primary`, inactive headers use `ink-secondary`.
- **Nav bar** (`nav-bar`) — persistent, four tabs (Oversikt / Søvn / Mat / Bleie). Bottom-anchored on mobile; repositioned to the top of the screen on tablet/desktop widths (see `EXPERIENCE.md.Responsive & Platform` for the behavioral rule — the visual tokens are identical, only the anchor edge changes). Active tab in `accent-strong`, inactive tabs in `ink-secondary`, a disabled tab (Bleie, until Tier 2) in `border-hairline` — greyed out by color alone, no label text change.
- **Bottom sheet** (`bottom-sheet`) — slides up from the bottom over the current screen; rounded only on its top corners (`rounded.lg`). Used for Entry detail. Dismiss by tapping outside it or a close affordance — never a mandatory save step to close.
- **Confirm dialog** (`confirm-dialog`) — a small centered dialog for any destructive confirmation (currently: delete). Buttons always name the action (e.g. "Slett" / "Behold") — never generic "Ja"/"Nei."

## Do's and Don'ts

| Do | Don't |
|---|---|
| One accent color (two depths: soft/strong) used everywhere | A different color per entry type, or a second chromatic accent "for variety" |
| Flat, border-based cards | Drop shadows, gradients |
| System font, three roles only (title/body/meta) | A custom webfont, display type, decorative headings |
| 44px minimum height on every tappable control | Smaller "compact" buttons to fit more on screen |
| Errors as a persistent inline alert | Auto-dismissing toasts for validation errors (the sleep-overlap message must stay until acknowledged) |
| Single column at every width | A second column or sidebar on tablet/desktop |
| Confirmation buttons that name the action ("Slett" / "Behold") | Generic "Ja"/"Nei" or "OK"/"Avbryt" on any confirm step |
| One accordion component, reused everywhere a mutually-exclusive choice appears | A different disclosure pattern (tabs, dropdowns, modals) for the same kind of choice |
