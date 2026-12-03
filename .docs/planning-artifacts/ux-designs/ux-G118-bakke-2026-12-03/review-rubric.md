# Spine Pair Review — G118-bakke

Reviewer: rubric walker. Scope: DESIGN.md + EXPERIENCE.md as the Tier 1 contract; addendum.md treated as intentional Tier 2 vision; `.memlog.md` read as the decision log (later entries win). Sources checked: prd.md, product_brief.md, tilbakemelding-product-brief.md. Calibrated for a solo, one-week course build where the lecturer grades WCAG AA, 44px tap targets, the 360px width and visible empty/error states.

## Overall verdict

The pair is a tight, readable contract. A builder can get the IA, nav model, accordion pattern, Søvn/Mat flows and voice rules from it without guessing. It is not ready to finalize, for two reasons. First, the `alert-error` token pairing fails the WCAG AA contrast the spines say has "already been checked" (2.14:1). Second, State Patterns covers only about half of the error and loading states that PRD §5 requires. Neither fix is large. Most of the remaining findings are small items a story-dev would otherwise have to invent: input fields, selected-option state, the sheet scrim, the mapping between Norwegian labels and enum values, and the cross-midnight grouping rule.

## 1. Flow coverage — adequate

Checked: the PRD UJ-1/UJ-2/UJ-3 against EXPERIENCE.md Key Flows, plus every FR-1…FR-18 for a home in a flow, a component row or a state row. All three UJs have a Key Flow with numbered steps, a bold **Climax** beat, and an edge or failure path. No Key Flow covers onboarding: account creation leading to the Child profile and then Oversikt, or Demo login.

### Findings
- **medium** There is no flow for first-run onboarding or Demo login (FR-1, FR-2). The IA says the Child profile is created "first login after account creation", but nothing says what happens after "Opprett konto" or after "Prøv demo". It is unclear whether the Demo Account lands straight on Oversikt with a seeded child, or whether a missing profile blocks the nav bar (EXPERIENCE.md IA rows 1–2; Key Flows). *Fix:* add a short "Flow 0 — First run" with two branches: Opprett konto → Barnets profil (Lagre) → Oversikt, and Prøv demo → Oversikt with the seeded child. Say whether the nav bar is hidden until a Child exists.
- **medium** The UJ-1 Key Flow leaves out the AI-failure and loading paths. Its edge case covers only "misread amount". The FR-16 fallback (call fails or times out → empty draft) is only in State Patterns and is not connected to the flow (EXPERIENCE.md:118). *Fix:* add one sentence after step 4: "If the AI call fails or times out → the same confirm card opens empty with the alert-error message (see State Patterns)."
- **low** The UJ-3 failure path is missing: there is nothing on what happens if a delete fails (EXPERIENCE.md:135). *Fix:* this is covered once a generic "failed save/delete" state exists (see §4).
- **low** The protagonist is "Parent" with no context line. The examples give "(persona, moment)" in the heading (EXPERIENCE.md:109, 120, 130). *Fix:* add "(forelder, én hånd, rett etter måltidet)" or similar to each heading. This is cosmetic, because the PRD persona is cited.

## 2. Token completeness — thin

Checked: every YAML token has a value, every color has a hex, every `{path}` reference in the YAML and prose resolves, and contrast holds for each load-bearing pairing. I recomputed contrast with the WCAG relative-luminance formula. All references resolve and all 10 colors have hex values. One load-bearing pairing fails AA.

| Pairing | Ratio | Verdict |
|---|---|---|
| white on accent-strong (button-primary) | 5.36 | pass |
| ink-secondary on white / surface-raised | 5.68 / 5.41 | pass |
| ink-primary on success (badge) | 5.03 | pass |
| warning-text on white | 5.24 | pass |
| **warning-text on warning-surface (alert-error as tokenized)** | **2.14** | **fail** |
| accent-soft border on white (button-secondary, 3:1 UI) | 3.08 | pass (barely) |
| border-hairline as the disabled "Bleie" label | 1.24 | exempt as disabled, see finding |

