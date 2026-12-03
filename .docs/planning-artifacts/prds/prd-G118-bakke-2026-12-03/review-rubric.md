# PRD Quality Review — prd-G118-bakke-2026-12-03 (Barneloggen, Tier 1)

## Overall verdict

This is a tight, honest PRD that earns its length. Decisions are stated as decisions (grouped-list over calendar grid, diaper logging cut, AI confirmation gate), scope cuts are tagged and reasoned rather than silently assumed, and the metrics/counter-metrics pair validates the actual thesis (speed + trustworthy AI) rather than vanity activity. The one substantive gap is a done-ness hole in FR-17/the 7-Day Overview: "last 7 days" is never pinned to a timezone or day-boundary definition, which matters precisely because cross-midnight handling is the PRD's own named risk area. A leftover subsection-numbering bug (§8.1/8.2 labeled "6.1/6.2") is the only other concrete defect found.

## Decision-readiness — strong

Trade-offs are named with what was given up, not just what was chosen: the grouped-list-over-calendar-grid call (§4.5) explicitly frames it as "the most stable rung" of a risk ladder, not a fallback; the diaper-logging cut carries a real `[NOTE FOR PM]` ("the author's own stated daily-use priority is sleep and meals, not diapers, so this is a low-regret cut, not just a time-pressure one," §8.2) rather than a safe-checkpoint callout. Open Questions (§10) are genuinely open — model choice, stack choice, and a course-rubric check are deferred with a stated reason, not rhetorical questions answered in the next clause.

No findings — this dimension doesn't need them.

## Substance over theater — strong

No boilerplate NFRs: Accessibility carries pixel/viewport numbers (§5: "tap targets at least 44×44px," "360px viewport width"), Correctness carries percentages ("100%," "≥8/10"), not adjectives. The Vision (§1) is concrete and non-swappable — it names the actual example sentence in Norwegian and the specific things the AI must never do, rather than generic "AI-powered" language. Single persona (the author) is appropriate, not padding, given the product is literally being built and tested against one real user.

No findings.

## Strategic coherence — strong

The thesis — fast, one-handed logging plus an AI layer the parent can trust because it never acts without confirmation — drives feature selection (diaper logging deferred because it's not the daily-use priority, not because it's hard) and the metric set (SM-1 speed, SM-2 AI accuracy, with SM-C1/SM-C2 as real counter-metrics guarding against gaming either one). No DAU/MAU-style activity metric masquerading as engagement.

No findings.

## Done-ness clarity — adequate

The highest-risk FRs are unforgiving in the right way: FR-5 ("100% of overlap test cases, including cross-midnight... rejected — not 'most'"), FR-15/FR-16 (fixed test sets, explicit fallback behavior on provider failure) all have testable consequences an engineer could write a test against directly.

### Findings
- **high** 7-Day Overview day boundary undefined (§4.5, FR-17, Glossary §3 "7-Day Overview") — "the last 7 days" is never pinned to a timezone or a calendar-day vs. rolling-168-hour definition. This is the one FR where that ambiguity actually matters: the addendum names "timezone and midnight bugs" as a real risk and prescribes UTC storage, but grouping "per day" for display requires a *local*-day definition that the PRD never states, and FR-5's cross-midnight sleep entries are exactly the data that will expose the ambiguity (an entry spanning 23:40–03:15 — which day's group does it land in?). *Fix:* add one sentence to FR-17 or the Glossary entry: e.g. "grouped by the Child's local calendar day, using the entry's start time."
- **low** Several simple FRs (FR-3, FR-7, FR-8, FR-9, FR-10, FR-12, FR-18) have no explicit "Consequences (testable)" subsection. Most are low-risk enough that the FR's own field list serves as the acceptance criterion (e.g. FR-10's "a time, an amount in ml, and a Bottle Subtype" is already a testable shape), so this isn't a broad problem — flagging only because the rubric asks for at least one testable consequence per FR and these are the ones without one made explicit.

