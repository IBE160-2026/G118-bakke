---
title: "Reconciliation: lecturer feedback vs. PRD"
created: 2026-12-03
inputs:
  - .docs/planning-artifacts/briefs/brief-G118-bakke-2026-09-19/tilbakemelding-product-brief.md
  - .docs/planning-artifacts/briefs/brief-G118-bakke-2026-09-19/product_brief.md
  - .docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/prd.md
---

# Reconciliation: lecturer feedback vs. PRD

## Purpose

The lecturer feedback (`tilbakemelding-product-brief.md`, 2026-10-06) made three headline requests ("De viktigste endringene") plus a set of feasibility risks and a per-criterion table. An earlier pass already applied these to `product_brief.md` (now `status: final`, updated 2026-12-03). This document checks whether the PRD, as the next downstream artifact, **preserves and correctly operationalizes** what the brief fixed, and whether anything else substantive in the feedback should be a PRD requirement/NFR/constraint/open question but isn't.

## 1. The three headline requests — preserved?

### 1.1 AI provider + mock mode + local runnability for the grader

**Feedback:** "Velg KI-leverandør og beskriv hvordan sensor kan kjøre appen uten din nøkkel, f.eks. med en mock-modus for KI-utkast. Demokontoen er et godt grep; sørg for at den også virker lokalt."

**Status: preserved and well operationalized.**
- Brief already names the provider: OpenRouter (`product_brief.md` line 80), with the specific model deferred to architecture — the PRD carries this forward correctly in Open Question 1 (`prd.md` §10, item 1) rather than re-opening or dropping it.
- Mock Mode is a first-class, testable Tier-1 requirement: Glossary (`prd.md` §3), FR-16 (§4.4), and NFR "Local runnability" (§5) all describe the `OPENROUTER_API_KEY`-absent behavior deterministically.
- Demo Account working locally with no key is explicit: FR-16's consequence states "the entire entry flow (including Demo login) works with no key... and no network call to the AI provider" (`prd.md` line 181-184), and SM-4 (§9) makes grader runnability a named success metric.

No gap here — this is the best-operationalized of the three requests.

### 1.2 Local-run-first over "published version"

**Feedback:** "Briefen nevner en «publisert versjon». Sensor skal kunne kjøre appen lokalt etter README; sørg for at lokal kjøring er hovedsporet, og at publisering er et tillegg."

**Status: preserved, with one nuance dropped (see Gap 2 below).**
- The brief's fix reads: "Appen kjører lokalt etter README... En publisert versjon er et tillegg, ikke et krav" (`product_brief.md` line 67).
- The PRD treats local run as the only path discussed: MVP Scope §8 lists "Local runnability per README with zero API keys or paid accounts" as in-scope, SM-4 makes it a success metric, and hosting is explicitly deferred to architecture (Open Question 2). The PRD never mentions a "published version" at all.
- This is directionally correct (local-first, no overclaiming a hosted deployment as required) but it drops the brief's explicit reassurance that *a published version is optional, not required*. Silence reads ambiguously — see Gap 2.

### 1.3 Checkable design/success criteria instead of vague ones

**Feedback:** "Kriteriet «designet er ryddig og behagelig» kan ikke sjekkes. Gjør det mer konkret, f.eks. med krav til kontrast, trykkflater og at registrering fungerer på 360 px bredde."

**Status: preserved and correctly operationalized — the PRD's wording is a near-verbatim match.**
- Brief fix: "Designet er sjekkbart ryddig: kontrast etter WCAG AA, trykkflater på minst 44×44 px, og registrering fungerer uten horisontal scrolling eller overlapp ved 360 px bredde" (`product_brief.md` line 71).
- PRD Cross-Cutting NFRs (§5): "Accessibility: WCAG AA contrast; tap targets at least 44×44px; logging works with no horizontal scrolling or overlap at a 360px viewport width" (`prd.md` line 203).

No gap here.

## 2. Other substantive feedback points — checked against the PRD

Walked the full feedback document (feasibility risk table, "Konklusjon om gjennomførbarhet," "Neste steg," per-criterion table) line by line against the PRD:

