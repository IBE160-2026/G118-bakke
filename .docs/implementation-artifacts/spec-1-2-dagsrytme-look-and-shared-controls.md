---
title: 'Story 1.2: Dagsrytme look and shared controls'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'fa043fc51639f4273e49c887e50f84d66aaef773'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/DESIGN.md'
  - '{project-root}/.docs/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The frontend has no styling, fonts, icons or shared controls, so Stories 1.3 onward would each invent their own look and drift from the Dagsrytme design (DESIGN.md) and its accessibility rules.

**Approach:** Add Tailwind 4 and shadcn, declare every DESIGN.md frontmatter token once in `globals.css` `@theme` (guarded by a drift test), port the generator's line pictograms, build the shared controls of UX-DR1–UX-DR10 plus the Avatar, and add the `(app)` / `(auth)` route-group layouts with the tab bar and the wide-column rule. No product screens.

## Boundaries & Constraints

**Always:**
- Pins: tailwindcss and @tailwindcss/postcss 4.3.5, shadcn CLI 4.24.1 (radix base), lucide-react 1.91.0 (only inside shadcn internals), @fontsource-variable/lexend 5.3.1.
- Token naming: `colors.X` → `--color-X`; `typography.X` → `--text-X` (+ `--font-weight`, `--letter-spacing`, `--line-height` sub-keys); fontFamily → `--font-sans` ending in `Lexend, sans-serif` (prefixed by the fontsource family `"Lexend Variable"`); `tnum` → `tabular-nums` on `body`; `rounded.X` → `--radius-X`; `spacing.X` → `--spacing-X`; `components.C.p` → `--C-p` (camelCase → kebab), references `{colors.navy}` → `var(--color-navy)`, `{typography.T}` → `var(--text-T)`, `{rounded.R}` → `var(--radius-R)`. Each declared exactly once.
- Tailwind defaults for colours, text sizes, radii and shadows are cleared (`--color-*`, `--text-*`, `--radius-*`, `--shadow-*`, `--inset-shadow-*`, `--drop-shadow-*`: `initial`), so only design tokens exist and no shadow utility generates. No `.dark` block. shadcn variables (`--background`, `--primary`, `--ring`, `--radius` …) map onto the tokens.
- Every interactive element ≥ 44×44 px; keyboard focus = 2 px navy outline, offset 2 px, never a box-shadow or Tailwind `ring`. Fields use their designed focus state (2 px navy outline on the field edge).
- Role colours only through the role map (sleep, breastfeeding, bottle, solids, API enum names); never on navigation, avatar, badges or decoration. All copy sentence-case bokmål.
- Wide column: one column, 16 px gutter, 24 px inset; centred at ≤ 640 px; form content in a centred block ≤ 480 px; a full-width slot spans the 640 px column; tab bar spans the viewport with items centred within 640 px.

**Never:**
- No product screens (logg-inn, oversikt, profil … are Stories 1.3+), no API calls, no backend changes.
- No lucide icons in our own components, no shadows, no uppercase or eyebrow text, no dark mode.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Token drift | a token in DESIGN.md differs from, is missing in, or is declared twice in `globals.css` | drift test fails naming the token | N/A |
| Disabled primary | `disabled` + `helper` | 45% opacity, helper line below, linked via `aria-describedby` | N/A |
| Field error | `error` text | 2 px Warning Red edge, Error Wine 12/500 help, `aria-invalid` | N/A |
| Field missing | `missing={{role, note}}` | 2 px dashed role-ink edge, role-ink note, value not filled | N/A |
| Chip keyboard | arrow keys in a chip group | selection moves (native radios), focus ring visible | N/A |
| Tab bar route | path `/sovn/ny` | Søvn active (`aria-current="page"`) | N/A |
| No tab bar | path `/barn/ny` or any `(auth)` page | no tab bar, no bottom padding | N/A |
| Avatar name | `"  emma"` / `""` | `E` / `?` | N/A |

</frozen-after-approval>

## Code Map