### Findings
- **high** The `alert-error` token pairs `warning-text` on `warning-surface` at **2.14:1**, which fails AA. DESIGN.md Colors (line 125) prescribes exactly this pairing ("the light tone fills an alert's background… the darker tone is the only one ever used for the warning's actual text"). EXPERIENCE.md Accessibility Floor (line 93) says every pairing is "already checked against this palette." key-sovn.html works around it with a white fill and a warning-surface border, and `.memlog.md` (last entry) flags it as open. A builder following the YAML will ship a failing alert on the one message the PRD says must be clear (FR-5). *Fix:* change `components.alert-error` to `background: '{colors.surface-base}'`, `border: '2px solid {colors.warning-surface}'`, `text: '{colors.warning-text}'`, which matches the mockup. Then reword Colors line 125 so warning-surface is "border/icon only, never behind text". Also stop the Accessibility Floor from saying "already checked" until the numbers are restated.
- **medium** No contrast ratios are stated in the spine. Colors says accent-strong "holds 4.5:1" but gives no table, and the verified numbers exist only in `.memlog.md`. A consumer cannot re-verify without re-deriving them (DESIGN.md:114–127). *Fix:* add a 6-row pairing table like the one above to DESIGN.md Colors.
- **medium** Overlay/scrim color is not tokenized. The bottom sheet and confirm dialog sit over Oversikt, and both are `surface-base` (white) with no border and no shadow ("No drop shadows", DESIGN.md:139). As specified, the sheet is visually indistinguishable from the page. key-registrering.html uses an untokenized `rgba(63,59,69,.35)` scrim (DESIGN.md:97–105). *Fix:* add `colors.scrim: 'rgba(63,59,69,0.35)'` (or a hex with an opacity note). Reference it from `bottom-sheet` and `confirm-dialog`, and give `bottom-sheet` a top `border-hairline`.
- **low** Typography has no `lineHeight` (DESIGN.md:19–36). *Fix:* add `lineHeight` (e.g. 1.4 body, 1.25 title) so 15px body text wraps the same way in every library.
- **low** `confirm-dialog` references `{components.button-primary}`, a component-to-component reference that the spec's examples don't show (DESIGN.md:104–105). *Fix:* acceptable as is. Optionally replace it with prose, "uses button-primary / button-secondary".

## 3. Component coverage — thin

Checked: every component named in either spine or in a mockup's "Illustrates" header against DESIGN.md.Components (visual) and EXPERIENCE.md.Component Patterns (behavior).

| Component | DESIGN.md | EXPERIENCE.md |
|---|---|---|
| button-primary / button-secondary | yes | implicit (Søvn state button, Backdate, Bekreft) |
| card, surface-block | yes | via AI Draft card |
| alert-error, badge-success | yes | via State Patterns |
| accordion-group | yes | yes (3 instances) |
| nav-bar | yes | yes |
| bottom-sheet / Entry detail | yes | yes |
| confirm-dialog | yes | yes |
| Day group | only as "card" mention | yes |
| Entry row | **no** | yes |
| Text input / form field (Login, Child profile, Mat free-text, AI Draft fields, manual field area) | **no** | **no** |
| Time picker (Backdate) | **no** | named only |
| Option buttons (Søvnkvalitet Rolig/Urolig/Ikke vurdert; Amming/Flaske/Fast føde), with selected state | **no** | partial (no selected state) |
| Screen header (title + child-name link in Oversikt) | **no** | IA mention only |
| Manual meal field area (per Meal Type) | **no** | named only, fields not specified |

