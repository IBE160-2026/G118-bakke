---
title: Reconciliation — brainstorm-intent.md vs prd.md
created: 2026-12-03
scope: "Checks the brainstorm's TIER 1 specification against the PRD's actual FRs/NFRs. Does not flag items both documents agree are Tier 2/3."
---

# Reconciliation: Brainstorm intent vs PRD (Tier 1 only)

Source documents:
- `.docs/brainstorming/brainstorm-barneloggen-scope-2026-09-19/brainstorm-intent.md` (the brainstorm)
- `.docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/prd.md` (the PRD)

The PRD explicitly scopes itself to Tier 1 and names Tier 2/3 for traceability (§8, Glossary). That narrowing is correct by design and is **not** flagged below. What follows is what the brainstorm specified *for Tier 1 itself* that the PRD's Tier 1 (as actually written in its FRs/NFRs) omits, contradicts, or weakens — plus qualitative content a reader of the PRD alone would lose.

## A. Tier 1 → Tier 2 reclassifications (the central finding)

The brainstorm's Tier 1 ("Core, finished and polished") explicitly includes several items that the PRD's §8 "Out of Scope for MVP" moves to Tier 2. This is a real scope change, not a case of "PRD correctly skips a Tier 2/3 item" — the brainstorm put these in Tier 1:

1. **Diaper logging** — brainstorm Tier 1 bullet (time, type wet/stool/both, optional consistency, colour, comment). PRD: "Diaper logging — Tier 2" (§8.2), with a PM note justifying the cut by the author's own stated priority. The justification is reasonable, but it is a reclassification away from the brainstorm's Tier 1, not a pre-existing Tier 2 item being correctly deferred.
2. **Week calendar (hero screen)** — brainstorm explicitly calls this the *hero screen* of Tier 1: 7 days, time axis, sleep as blocks, markers/groups for other entries, week navigation, child selection, type filter, day view on small screens, all entries open for detail/edit. PRD replaces it in Tier 1 with a much simpler "7-Day Overview" (a single grouped list, FR-17/FR-18) and defers "calendar-grid view" to Tier 2 (§8.2, Vision §1). The PRD does self-disclose this ("a calendar-grid upgrade ... deliberately not in this release"), so it's transparent, but it is the single largest capability cut from brainstorm Tier 1 and is easy to miss if a reader only skims §4.
3. **Dashboard / history-with-filters / basic statistics** — brainstorm Tier 1 bullet ("Dashboard (today's totals, last meal, last sleep, shortcuts), history with filters, edit and delete, basic statistics computed in plain code"). PRD: "Dashboard, simple statistics ... collapsed into the 7-Day Overview for v1; richer versions are Tier 2" (§8.2).
4. **Custom design system** — brainstorm Tier 1 bullet (warm/calm, colour-coded per entry type, mobile-first, Norwegian microcopy, skeleton loaders, illustrated empty states). PRD: "Custom design system — Tier 2 (v1 uses an existing component library instead)" (§8.2). This also quietly removes the brainstorm's explicit "skeleton loaders" and "illustrated empty states" commitments from Tier 1 (see §B below).

**Net effect:** the brainstorm's Tier 1 covered auth+profile, sleep, meals, diapers, a full week-calendar hero screen, a dashboard/stats/history view, AI meal entry, and a custom design system. The PRD's actual Tier 1 covers only auth+profile, sleep, meals (3 types), AI-assisted meal entry, and a simplified 7-day list. This is a large compression of "finished and polished" scope relative to the input document. It may well be the right call under time pressure, but a downstream reader (e.g. the architecture or epics step) relying only on the PRD would not know this was a deliberate shrink from a wider Tier 1 — they'd read it as the original plan.

## B. The CRUD / validation / empty-state / error-state completeness bar

The brainstorm states a blanket construction rule for Tier 1: **"Every shipped feature means create, read, update, delete, validation, empty state and error state."** Checking the PRD's FRs against this rule:

- **Update is missing for Sleep and Meal Entries.** PRD FR-7 and FR-12 only support delete; §7 Non-Goals explicitly states: *"No in-place editing of an already-saved Sleep Entry or Meal Entry's values in v1 — only start/complete (sleep) and delete-and-re-log (both). [NON-GOAL for MVP]"* This directly contradicts the brainstorm's stated Tier-1 completeness bar for shipped features (full CRUD). It's a legitimate scope trade (and the PRD is explicit about it, which is good), but per the brainstorm's own rule this means Sleep and Meal logging are *not* "finished" in the sense Tier 1 was supposed to guarantee.
- **Empty states are absent from the PRD's FRs/NFRs entirely.** The brainstorm requires an empty state for every shipped feature (and separately calls out "illustrated empty states" in the design system, now deferred — see §A.4). The PRD's §4 features, §5 NFRs, and §8 scope never mention what the 7-Day Overview, Food Catalog, or a fresh Child profile with no entries should show. This is a genuine gap against the brainstorm's explicit Tier-1 bar.
- **Error states are mostly absent.** The only error-state behavior specified is FR-5's overlap rejection message. There's no stated requirement for, e.g., a failed AI call, a failed save, or a validation error on Child-profile fields. The brainstorm's blanket rule asked for this on every shipped feature; the PRD doesn't carry it into NFRs.
- **Field-level validation** is specified ad hoc (overlap rejection, no-invented-data) but there's no general validation NFR (e.g., required fields, numeric ranges for ml/amount, date sanity on birth date). Likely intended as "obviously assumed," but the brainstorm treats this as a stated, auditable requirement, not an assumption.

## C. Field-list specifics

- **Child profile** — brainstorm: name, birth date, optional nickname, photo, comment. PRD FR-2: identical. ✅ No gap.
- **Sleep** — brainstorm: start, end, computed duration, quality (calm/restless/not rated; unrated never calm), no overlap (touching OK), cross-midnight handled, other entry types may occur during sleep. PRD FR-3–FR-6: matches on start/end/duration/quality/overlap/cross-midnight. The one item not explicitly restated is "other entry types may occur during sleep" (i.e., meals can be logged inside an open sleep interval) — not contradicted, just not explicitly stated as a requirement; likely true by construction since only Sleep-vs-Sleep overlap is checked (FR-5), but worth confirming during architecture/stories since it's never said outright.
- **Meals** — brainstorm Tier 1 meal types: breastfeeding, expressed milk, formula, solids, **other**. PRD Meal Types: Breastfeeding, Bottle (subtype: expressed breast milk / formula), Solids — **no "other" type**. This is a restructuring (expressed milk + formula merged under one "Bottle" type with a subtype field, which is a reasonable normalization) but also a real drop of the catch-all "other" meal type that the brainstorm listed for Tier 1. Not called out anywhere in the PRD as a cut.
- **Diapers** — see §A.1 (reclassified to Tier 2, not a field-list match issue).

## D. Design-for-extension rules (brainstorm: "keep Tier 3 cheap")

The brainstorm lists five specific construction rules meant to keep later tiers cheap. Checking each against the PRD:

1. *"One shared pattern for entry types so a new type is a small change."* — Not stated anywhere in the PRD (FRs, NFRs, or Glossary). Likely intended as an architecture-phase concern, but the PRD explicitly says it "builds on ... the construction principles that keep Tier 2/3 cheap" (§0) from the brief/addendum rather than restating them — so a reader of the PRD alone won't see this principle. Worth confirming it survives into the architecture doc.
2. *"`child_id` on all entries; ownership modelled so shared guardian access can be added later."* — PRD FR-2 states the data model supports >1 Child per account from the start, and `child_id` is on every entry (Glossary). However, the "ownership modelled so shared guardian access can be added later" half is not mentioned — the PRD's Non-Goals (§7) say multi-guardian is Tier 3 but never states that the Tier 1 data/ownership model was built to make that addition cheap. This is a silent drop of an explicit extensibility requirement.
3. *"One shared query layer feeding calendar, history and statistics."* — Not applicable to flag strongly since calendar/history/stats are now Tier 2 (§A.2–3), but also not mentioned as a forward-looking constraint on how Tier 1's data access should be built, which the brainstorm intended precisely so Tier 2 wouldn't require a rewrite.
4. *"AI works only from a structured stats packet and fills fixed schemas; no free-text answer path in Tier 1 or 2."* — PRD covers the Tier 1 half well (FR-13–16, §7 Non-Goals). The "also true in Tier 2" half isn't restated, though it's consistent with the Tier 2 item list in product_brief.md (not re-read here).
5. *"Store times in UTC, one date utility, tests for cross-midnight logic."* — **Not mentioned anywhere in the PRD.** This is a specific, named risk-mitigation from the brainstorm's risk/fallback table (see §E) and a concrete technical NFR, and it's entirely absent from PRD §5 (Cross-Cutting NFRs) and §6 (Constraints). Given that cross-midnight sleep handling is one of the PRD's own correctness guarantees (FR-5, SM-C1), the absence of an explicit UTC-storage / single-date-utility requirement is a real gap — it's exactly the kind of implementation constraint that prevents the bug class the PRD is trying to guarantee against.

## E. Risk/fallback table — carried forward only partially

The brainstorm's risk table and its fallbacks:

| Risk | Brainstorm fallback | PRD treatment |
|---|---|---|
| Calendar layout w/ overlaps & cross-midnight | Ladder: week grid → day view → grouped list; ship whatever's stable at freeze | PRD ships the *bottom* rung directly (grouped list = 7-Day Overview) as the Tier 1 deliverable, without stating this was a risk-driven fallback choice. The outcome is consistent with the brainstorm's own fallback, but the reasoning ("why a list and not a calendar") is invisible to a PRD-only reader. |
| AI safety/unavailability | Schema-only output, phrase scan on summaries, mock/cached AI for demo | Covered well: schema-only (FR-13–15), Mock Mode (FR-16). "Phrase scan on summaries" doesn't apply since summaries are Tier 2. |
| Timezone/midnight bugs | UTC storage, single date utility, dedicated tests | **Not carried forward** — see §D.5. |

## F. Qualitative content a PRD-only reader would lose

These aren't FR/NFR gaps so much as reasoning and philosophy stated in the brainstorm that the PRD doesn't restate, and that a downstream reader (architecture/epics step) would miss if they only read the PRD:

- **"Boring stack" risk-reduction reasoning.** Brainstorm: "Boring, familiar stack (suggestion: TypeScript full-stack with a hosted Postgres, hosted auth). Project context file so every Claude session follows the same conventions." PRD's Open Questions (§10.2) defer the stack choice to the architecture phase but don't mention *why* — the risk-reduction rationale for picking boring/familiar tech is absent. Someone doing the architecture step from the PRD alone wouldn't know "boring and familiar" was an explicit constraint, only that a choice is pending.
- **Testing philosophy ("test only the riskiest logic").** Brainstorm: "Tests only for the riskiest logic: sleep overlap and cross-midnight, AI output validation, and a guardrail set." The PRD's Success Metrics (§9) and Correctness NFR (§5) state the *outcomes* (100% overlap rejection, ≥8/10 AI accuracy, guardrail test set for "is this normal?") but never states the companion principle that testing effort is *deliberately* concentrated only on these and nothing else. A reader might infer the PRD wants broader test coverage; the brainstorm is explicit that it doesn't.
- **Delivery cadence and freeze discipline.** Brainstorm: deploy an authenticated empty app with design tokens in week 1, keep main always deployable, five-minute Sunday demo checks, hard feature freeze ~1 Nov, weeks 7–8 for bug bash/polish/docs, a ~4-week seeded fictional dataset. None of this delivery-process content appears in the PRD, which is reasonable (a PRD isn't a project plan), but it means the PRD alone gives no sense of the operating cadence that produced it, and a reader won't know the author already committed to a deployability/freeze discipline elsewhere.
- **Report/evidence-of-method framing.** Brainstorm: "BMad planning artefacts, a short decision log and the prompt log double as evidence of method in the report; report includes a 'Scope decisions' section." Not mentioned in the PRD — fine, since it's a reporting concern, but worth noting it isn't duplicated anywhere in the PRD's own structure (there is no explicit "Scope decisions" section in the PRD, though §8 functions similarly).
- **Timeline framing discrepancy.** The brainstorm (2026-09-19) frames an ~8-week build with a deadline "mid-November 2026" and a 1 November freeze. The PRD (dated 2026-12-03, after that deadline) frames itself as "built with AI as a coding assistant on a one-week timeline" (§0). This is likely a real, later change in project circumstances rather than an error, but it's a visible discontinuity: a reader comparing the two documents cold would wonder whether the course deadline moved or whether the PRD is describing a re-scoped/second attempt. Worth a one-line note somewhere in the PRD's own context if not already addressed in the product brief's addendum.

## Summary of findings by severity

**Contradicts Tier 1 brainstorm requirements (not just narrower, but inconsistent with an explicit Tier-1 rule):**
- No in-place update (CRUD "U") for Sleep/Meal Entries, vs. the brainstorm's blanket "every shipped feature means CRUD" rule (§B).

**Missing from PRD's FRs/NFRs despite explicit Tier-1 brainstorm requirement:**
- Empty states (§B) and general error states (§B) for shipped features.
- UTC storage / single date utility / cross-midnight test requirement (§D.5, §E).
- "Other" meal type (§C).
- Ownership-modeled-for-future-sharing half of the child_id extensibility rule (§D.2).

**Reclassified out of Tier 1 into Tier 2 (transparent in the PRD, but a real scope change vs. the brainstorm's Tier-1 list):**
- Diaper logging, the week-calendar hero screen, dashboard/history/statistics, custom design system (§A).

**Qualitative/philosophy content present in the brainstorm but not restated in the PRD (not a defect, but a loss for a PRD-only reader):**
- Boring-stack risk-reduction rationale, "test only the riskiest logic" testing philosophy, delivery cadence/freeze discipline, report evidence-of-method framing, and the shifted timeline framing (§F).