- `frontend/package.json` -- add deps; keep existing pins and the openapi-typescript override.
- `frontend/src/app/layout.tsx` -- import `globals.css` and `@fontsource-variable/lexend`; keep `lang="nb"` and `Providers`.
- `frontend/src/app/page.tsx` -- placeholder (Story 1.3 turns `/` into a redirect); restyle with tokens only.
- `frontend/vitest.config.ts` -- extend include to `*.test.tsx`; component tests use `// @vitest-environment jsdom`.
- `frontend/Dockerfile`, `.dockerignore` -- build context is `frontend/`; root `DESIGN.md` is not in it, so the drift test runs on the host only (AD-22). No change needed.
- Generator `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/dagsrytme/_generator.py` -- `ICONS` paths (breast = `drop`, tab icons `list`, `moon`, `spoon`, `user`), `icon()` keeps the stroke at `sw` px for any size (stroke in viewBox units = `sw * 24 / size`); `chips()` weights widths by label length; `banner()` with no lines is the compact banner; `header()` back circle at x 12, title at 68 (24 without back), subline 14/400; profile avatar 64/18 with a 28/600 initial, header avatar 44/14 with 18/600.
- Next 16.5: PostCSS config is supported by Turbopack (`node_modules/next/dist/docs/app/api-reference/turbopack.md`).

## Tasks & Acceptance

**Execution:**
- [x] `frontend/package.json`, `package-lock.json`, `postcss.config.mjs` -- add Tailwind, PostCSS plugin, fontsource Lexend, shadcn runtime deps (class-variance-authority, clsx, tailwind-merge, radix as the CLI picks, lucide-react 1.91.0); dev: jsdom, @testing-library/react, yaml.
- [x] `frontend/components.json`, `src/lib/utils.ts` -- via `shadcn init` (radix base, CSS variables); `cn()`.
- [x] `frontend/src/app/globals.css` -- `@import "tailwindcss"`; `@theme` with all tokens and cleared defaults; shadcn variable map; base layer: lilac ground, ink text, `tabular-nums`, global `:focus-visible` rule.
- [x] `frontend/src/components/pictograms.tsx` -- `Pictogram({name, size, strokeWidth})`, `currentColor`, `aria-hidden`, never filled; names moon, sun, breast, bottle, spoon, pen, mic, plus, check, x, trash, clock, retry, alert, info, back, chevron, overview, profile; `ROLE_PICTOGRAM`.
- [x] `frontend/src/components/ui/roles.ts` -- `Role` type and literal Tailwind class map (fill, ink, edge) per role; role names in bokmål.
- [x] `frontend/src/components/ui/button.tsx` -- shadcn Button restyled with cva; `PrimaryButton`, `SecondaryButton` (52/48/44), `DangerButton`, `TextLink`, `BackButton` (Link or button, label "Tilbake").
- [x] `frontend/src/components/ui/delete-control.tsx` -- `DeleteControl` (on-role / on-surface, required `aria-label`) and `DeleteConfirm` (white row, Error Rose Edge, title, "Kan ikke angres.", "Avbryt" / "Slett").
- [x] `frontend/src/components/ui/choice-chips.tsx` -- native radio group, role-aware selected state with check, weighted widths, no wrap at 360 px.
- [x] `frontend/src/components/ui/field.tsx` -- label, input, note, error, missing.
- [x] `frontend/src/components/ui/banner.tsx` -- error / info, title, optional lines; no lines = compact.
- [x] `frontend/src/components/ui/screen-header.tsx`, `avatar.tsx` -- per Code Map geometry; avatar sizes 44 and 64.
- [x] `frontend/src/components/ui/layout.tsx`, `tab-bar.tsx` -- `AppShell` (client, hides tab bar on `/barn/ny`), `Column`, `FormBlock`, `FullWidth`; `TabBar` with `aria-current`.
- [x] `frontend/src/app/(app)/layout.tsx`, `src/app/(auth)/layout.tsx` -- shell with and without tab bar.
- [x] `frontend/tests/unit/design-tokens.test.ts` -- drift test per naming rules plus no `.dark`, shadows cleared, `tabular-nums`.
- [x] `frontend/tests/unit/pictograms.test.tsx`, `controls.test.tsx`, `shell.test.tsx` -- matrix rows, 44 px classes, no lucide import outside `components/ui/` shadcn files, no role class outside the role map.

**Acceptance Criteria:**
- Given the frontend, when `npm run typecheck`, `npm test` and `npm run build` run, then all pass.
- Given the shared components, when rendered, then sizes, radii and colours match DESIGN.md (primary 56 px pill 17/600, secondary 1.5 px Control Edge, danger 44 px, back 44 px circle, chips 44 px, field 52 px / 14 px radius, banner 18 px radius / 1.5 px edge, tab bar 70 px with a 60×32 Quiet Lilac active pill).
- Given a viewport of 360 px, when any shell renders, then nothing forces horizontal page scroll (no fixed widths above the column, chips shrink).