- Mock-mode as its own Tier-1 bullet (feasibility "Forslag" #1) → present, FR-16 is explicitly in §4.4 (Tier 1 feature), not deferred. OK.
- Server-side isolation between Demo and Real accounts (difficulty table, "Innlogging") → FR-1 consequences state this explicitly. OK.
- `child_id` from the start (difficulty table, "Datamodell") → FR-2 consequence states every entry carries `child_id`. OK.
- Data minimization against the AI provider (difficulty table, "Sikkerhet og personvern") → PRD §6 Privacy: AI calls "send only what a draft needs — never a name, photo, or date of birth." OK.
- Real data never in source/seed (criterion 7, "Ryddighet i repoet") → PRD §6 Privacy: "Real child data stays out of source code and seed data at all times." OK.
- Overlap and cross-midnight sleep logic testable 100% (table, "Testbarhet") → FR-5 and SM-C1 state 100%, not "mostly." OK.
- AI draft accuracy testable at 8/10 (table, "Testbarhet") → FR-13 and SM-2. OK.
- "Is this normal?" fixed test set never gives judgment (table, "Testbarhet") → PRD §6 Constraints/Safety. OK (present, though only in Constraints, not duplicated in §9 Success Metrics — not a gap, just noting where it lives).
- Optional Tier-2 stretch goal "KI-oppsummering av søvn" (feasibility "Forslag" #2) → correctly listed as Tier 2, not pulled into Tier 1 scope. OK, no over-commitment.

## 3. Gaps found

### Gap 1 — Dec-10 function-freeze / "flawless ~3-minute demo" success criterion dropped

The brief's project-level success criteria include a concrete, checkable item that the PRD's Success Metrics (§9) does not carry forward at all:

> "Nivå 1 er ferdig og polert ved funksjonsstopp rundt 10. desember, og en demo på ca. tre minutter går feilfritt på fiktive data." (`product_brief.md` line 66)

`prd.md` §9 (Primary/Secondary/Counter-metrics) has no equivalent SM for a function-freeze date or a demo-length/demo-reliability criterion. The PRD's §0 only mentions a generic "one-week timeline" and §2.1 a "one-week build window" — neither is the same checkable claim (a specific freeze date, and a demo of a specific length running without failure on fictional data).

**Recommendation:** add a Success Metric (e.g. SM-5) along the lines of "Tier 1 is feature-complete and stable by the function-freeze date, demonstrable in an uninterrupted ~3-minute walkthrough on the Demo Account's fictional data," or fold the date/demo constraint into §0/§8 if SM feels like the wrong location.

### Gap 2 — "Published version is optional, not required" nuance not carried forward

As noted in §1.2 above: the brief explicitly says a published/hosted version is "et tillegg, ikke et krav." The PRD doesn't mention publishing/hosting status at all — it's silent rather than explicit. This is low-risk (silence doesn't contradict the brief), but since the lecturer's whole point was to prevent "published version" from being mistaken for the primary deliverable, an explicit PRD line removes any ambiguity for whoever reads the PRD without the brief open side-by-side (e.g. the architecture or stories pass).

**Recommendation:** add one line to §7 Non-Goals or §9 Success Metrics: "A hosted/published deployment is optional and not required for grading; local run per README is the graded path (SM-4)."

### Gap 3 — AI-provider cost plan not captured as an open question

The feedback's feasibility table flags this explicitly under "Avhengigheter og kostnader": "KI-leverandør er et åpent spørsmål. Velg leverandør tidlig ut fra vilkår og kostnad, og bruk mock-svar i automatiske tester." The brief resolved the *leverandør* half (OpenRouter, chosen) but its own "Åpne spørsmål" section only mentions "hvilken modell... ut fra vilkår for datalagring og trening" — cost/pricing never appears, in the brief or the PRD.

PRD Open Question 1 (§10) reads: "Which specific model on OpenRouter to use, based on its data-retention and training terms — deferred to the architecture phase." This inherits the brief's gap rather than closing it: there is still no open question, NFR, or constraint anywhere in the PRD about budget/cost for the chosen model, even though the lecturer named cost specifically as a feasibility risk alongside the terms question.

**Recommendation:** extend Open Question 1 to also cover cost (e.g. "...based on its data-retention/training terms and per-request cost, including whether a free-tier model can satisfy FR-13–16") — this is the PRD's chance to close a gap the brief's own fix didn't fully address.

### Gap 4 — `.env.example` not named as an explicit deliverable

The feedback's per-criterion table (criterion 6, "README og kjørbarhet") and "Neste steg" both explicitly call for "`.env.example`" alongside mock mode and a local-run plan — not just mock mode alone. The PRD's Local Runnability NFR (§5) and FR-16 (§4.4) fully specify the *behavior* (no key → mock responses, zero network calls) but never name `.env.example` as a required file/deliverable, so the specific artifact the lecturer asked for by name could get lost when this PRD feeds architecture/stories.

**Recommendation:** either add a short bullet under §6 Constraints (Privacy or a new "Runnability" subsection) — "A `.env.example` documenting all required/optional environment variables (incl. `OPENROUTER_API_KEY`) ships in the repo root" — or confirm explicitly that this is deliberately left to the architecture/README deliverable and tracked there, so it isn't silently dropped.

## 4. Not flagged as PRD gaps (handled upstream, or out of scope for a PRD)

- "Nevn gjerne et par eksisterende babylogg-apper" (feedback on "What Makes This Different") — the current `product_brief.md` §"Hva gjør dette annerledes" still speaks only generically about "etablerte babylogg-apper," without naming any. This is an unresolved item in the **brief**, not something a PRD's Vision section would normally carry (competitive differentiation is brief-level, not PRD-level). Flagging here for visibility, but not counted as a PRD gap.
- Automated-test-suite strategy using mock responses in CI (feasibility table, "Avhengigheter og kostnader": "...bruk mock-svar i automatiske tester") — the PRD marks FR consequences "(testable)" extensively and Mock Mode inherently supports this, but there's no explicit CI/test-automation NFR. Judged acceptable to leave for the architecture/stories level rather than the PRD, since PRDs in this workflow don't typically specify test infrastructure.

## 5. Summary

Of the three headline feedback requests, two (mock mode/local runnability, checkable design criteria) are preserved and operationalized well, essentially verbatim in places. The third (local-run-first vs. published version) is directionally honored but drops an explicit reassurance the brief had added. Four gaps were found, two clearly actionable (Gap 1: missing freeze-date/demo success criterion; Gap 3: missing cost open question) and two softer/traceability items (Gap 2: publishing-optional line; Gap 4: `.env.example` as a named deliverable).
