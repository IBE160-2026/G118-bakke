---
title: Barneloggen
status: final
created: 2026-12-03
updated: 2026-12-03
name: Barneloggen
description: Calm, uncluttered baby-logging companion. White base, one muted pastel accent, no per-entry-type color-coding, no subscription paywall.
sources:
  - .docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/prd.md
  - .docs/planning-artifacts/briefs/brief-G118-bakke-2026-09-19/product_brief.md
  - .docs/planning-artifacts/briefs/brief-G118-bakke-2026-09-19/tilbakemelding-product-brief.md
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
  scrim: 'rgba(63, 59, 69, 0.35)'
typography:
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.4
  meta:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    fontSize: 11px
    fontWeight: 600
    lineHeight: 1.3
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
    disabledOpacity: 0.5
  button-secondary:
    background: transparent
    color: '{colors.accent-strong}'
    border: '1px solid {colors.accent-soft}'
    radius: '{rounded.sm}'
    minHeight: 44px
    paddingX: '{spacing.6}'
    placement: surface-base only
  button-link:
    background: transparent
    color: '{colors.accent-strong}'
    typography: '{typography.meta}'
    textDecoration: underline
    minHeight: 44px
  input:
    background: '{colors.surface-base}'
    color: '{colors.ink-primary}'
    placeholderColor: '{colors.ink-secondary}'
    border: '1px solid {colors.ink-secondary}'
    radius: '{rounded.sm}'
    minHeight: 44px
    paddingX: '{spacing.3}'
    labelTypography: '{typography.meta}'
    labelColor: '{colors.ink-secondary}'
    invalidBorder: '2px solid {colors.warning-text}'
  option:
    background: transparent
    color: '{colors.accent-strong}'
    border: '1px solid {colors.accent-soft}'
    selectedBackground: '{colors.accent-strong}'
    selectedColor: '{colors.surface-base}'
    selectedMark: ✓
    radius: '{rounded.sm}'
    minHeight: 44px
  focus-ring:
    outline: '2px solid {colors.accent-strong}'
    offset: 2px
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
  entry-row:
    background: '{colors.surface-base}'
    border: '1px solid {colors.border-hairline}'
    radius: '{rounded.md}'
    minHeight: 44px
    paddingX: '{spacing.3}'
    typography: '{typography.body}'
    statusColor: '{colors.accent-strong}'
  alert-error:
    background: '{colors.surface-base}'
    border: '2px solid {colors.warning-surface}'
    text: '{colors.warning-text}'
    icon: ⚠
    radius: '{rounded.md}'
    padding: '{spacing.3}'
  badge-success:
    iconBackground: '{colors.success}'
    iconColor: '{colors.ink-primary}'
    text: '{colors.ink-primary}'
    radius: '{rounded.full}'
  accordion-group:
    background: '{colors.surface-base}'
    border: '1px solid {colors.border-hairline}'
    radius: '{rounded.lg}'
    headerMinHeight: 44px
    headerTypography: '{typography.body}'
    headerWeight: 600
    activeHeaderColor: '{colors.ink-primary}'
    inactiveHeaderColor: '{colors.ink-secondary}'
  nav-bar:
    background: '{colors.surface-base}'
    border: '1px solid {colors.border-hairline}'
    borderEdge: inner
    activeColor: '{colors.accent-strong}'
    activeIndicator: '3px bar in {colors.accent-strong}'
    inactiveColor: '{colors.ink-secondary}'
    disabledColor: '{colors.border-hairline}'
    minHeight: 56px
  bottom-sheet:
    background: '{colors.surface-base}'
    backdrop: '{colors.scrim}'
    radius: '{rounded.lg}'
    cornersAffected: top-only
  confirm-dialog:
    background: '{colors.surface-base}'
    backdrop: '{colors.scrim}'
    radius: '{rounded.lg}'
    primaryAction: '{components.button-primary}'
    secondaryAction: '{components.button-secondary}'
---

## Brand & Style

Barneloggen is a quiet utility, not a showcase. A parent reaches for it one-handed, in the dark, half paying attention — the design has to disappear and let the task (log this, glance at that) happen without friction. No mascots, no celebratory animations, no streaks. The personality comes through in restraint: one calm accent color, generous whitespace, plain Norwegian sentences.

The visual language is white and clean by default, lifted only by a single muted pastel accent ("Pastell ro") used consistently everywhere — the same accent for sleep and meals, not a color-coded system per entry type. Barneloggen does not compete with established baby-log apps on features; it competes on staying out of the way, and on not charging for the privilege.

## Colors

The palette is small and every color carries exactly one job.