## Design Notes

- **Field focus vs UX-GAP1:** DESIGN.md designs the field focus as a 2 px navy outline on the field edge; that designed state wins for inputs (DESIGN.md is the visual authority). All other controls get the UX-GAP1 default ring (2 px navy, offset 2 px).
- **Header geometry:** the 88 px title baseline in the screens includes the phone status bar mock; on the web the header starts at the 24 px inset.
- **Tab bar on `/barn/ny`:** the spine puts `barn/ny` in `(app)`, so `AppShell` hides the tab bar by path instead of adding a nested route group.

## Verification

**Commands:**
- `cd frontend && npm run typecheck && npm test && npm run build` -- expected: success.
- `grep -rn "lucide-react" frontend/src` -- expected: only shadcn-generated files under `components/ui/`, or none.

## Implementation Notes

- Implemented inline (no subagent). Baseline `fa043fc51639f4273e49c887e50f84d66aaef773`. `npm ci` in `frontend/` first.
- Deps (exact pins): tailwindcss / @tailwindcss/postcss 4.3.5, @fontsource-variable/lexend 5.3.1, lucide-react 1.91.0, radix-ui 1.8.4, class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.7.3; dev: jsdom 31.2.0, @testing-library/react 16.3.3, @testing-library/dom 10.4.2, yaml 2.9.1.
- `shadcn@4.24.1 init -d -b radix` wrote `components.json` (style `radix-nova`), a stock `button.tsx`, `utils.ts`, a Geist font in `layout.tsx` and a neutral theme with `.dark`. It also added the runtime deps `shadcn`, `tw-animate-css` and an npm package `cn` that `utils.ts` re-exported. All of that was replaced: Geist removed, `globals.css` rewritten, `cn()` is clsx + tailwind-merge, the `shadcn`/`tw-animate-css`/`cn` deps uninstalled. `button.tsx` keeps the shadcn shape (cva + radix `Slot`). No shadcn file imports lucide today; the dependency stays for future shadcn components.
- Next 16.5 docs default to `@tailwindcss/turbopack`; the PostCSS plugin is used as pinned, and Turbopack processes `postcss.config.mjs`.
- `globals.css` token block was generated from the frontmatter once and is now guarded by `tests/unit/design-tokens.test.ts` (missing / different / declared twice, `--font-sans`, `tabular-nums`, cleared shadow namespaces, no dark). `@theme static` so component tokens (`--button-primary-height` …) are always emitted for `h-(--…)` utilities.
- `cn()` uses `extendTailwindMerge` with the design text, radius and spacing scales; without it `text-title` (size) and `text-navy` (colour) would collapse into one class.
- Shell: `Column` (`<main>`, ≤ 640 px), `FormBlock` (≤ 480 px content + 16 px gutters), `FullWidth`; `AppShell` hides the tab bar on `/barn/ny` by path. No pages exist in `(app)` / `(auth)` yet, so the build lists only `/`; the shell is exercised by jsdom tests.
- Extra beyond the AC list, from UX-DR7: `DeleteConfirm` (inline confirm row). Avatar with an empty name renders the dashed "?" slot used by the Story 1.4 preview card.
- Source-rule tests scan `src/` for lucide imports, role classes outside `roles.ts`, and shadow / ring / uppercase / `dark:` classes.
- Not verified in a real browser here (no compose, no browser tool); 360 px no-scroll is by construction (min-w-0, shrinking chips, no fixed widths above the column) and is asserted end to end by Playwright in Story 6.1.
- Verified: `npm run typecheck` clean; `npm test` 55 passed (5 files); `npm run build` clean.
- After review patches: `BackButton` needs an `href` (no history mode); component colours and radii read the `--<component>-*` tokens; postcss 8.5.35 added as a dev dependency for `tests/unit/tailwind-output.test.ts`. Re-verified: typecheck clean, `npm test` 80 passed (7 files), `npm run build` clean.

## Spec Change Log

## Review Triage Log

Pass 1 (Blind Hunter 13, Edge Case Hunter 20, Verification Gap 3; the first Verification Gap run hit a rate limit and was rerun). No intent_gap or bad_spec; patches applied inline. Totals: 28 patched, 1 deferred, 7 rejected.

