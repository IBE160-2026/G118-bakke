---
title: "Reconciliation: brief package vs. PRD"
input: product_brief.md / addendum.md / .memlog.md (brief-G118-bakke-2026-09-19) → prd.md (prd-G118-bakke-2026-12-03)
date: 2026-12-03
---

# Reconciliation: brief package vs. PRD

Scope: only items that *should* have made it into the PRD and didn't, or where the PRD contradicts the brief. Tech-stack/architecture items correctly deferred (model choice, hosting, UTC storage, shared query layer, etc.) are not flagged — the PRD's own Open Questions (§10) and Document Purpose (§0) correctly point those at the architecture phase.

## Gaps found

### 1. Dropped success criterion: the ~3-minute flawless demo

`product_brief.md` → Suksesskriterier → "For prosjektet":
> "Nivå 1 er ferdig og polert ved funksjonsstopp rundt 10. desember, og en demo på ca. tre minutter går feilfritt på fiktive data."

This is a distinct, testable project success criterion — not just "local runnability" (SM-4) and not just "Tier 1 is polished." It specifies a *demo rehearsal* constraint: a ~3-minute walkthrough on fictional data that runs with zero errors. Nothing in PRD §9 (Success Metrics: SM-1–SM-4, SM-C1–SM-C2) or anywhere else captures this. It should likely be its own SM (e.g. "SM-5: a ~3-minute scripted demo on the Demo Account completes with no errors") since it's a concrete, gradeable deliverable condition distinct from the others.

### 2. Dropped risk: AI service availability (uptime) when a key *is* configured

`addendum.md` → Beslutninger og forkastede alternativer:
> "Kun tre reelle risikoer: kalenderlayout med overlapp og over midnatt; KI-sikkerhet og at KI-tjenesten er tilgjengelig (oppetid); tidssone- og midnattslogikk."

Of these three named risks, calendar overlap/midnight is covered (FR-5, UJ-2) and AI *safety* is covered extensively (FR-13–15, Constraints/Safety). But AI *uptime* — the scenario where `OPENROUTER_API_KEY` **is** configured (so Mock Mode, FR-16, does not apply) and the live OpenRouter call fails, times out, or errors — has no corresponding requirement anywhere in the PRD. FR-16 only specifies behavior for the no-key case. There is no FR/NFR describing what the parent sees or what happens to the entry flow if a real AI call fails at runtime. Since the brief/addendum explicitly called this out as one of only three real risks for the whole project, its absence from the PRD is a substantive gap, not a stylistic one.

### 3. Food Catalog differentiator narrowed: "how often" dropped

`product_brief.md` → Hva gjør dette annerledes:
> "Matvarekatalog og førstegangsmat: man ser hvilke matvarer barnet har fått, **hvor ofte** og når de først ble introdusert — mer presist enn frie notatfelt."

The brief's stated differentiator has three parts: which foods, **how often**, and when first introduced. PRD's Glossary definition of Food Catalog and FR-11's consequences only specify "shows when a Food was first logged" — there is no FR stating that the Food Catalog (or any view) surfaces how often a food has been given. Frequency is technically reconstructable from raw Meal Entries, but the PRD never makes it a requirement or feature, so this part of the stated differentiator is silently dropped rather than carried through as an explicit FR.

### 4. Lost rationale: the 7-Day Overview's "reservetrapp" (fallback staircase) became the deliberate starting point

`addendum.md` → Beslutninger og forkastede alternativer:
> "Kalenderen har en reservetrapp: ukerutenett, så dagsvisning, så gruppert liste. Den mest stabile varianten leveres ved funksjonsstopp."

and → Oppdatering 2026-12-03:
> "Reservetrappen beskrevet nedenfor ... er dermed startpunktet for nivå 1, ikke en nødfallback hvis tiden blir knapp."

This is a meaningful piece of the "why": the grouped list wasn't chosen as the ideal design — it's the most defensively stable rung of an explicit fallback ladder (week-grid → day-view → grouped-list), now promoted to be Tier 1's actual starting point because of the time crunch. PRD §4.5 ("Seven-Day Overview") and §6.2 (collapsed into 7-Day Overview) present the grouped list as a plain feature decision with no trace of this risk-driven reasoning or the staircase it descends from. A reader of the PRD alone would not know the grouped list is a deliberately conservative choice under schedule risk, which matters for how much the team should resist "upgrading" it under time pressure, or how Tier 2 should sequence the climb back up the staircase.

### 5. Dropped "why": real-child testing as a differentiator, not just a test method

`product_brief.md` → Hva gjør dette annerledes:
> "Testet på et ekte barn i den faktiske hverdagen, ikke bare mot en kravliste."

The brief frames daily use on a real child as one of the product's four competitive differentiators (alongside focus, food catalog, and safe-AI-by-construction) — explicitly contrasted with "just against a requirements list." PRD §1 (Vision) and §2 (Target User) state that the author is the primary user/test user, which captures the *mechanism*, but drops the *framing*: that this real-world daily stress-test is itself a source of product strength and a reason to trust the success criteria, not merely a practical detail about who the tester is. This is a tone/rationale loss rather than a missing FR, but it's the kind of "why" that explains why SM-1/SM-3 are trustworthy signals rather than arbitrary numbers.

## Not flagged (correctly out of PRD scope)

- Tech stack, hosting, specific OpenRouter model choice — correctly deferred to architecture (PRD §10 items 1–2).
- `addendum.md`'s "Konstruksjoner som holder nivå 3 billig" (shared query layer, UTC storage + date helper, common entry-type pattern) — architecture-level constructions, not PRD requirements.
- Long-term vision beyond Tier 3 (full child-development tracking app) — PRD's Document Purpose (§0) explicitly delegates this to the brief rather than duplicating it, and that's a reasonable split.
- "Published version is a bonus, not a requirement" (memlog) — PRD simply doesn't assert a publish requirement, which is consistent by omission; not a contradiction.