### Findings
- **high** No text-input/form-field component exists in either spine, yet inputs appear on 4 of 6 functional surfaces: Login, Child profile, Mat free-text, the AI Draft's editable fields and the manual entry fields. Label placement, the empty and placeholder treatment, border token, height (44px floor?) and validation-error display are all unspecified, so story-dev will invent them per screen (DESIGN.md Components; EXPERIENCE.md Component Patterns). *Fix:* add a `text-field` YAML block (surface-base, border-hairline, focus border accent-strong, radius sm, minHeight 44px, label in `meta` above the field). Add one EXPERIENCE row: label always visible, placeholder is an example rather than the label, inline field error in warning-text under the field.
- **high** The selected state is unspecified for option buttons: the Søvnkvalitet choices and the Amming/Flaske/Fast føde choices. EXPERIENCE says the buttons "swap the field area" and let the parent "set quality", but no spine says how the chosen option looks. The mockups render all options identically as `button-secondary` (key-sovn.html:76, key-registrering.html). This is the core interaction of FR-6 and FR-8. *Fix:* add an `option-button` component, or a `selected` variant of button-secondary (e.g. accent-strong fill + white text, `aria-pressed`). State one rule: single-select, current value always visibly selected.
- **medium** Entry row has no visual spec in DESIGN.md: no type role per segment, no separator, no row height or tap target. The Accessibility Floor requires 44px rows, but no token encodes that (EXPERIENCE.md:62, 94). *Fix:* add an `entry-row` block (body type for time + type, ink-secondary meta for detail, `minHeight: 44px`, hairline divider) and mention Day group (card + `label` day heading) explicitly.
- **medium** The manual meal field area is not specified. "Velg selv" swaps in a field area per Meal Type that "saves directly with one Lagre tap", but there is no list of fields per type (FR-9 side, FR-10 Bottle Subtype, FR-11 MealItems + Food Catalog auto-create), no default time, and no mockup (EXPERIENCE.md:59). The AI Draft card reuses the same fields, so this gap affects both paths. *Fix:* add a short sub-table: Amming → start time (default now), varighet, side (venstre/høyre/begge); Flaske → tid, ml, type (morsmelk/morsmelkerstatning); Fast føde → tid, one or more matvare + optional mengde ("legg til matvare"). Say "time defaults to now" once.
- **low** Time picker and screen header have no component rows (EXPERIENCE.md:57; IA:25). *Fix:* add one line each. For the picker, "native `<input type=time>`/datetime" is enough.
- **low** "Backdate action" is described as "a smaller secondary action" (EXPERIENCE.md:57), while DESIGN.md:148 maps it to `button-secondary` at the full 44px height. The mockup renders it as a text link. *Fix:* pick one, e.g. a link-style text button with 44px hit area, and state it in DESIGN.md.

## 4. State coverage — thin

Checked: each IA surface was walked for empty, loading, error, success and edge states, against PRD §5 ("every feature defines a visible empty state… and a visible error state (e.g. failed save, network error)").

| Surface | Covered | Missing |
|---|---|---|
| Logg inn / Opprett konto | — | wrong credentials; email already registered; network error; submitting |
| Child profile | — | required-field validation (name, birth date); save failed |
| Oversikt | empty week, empty day, open sleep | loading; load failed |
| Søvn | open sleep, overlap rejected, saved | save failed (network); no Child (edge) |
| Mat | AI failure, saved | **AI call pending (loading)**; manual save failed; empty submit on "Fortsett" |
| AI Draft card | — (via AI failure) | required blank field on "Bekreft" (FR-15 leaves fields blank, so can it save with them blank?) |
| Entry detail | delete requested, open sleep | delete failed; Sleep Quality change saved/failed |
| Bleie | inert | — |

### Findings
- **high** Most of the error states PRD §5 requires are missing: login and account-creation errors, failed save or delete (network/server), Oversikt load failure, and Child profile validation (EXPERIENCE.md State Patterns, lines 66–78). This is a stated NFR and a graded criterion. *Fix:* add one generic row, "Save/delete/load failed — any surface: inline `alert-error` 'Kunne ikke lagre. Prøv igjen.' (or 'hente'/'slette'); the input is kept; nothing is half-saved". Add two auth rows: "Feil e-post eller passord." and "Det finnes allerede en konto med denne e-posten." Add one row for profile validation.
- **high** There is no loading state for the AI call after "Fortsett". This is the slowest step in the core UJ-1 flow. FR-16 says "fails **or times out**" but no timeout or pending treatment is given (EXPERIENCE.md:59–60, 74). *Fix:* add a row: "AI pending — Mat: Fortsett shows a busy state (disabled, 'Henter forslag…'); after N s (e.g. 10) treat as failure → empty draft fallback." Name N so architecture can configure it.
- **high** The default Sleep Quality is unresolved. The PRD glossary has `not rated`, and key-sovn.html shows no option pre-selected, with the note "standardverdi ikke avgjort". The spine does not say what is stored if the parent leaves the Søvn tab without picking, so the data model is unclear: either a null quality or `not rated`. This is open in `.memlog.md`. *Fix:* commit to "a new Sleep Entry is saved with `not rated`; 'Ikke vurdert' shows as selected until changed" in the Søvnkvalitet row.
- **medium** No rule covers saving an AI Draft with blank fields. FR-15 leaves unclear values blank, but no spine says which fields are required before "Bekreft" (or "Lagre") is enabled (EXPERIENCE.md:60; key-ki-utkast.html shows "Havregrøt — mengde Ikke oppgitt"). *Fix:* state the required fields per Meal Type (e.g. type + time required; amounts optional), and say Bekreft is disabled with a field hint until they are filled.
- **medium** The Child profile view state is undecided (editable or read-only), and the mockup footer leaves it open (key-barneprofil.html; `.memlog.md` last entry). FR-2 only requires create and view, so read-only is PRD-compliant. *Fix:* commit to "view is read-only in Tier 1" in the IA row.
- **low** The duration of the `badge-success` "brief" confirmation is unspecified, and so is whether it is announced (`aria-live`) (EXPERIENCE.md:77–78). *Fix:* "visible ~2 s, polite live region; never used for errors."