The palette was first explored in [mockups/palette-pastell-ro.html](mockups/palette-pastell-ro.html). That file is a palette swatch sheet and predates the final component rules (its sample alert and "Rediger" button are superseded); the key screens in `mockups/` apply the final tokens. This file wins on any conflict with a mockup.

- **White (`{colors.surface-base}`)** is the page background everywhere. No per-screen or per-entry-type background changes.
- **Soft Lavender Surface (`{colors.surface-raised}`)** lifts inner content blocks (`surface-block`, the empty-day message) very slightly off white — just enough to show grouping, never enough to compete with the content. Cards themselves stay white with a hairline border.
- **Ink (`{colors.ink-primary}` / `{colors.ink-secondary}`)** are the only dark text colors; besides them, text appears only in `accent-strong`, `warning-text`, or white on an `accent-strong` fill. Primary ink for anything the parent must read; secondary ink for labels, timestamps, placeholders — and for input borders, because it is the lightest tone that still outlines a field clearly.
- **Hairline (`{colors.border-hairline}`)** is for decorative edges only: cards, dividers, entry rows. Never the only boundary of an input or another control.
- **Accent — soft and strong (`{colors.accent-soft}` / `{colors.accent-strong}`)** are the same hue at two depths. `accent-soft` decorates (borders, icons) and must never carry text. `accent-strong` is the only chromatic color allowed to sit behind text (buttons, selected options) and the color of links, the active tab, and the focus ring.
- **Success (`{colors.success}`)** fills the small circle behind the checkmark in a saved confirmation. Never a text color, never used without the "Lagret" text beside it.
- **Warning — surface and text (`{colors.warning-surface}` / `{colors.warning-text}`)** are a pair. `warning-text` is the only color for error text. `warning-surface` is only ever a border or icon fill, never a background behind text — together they are just 2.14:1.
- **Scrim (`{colors.scrim}`)** dims the page behind the bottom sheet and the confirm dialog, so the white layer on top stands out without a shadow.

Verified pairings (WCAG AA: 4.5:1 for text, 3:1 for control boundaries):

| Pair | Ratio | Used for |
|---|---|---|
| ink-primary on surface-base | 10.92 | body text, values |
| ink-primary on surface-raised | 10.41 | text inside surface blocks |
| ink-secondary on surface-base | 5.68 | labels, meta, placeholders, inactive tabs, input borders |
| ink-secondary on surface-raised | 5.41 | empty-day message |
| surface-base on accent-strong | 5.36 | primary button text, selected option text |
| accent-strong on surface-base | 5.36 | secondary button text, links, active tab, "Pågår", focus ring |
| warning-text on surface-base | 5.24 | error text |
| ink-primary on success | 5.03 | checkmark glyph in the saved badge |
| accent-soft on surface-base | 3.08 | secondary button and option borders (allowed on surface-base only) |

Avoid: a different color per entry type (sleep vs. meal); a second chromatic accent "for variety"; any text on `warning-surface`, `accent-soft` or `success`.

## Typography

One font stack throughout: the system UI font (`-apple-system`, Segoe UI, Roboto, etc.) — no webfont to load, no licensing, renders natively on every device immediately. Three roles: `title` for screen headers; `body` for anything the parent reads as content (entry values, confirmations) and for accordion headers at weight 600; and the secondary pair `meta`/`label` — `meta` for timestamps and field labels, `label` (small, uppercase via CSS) only for section labels such as the Oversikt day headings. No display sizes, no decorative type.

## Layout & Spacing

Scale: `{spacing.1}` through `{spacing.7}` (4 → 32px). Tight spacing (`{spacing.1}`–`{spacing.2}`) between closely related elements inside a card (a value and its label); generous spacing (`{spacing.5}`–`{spacing.7}`) between unrelated blocks (between cards, between a card and the page edge). Single column, mobile-first. On tablet/PC the same single column centers with more surrounding whitespace rather than gaining a second column.

## Elevation & Depth

No drop shadows. Every surface (card, alert, confirm dialog) is distinguished from the page only by `{colors.surface-raised}` or a `{colors.border-hairline}` border — flat, paper-like, consistent with the "clean" direction. The one layering device is the `{colors.scrim}` behind the bottom sheet and confirm dialog. Hierarchy comes from spacing and the one accent color, not from shadow.

## Shapes

`{rounded.sm}` (9px) for buttons, inputs, and options. `{rounded.md}` (10px) for inner content blocks, entry rows, and alerts. `{rounded.lg}` (14px) for cards, accordions, the bottom sheet (top corners only), and the confirm dialog. `{rounded.full}` only for the small success badge circle. Nothing else is a pill or a perfect circle; Barneloggen is soft-cornered, not bubbly.

## Components