## Scope honesty — strong

Non-Goals (§7) does real work rather than restating Out-of-Scope: it states permanent policy exclusions (no medical advice in *any* tier) separately from MVP-specific cuts (§8.2), and uses `[NON-GOAL for MVP]` precisely where a reader could otherwise assume in-place editing is just forgotten. The Assumptions Index (§11) explicitly closes out rather than leaving stale placeholder text — it states that prior assumptions were confirmed and recorded as decisions elsewhere, which is the honest way to retire that section. Open-items density (4 Open Questions, 0 open assumptions, 1 NOTE FOR PM, 1 NON-GOAL tag) is appropriately light for a hobby/solo, non-green-light-to-build PRD.

No findings.

## Downstream usability — adequate

Glossary terms are used consistently in the FRs that matter most (Sleep Entry, Meal Entry, Food Catalog, Mock Mode, Demo/Real Account). FR IDs (1–18), UJ IDs (1–3), and SM IDs (1–5, C1–C2) are contiguous and cross-references resolve (FR-4/FR-13/FR-17 each declare "Realizes UJ-x"; SM-1 through SM-5 each declare which FRs they validate).

### Findings
- **medium** Section-numbering mismatch in §8 (§8 "MVP Scope") — the subsections are labeled "### 6.1 In Scope" and "### 6.2 Out of Scope for MVP," a leftover from an earlier section order (§6 is now "Constraints and Guardrails," not MVP Scope). Harmless to a human reader in context but a real problem for any downstream tool or agent that cross-references by section number. *Fix:* renumber to 8.1/8.2.
- **low** Minor naming drift on the 7-Day Overview: Glossary (§3) and most references use "7-Day Overview," but the section header (§4.5) spells it "Seven-Day Overview," and FR-17's own title ("Show the last 7 days grouped per day") doesn't use the Glossary term at all. *Fix:* use "7-Day Overview" uniformly, including in the §4.5 heading and FR-17's title.

## Shape fit — strong

This is a hobby/solo, single-real-user product correctly given capability-spec weight where it matters (FR consequences on the risky paths) without being forced into enterprise-PRD furniture. The three UJs are load-bearing (each maps to a feature cluster and a SM) rather than decorative, and using "the author" / "the parent" as the UJ protagonist — rather than inventing a fictional name — is the right call given the product's single real user is also its author; this is noted under Mechanical notes rather than scored as a defect.

No findings beyond the mechanical note.

## Mechanical notes

- **Glossary drift:** "7-Day Overview" vs. "Seven-Day Overview" (§4.5 heading) — see Downstream usability finding above. Otherwise domain nouns (Sleep Entry, Meal Type, Bottle Subtype, MealItem, Food Catalog) are capitalized and used identically throughout.
- **ID continuity:** FR-1…FR-18 contiguous, no gaps or duplicates. UJ-1…UJ-3 and SM-1…SM-5 (+C1/C2) likewise contiguous. All "Realizes UJ-x" / "Validates SM-x" cross-references resolve to an FR or UJ that exists.
- **Section numbering:** §8's internal subsections are mislabeled 6.1/6.2 instead of 8.1/8.2 — see Downstream usability finding.
- **Assumptions Index roundtrip:** clean — zero open inline `[ASSUMPTION]` tags in the body, and §11 explicitly states why (confirmed during Discovery, recorded in `.memlog.md`), so there's nothing to round-trip against.
- **UJ protagonist naming:** each UJ (§2.3) carries "Persona + context" inline rather than a floating reference, but the protagonist is "the author / the parent" rather than a proper name — appropriate here per Shape fit, not a defect.
- **Required sections:** all sections the rubric would expect for a solo/hobby, chain-top PRD (feeds architecture/epics) are present: Vision, Target User with JTBD/Non-Users/UJs, Glossary, Features with FRs, Cross-Cutting NFRs, Constraints, Non-Goals, MVP Scope, Success Metrics with counter-metrics, Open Questions, Assumptions Index.