## 5. Visual reference coverage — adequate

Files in `mockups/`: key-login, key-barneprofil, key-oversikt, key-sovn, key-mat-accordion, key-ki-utkast, key-registrering, palette-pastell-ro (8). All 8 are linked. The 7 key screens are linked from EXPERIENCE.md IA (line 31) and the palette from DESIGN.md Colors (line 118). "Spines win on conflict" is stated once in each file and repeated in each mockup header. No orphans. `.working/` holds 2 superseded files that are not linked, which is fine.

### Findings
- **medium** key-registrering.html shows the cross-midnight sleep "22:40–03:15" under **"I dag"** while the sheet says "Startet 22:40 (i går)". This contradicts PRD FR-17, which places it under the day it started ("I går"). The spine's Day group row does not restate the FR-17 rule, so the mockup is the only reference and it is wrong (EXPERIENCE.md:61). *Fix:* add to the Day group row: "a Sleep Entry is listed under the local date it started, with its full range, never split", and move the row in the mockup to "I går".
- **medium** palette-pastell-ro.html still shows a "Rediger" secondary button, the same label `.memlog.md` removed from DESIGN.md because it contradicts the no-in-place-editing rule. It also shows the alert as a raw warning-surface swatch (DESIGN.md:118 links it as the palette reference). *Fix:* relabel it "Behold" or remove it in the mockup, or add a one-line caveat next to the link: "palette swatch only; component examples in key-*.html supersede".
- **low** The links are bundled in one IA line rather than placed inline at the sections they illustrate: Component Patterns, State Patterns, Key Flows and DESIGN Components link nothing (EXPERIENCE.md:31). *Fix:* add a "→ key-sovn.html" pointer to the Søvn rows and UJ-2, key-ki-utkast to the AI Draft row and UJ-1, and key-registrering to Entry detail and UJ-3.
- **low** key-mat-accordion.html renders accordion headers at 15px/600. DESIGN.md:153 says headers use the 11px `label` type, so mock and spine disagree. Spine wins, but 11px uppercase for a primary choice like "Beskriv måltidet" is likely the wrong call. *Fix:* decide. Probably headers use `body` weight 600 and `label` stays for section labels. Update DESIGN.md:131/153.

## 6. Bloat & overspecification — strong

Both files are lean: about 170 and 135 lines with almost no repetition. Rationale is kept to one clause where it prevents a likely wrong turn (no swipe, no second column, why "Fortsett" is not "Lagre").