- **Primary button** (`button-primary`) — e.g. "Bekreft," "Start søvn." Filled `accent-strong`, white text, 44px minimum height (hard floor), `rounded.sm`. Disabled: same colors at 50% opacity.
- **Secondary button** (`button-secondary`) — e.g. "Behold" in the delete confirm, "Slett" in Entry detail, "Prøv demo." Outlined in `accent-soft`, text in `accent-strong`, 44px minimum height. Placed on `surface-base` only; its border is too faint on `surface-raised`.
- **Link button** (`button-link`) — e.g. "Avsluttet på et annet tidspunkt?", the child's name in the Oversikt header. Underlined `accent-strong` text with a 44px hit area.
- **Input** (`input`) — every text, number, date and time field. White fill, 1px `ink-secondary` border, visible `meta` label above in `ink-secondary`. Invalid: 2px `warning-text` border plus the error text under the field.
- **Option** (`option`) — one choice in a single-choice group (Søvnkvalitet, Meal Type, Amming side, Flaske subtype). Unselected: outlined like a secondary button. Selected: filled `accent-strong`, white text, with a ✓ before the label — the mark, not only the fill, shows the choice.
- **Focus ring** (`focus-ring`) — a 2px `accent-strong` outline with a 2px gap on every focusable element. The gap keeps it visible on `accent-strong` buttons.
- **Card** (`card`) — the outer container for a screen's main content block (the AI Draft confirm card, the Child profile form).
- **Surface block** (`surface-block`) — a lighter inset block inside a card (the structured field list inside the AI Draft confirm card).
- **Entry row** (`entry-row`) — one row per entry in an Oversikt day group, the whole row tappable, 44px minimum height. Time, type and detail in `body`; a status word such as "Pågår" in `accent-strong`.
- **Error alert** (`alert-error`) — white fill, 2px `warning-surface` border, ⚠ icon, `warning-text` text. Used for the sleep-overlap rejection, the AI fallback, and failed login, save, delete or load. Always visible until the parent acts — never a toast that disappears on its own.
- **Success badge** (`badge-success`) — a small `success` circle with an `ink-primary` checkmark, always followed by the text "Lagret" in `ink-primary`.
- **Accordion group** (`accordion-group`) — Barneloggen's single recurring disclosure pattern: Logg inn/Opprett konto, the Søvnkvalitet accordion, and Mat's "Beskriv måltidet"/"Velg selv" choice. Where a group has two headers, exactly one is expanded at a time; Søvnkvalitet is a single-panel use of the same component. Each header is a 44px-minimum tap target in `body` weight 600; the active header uses `ink-primary`, inactive headers `ink-secondary`.
- **Nav bar** (`nav-bar`) — persistent, four tabs (Oversikt / Søvn / Mat / Bleie). Bottom-anchored on mobile; at the top of the screen on tablet/desktop widths (see `EXPERIENCE.md.Responsive & Platform`). Its hairline border sits on the edge facing the content. Active tab in `accent-strong` weight 600 with a 3px `accent-strong` indicator bar; inactive tabs in `ink-secondary`; the disabled Bleie tab in `border-hairline`.
- **Bottom sheet** (`bottom-sheet`) — slides up from the bottom over a `scrim`; rounded only on its top corners. Used for Entry detail, with a visible "Lukk" button in its header.
- **Confirm dialog** (`confirm-dialog`) — a small centered dialog over a `scrim` for any destructive confirmation (currently: delete). Buttons name the action ("Slett" / "Behold").

## Do's and Don'ts

| Do | Don't |
|---|---|
| One accent color (two depths: soft/strong) used everywhere | A different color per entry type, or a second chromatic accent "for variety" |
| Flat, border-based cards; a scrim behind overlays | Drop shadows, gradients |
| System font, three roles (title / body / meta+label) | A custom webfont, display type, decorative headings |
| 44px minimum height on every tappable control | Smaller "compact" buttons to fit more on screen |
| Inputs outlined in `ink-secondary` | Hairline-only borders on inputs or other controls |
| Errors as a persistent `alert-error`: white fill, warning border, warning text | Text on `warning-surface`, or auto-dismissing toasts for errors |
| Selected option shown by fill **and** ✓ | Selection, state or meaning shown by color alone |
| A visible focus ring on everything focusable | `outline: none` without a replacement |
| Single column at every width | A second column or sidebar on tablet/desktop |
| Confirmation buttons that name the action ("Slett" / "Behold") | Generic "Ja"/"Nei" or "OK"/"Avbryt" on any confirm step |
| One accordion component, reused everywhere a mutually-exclusive choice appears | A different disclosure pattern (tabs, dropdowns, modals) for the same kind of choice |