| # | Finding | Verdict | Evidence / route |
|---|---------|---------|------------------|
| BH1 | Component tokens declared but components use base utilities, so a DESIGN.md component change would not render | medium | true for colours and radii; patch: buttons, field, chips, banner, tab bar, avatar read `--<component>-*` via `bg-(color:--…)`, `text-(color:--…)`, `rounded-(--…)` |
| BH2 / ECH16 / VG2 | Drift test is one-way; stale tokens survive a DESIGN.md rename | medium | patch: `stale()` diffs the `@theme static` block against DESIGN.md (`--font-sans` allowed) plus a mutation case |
| BH3 | Only body-sm has a line-height; wrapping headline gets 1.5 | low | patch: headline `leading-[1.25]` in ScreenHeader; display and wordmark have no consumer yet |
| BH4 | Hard-coded sizes (14 subline, 13.5 chip text, 18/28 initials, 14 confirm title, 48/44 secondary heights, colour-mix ratios) bypass tokens | low | values are from DESIGN.md prose and the generator, but the frontmatter has no token for them; fixing means editing DESIGN.md → defer |
| BH5 / ECH4 | PrimaryButton remounts when `disabled` toggles; caller `aria-describedby` dropped | low | patch: always a fragment, ids merged; test asserts same element. Sub-claim "use aria-disabled" rejected: DESIGN.md specifies a disabled button with a visible helper line |
| BH6 / ECH3 / VG3 | BackButton without href calls `router.back()` with no fallback and untested | medium | patch: `href` required, history mode removed; `ScreenHeader back` takes an href |
| BH7 / ECH8 | DeleteConfirm: focus falls to body, no Escape, no busy state, detail not described | medium | patch: autoFocus "Avbryt", Escape cancels (not while pending), `aria-busy`, `aria-describedby`; returning focus after cancel stays with the row (Stories 2.4/5.3) |
| BH8 / ECH5 / ECH6 | Field focus turns error/missing edge navy; props spread overrides aria wiring | medium | patch: error and missing keep their edge on focus; props spread first, `aria-describedby` merged; tests |
| BH9 / ECH18 / ECH19 | Source-rule regexes miss bare `ring`, other prefixes, var references, `.ts` files | low | patch: role-token scan over any prefix or var (except roles.ts, globals.css); banned scan covers `.ts`, bare `shadow`/`ring`, comments stripped |
| BH10 | shadcn half adapted: no radius aliases, next `shadcn add` brings ring/shadow/lucide | low | rejected: source-rule tests fail on banned classes, and radius aliases would bring back non-design radii; noted for the story that adds the next shadcn component |
| BH11 / ECH9 | Banner `key={line}` collides; live-region semantics fragile | low | patch: index keys + test; live-region rework rejected (low, callers mount banners with their text) |
| BH12 / ECH20 | Test gaps: token references unchecked, router.back unasserted, pending/disabled untested, `pictograms.test.tsx` missing | medium | patch: `tailwind-output.test.ts` checks every referenced `--var` is declared; `pictograms.test.tsx` created; pending, disabled chips and Field merge tests added (disabled chips test found a jsdom-visible onChange, guarded) |
| BH13 / ECH11 | `initialOf` splits code points, not graphemes | low | patch: NFC + `Intl.Segmenter`; tests for decomposed É and Å |
| ECH1 | `asChild` on Primary/Secondary gives Slot two children | low | patch: `asChild` omitted from their props |
| ECH2 | `asChild` link ignores `disabled` | low | rejected: no caller passes `disabled` to a link-rendered button |
| ECH7 | Double-click on "Slett" calls onConfirm twice | low | rejected: the caller owns `pending`; a second DELETE returns `not_found` harmlessly |
| ECH10 | Duplicate chip values | false | option values are closed enums supplied by code, not user input |
| ECH12 | Name starting with "?" draws the empty slot | low | patch: empty = blank name |
| ECH13 | `size={0}` gives an infinite stroke | low | rejected: no caller renders a zero-size icon |
| ECH14 | `aria-label` without `title` stays `aria-hidden` | low | patch: any label makes it `role="img"`; test |
| ECH15 | No `viewportFit: "cover"` so the safe-area inset is 0 | false | without `cover` the page is laid out inside the safe area, so a 0 inset is correct |
| ECH17 | Source scan depends on cwd | low | rejected: `npm test` runs in `frontend/` (Vitest root); `import.meta.url` is not a file URL under jsdom |
| VG1 | Nothing proves Tailwind generates the token-backed classes | medium | patch: `tailwind-output.test.ts` compiles `globals.css` with PostCSS + Tailwind over `src/` and asserts key selectors, and no shadow scale; "layout loads the stylesheet" is left to the Story 6.1 Playwright smoke |