### Findings
- **low** Some rationale is aimed at the reader rather than the builder, e.g. "multi-column adds complexity this project's timeline does not have room for" (DESIGN.md:135) and the "Not a Tier 1 state to design further" aside (EXPERIENCE.md:76). *Fix:* optional trim. It is harmless.
- **low** The no-swipe rule is stated three times (Entry row, Interaction Primitives line 82, Avoid line 87), and so is the "Slett/Behold, never Ja/Nei" rule (DESIGN Components, DESIGN Do/Don't, EXPERIENCE V&T, Confirm dialog row). *Fix:* acceptable for load-bearing rules. Keep at most two.

## 7. Inheritance discipline — adequate

Checked: source paths resolve (all 3 EXPERIENCE sources exist). UJ IDs match. Glossary terms (Sleep Entry, Meal Entry, Meal Type, Sleep Quality, AI Draft, Mock Mode, 7-Day Overview, Child) are used in the PRD's spelling. Component names match across files (Nav bar, Confirm dialog, Accordion, Bottom sheet/Entry detail). All token references resolve.

### Findings
- **medium** No mapping from Norwegian UI labels to the PRD glossary enums. The PRD defines `Breastfeeding/Bottle/Solids`, `calm/restless/not rated` and `expressed breast milk/formula`. The UI uses Amming/Flaske/Fast føde and (only in mockups) Rolig/Urolig/Ikke vurdert, and the Bottle Subtype labels appear nowhere. With a Norwegian-only UI and English data model, this table is what architecture and story-dev actually need (EXPERIENCE.md:59, 62). *Fix:* add a 9-row "UI label → glossary value" table to Voice and Tone or Foundation.
- **low** The UJ headings are paraphrased ("Logging a meal…") rather than verbatim ("The parent logs a meal…"), even though the text says "verbatim by ID" (EXPERIENCE.md:107–130). The IDs match, so traceability holds. *Fix:* copy the PRD titles exactly or drop "verbatim".
- **low** DESIGN.md has no `sources:` frontmatter, while EXPERIENCE.md does (DESIGN.md:1–7). *Fix:* add the same three sources.
- **low** Foundation cites "PRD §10, Open Question 2" for the component library. OQ2 is the stack choice, and the "use an existing library" commitment is PRD §8.1 (EXPERIENCE.md:17). *Fix:* cite both §8.1 and §10 OQ2.
- **low** The disabled "Bleie" tab is "greyed out by color alone" at 1.24:1 (DESIGN.md:154). WCAG exempts disabled controls, but the spine doesn't say the tab must expose `aria-disabled`, and the Accessibility Floor's "every text pairing meets AA" reads as covering it (EXPERIENCE.md:93). *Fix:* add "disabled tab: `aria-disabled="true"`, exempt from contrast" to the Accessibility Floor (the mockup already does this).

## 8. Shape fit — strong

DESIGN.md: frontmatter tokens, then the 8 body sections in canonical order (Brand & Style → Colors → Typography → Layout & Spacing → Elevation & Depth → Shapes → Components → Do's and Don'ts). None are missing or out of order. EXPERIENCE.md: Foundation, IA, Voice and Tone, Component Patterns, State Patterns, Interaction Primitives, Accessibility Floor, Responsive & Platform, Key Flows, in the same order as experience-example-shadcn.md. Inspiration & Anti-patterns is omitted, which is acceptable because it is optional and the "Avoid" lines in Interaction Primitives and Do/Don't cover it.

### Findings
- **low** Both files are `status: draft`, while `.memlog.md` records the Finalize check as done (EXPERIENCE.md:3; DESIGN.md:3). *Fix:* flip to `final` after the high findings above are resolved.

## Mechanical notes

- Contrast was recomputed with the WCAG 2.x relative-luminance formula. The values match `.memlog.md` (accent-strong 5.36, warning-text 5.24, ink-secondary 5.68) and confirm the 2.14:1 alert pairing.
- All `{colors.*}`, `{rounded.*}`, `{spacing.*}` and `{components.*}` references in the YAML resolve. No `{token}` references appear in DESIGN.md prose except `{colors.*}`, `{spacing.*}` and `{rounded.*}`, which all resolve. EXPERIENCE.md references `{spacing.4}`, which resolves.
- `.memlog.md` override check: the within-day order is most-recent-first (override at line 26). The spine and key-oversikt.html agree.
- Mockup chrome (page captions) still uses the retired failing grey `#938C9B` in key-mat-accordion.html. Only the presentation frame uses it, not the app UI, so there is no finding.
- addendum.md is properly fenced as Tier 2 and referenced only once (the Day-group label convention). Nothing in it leaks into Tier 1 rules.
- Finding counts: critical 0 · high 6 · medium 11 · low 16.
