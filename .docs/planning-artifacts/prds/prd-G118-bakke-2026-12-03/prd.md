---
title: Barneloggen
status: final
created: 2026-12-03
updated: 2026-12-14
---

# PRD: Barneloggen

## 0. Document Purpose

This PRD defines Tier 1 (the core, graded scope) of Barneloggen for a solo IBE160 course project, built with AI as a coding assistant on a one-week timeline. It is written for the author as both PM and sole developer, and for the downstream BMad workflows (architecture, epics/stories) that build directly on it. It builds on, and does not duplicate, `product_brief.md` and `addendum.md` at `.docs/planning-artifacts/briefs/brief-G118-bakke-2026-09-19/` — those hold the longer-term vision, the rejected alternatives, and the construction principles that keep Tier 2/3 cheap. Terms are Glossary-anchored; Functional Requirements are grouped by feature and numbered globally (FR-1 … FR-N) for stable downstream reference.

## 1. Vision

Barneloggen is a responsive web app where a parent logs a baby's sleep and meals in seconds, one-handed, and sees the last week of both at a glance. An AI assistant turns a typed or spoken sentence ("Emma spiste en halv banan og litt havregrøt klokken 10") into an AI Draft the parent reviews and confirms — the AI never saves anything unconfirmed, never invents amounts or foods, and never gives medical advice; it only describes what was recorded.

The author is the primary user and test user: a parent of a nine-month-old, logging several times a day, often with one hand free, who wants to see patterns over weeks instead of relying on memory and scattered notes. Testing it daily against a real child, not just a requirements checklist, is itself part of what makes the product credible. The app runs on mobile, tablet, and PC, and ships with a Demo login seeded with fictional data so it can be graded and tested with zero API keys or paid accounts.

Diaper logging, in-place history editing, a dashboard/statistics view, a calendar-grid upgrade, and a custom design system are real, documented parts of the product's near-term roadmap (Tier 2) — deliberately not in this release, so that sleep logging, meal logging, and the AI-assisted draft are finished and solid rather than three things half-done.

## 2. Target User

### 2.1 Jobs To Be Done
- Log a sleep or meal entry in under 10 seconds, one-handed, without unlocking a train of thought about where to tap.
- Describe what happened in one sentence (typed or dictated) instead of filling in several fields by hand — especially useful when a hand is already occupied with the child.
- See last week's sleep and meals in one glance to spot patterns (e.g. new-food introductions clustering oddly, a rough sleep stretch) without digging through notes.
- Trust that the tool never second-guesses them with medical judgement — it only reflects back what was logged.
- (As the builder) have a gradeable, locally runnable deliverable that demonstrates real AI-governed functionality within a one-week build window.

### 2.2 Non-Users (v1)
- Other guardians of the same child — shared, multi-person access is a Tier 3 item, not v1.
- Health professionals as direct users of the app itself (the app may inform a conversation with one, per UJ-3, but is not built for their workflow).
- The general public — no public launch is in scope; that requires its own privacy/medical-device regulatory review (Tier 3).

### 2.3 Key User Journeys

- **UJ-1. The parent logs a meal in seconds, AI fills in the rest.**
  - **Persona + context:** the author, parent of a nine-month-old, one-handed, child just ate.
  - **Entry state:** already logged in on their phone.
  - **Path:** opens the app → taps "new meal" → selects a meal type (or starts describing it directly) → types or dictates, via the phone keyboard's native voice-to-text, a sentence like "Emma spiste en halv banan og litt havregrøt klokken 10" → AI returns an editable AI Draft beside the original text.
  - **Climax:** the parent glances at the AI Draft, sees it's right, taps confirm.
  - **Resolution:** the entry is saved; nothing was saved before confirmation.
  - **Edge case:** the AI misreads an amount or food — the parent corrects the field in the AI Draft before confirming; the AI never invents a value it wasn't given.

- **UJ-2. The parent logs a sleep that crosses midnight, in two steps.**
  - **Persona + context:** same parent, child falls asleep at 22:40.
  - **Entry state:** logged in, app open right after putting the child down.
  - **Path:** starts a sleep entry at 22:40 (end time not yet known) → next morning, opens the same open entry and adds the end time (03:15).
  - **Climax:** duration is computed automatically; sleep quality (calm / restless / not rated) can be set.
  - **Resolution:** the completed entry is stored; it cannot overlap any other sleep entry already logged for this child, including across midnight.
  - **Edge case:** the parent tries to log an interval that overlaps an existing sleep entry — the app blocks it with a clear message; nothing is silently overwritten.

- **UJ-3. The parent checks last week before a pattern conversation (e.g. with a health nurse).**
  - **Persona + context:** same parent, preparing for a routine check-in.
  - **Entry state:** logged in, opens the 7-day overview from the home screen.
  - **Path:** opens the overview → scans sleep and meals for each of the last 7 days, grouped per day in one list.
  - **Climax:** spots a pattern (e.g. solid-food introductions clustering on weekends) without digging through raw history.
  - **Resolution:** closes the app with the pattern in mind; can delete a mis-logged entry directly from this view if one stands out as wrong.

## 3. Glossary

- **Child** — a child profile owned by a user account (name, birth date, optional nickname/comment). Every entry below belongs to exactly one Child via `child_id`.
- **Sleep Entry** — a start time, an optional end time (added later for an open entry), a computed duration once both exist, and a Sleep Quality. No two Sleep Entries for the same Child may have overlapping intervals (touching endpoints allowed); cross-midnight intervals are supported.
- **Sleep Quality** — one of `calm`, `restless`, or `not rated`. `not rated` is never treated as `calm` in any computation or summary.
- **Meal Entry** — a logged feeding event of exactly one Meal Type for a Child.
- **Meal Type** — one of `Breastfeeding`, `Bottle`, or `Solids`. Determines which fields a Meal Entry carries.
- **Bottle Subtype** — for a `Bottle` Meal Entry: `expressed breast milk` or `formula`.
- **Food** — a catalog entry (name) that a `Solids` Meal Entry can reference; created automatically the first time a parent logs it.
- **Food Catalog** — the growing set of Foods for a user, built incrementally as Solids Meal Entries are logged; shows when a Food was first logged and how often it has been logged since.
- **MealItem** — one Food plus an optional amount/unit, attached to a `Solids` Meal Entry; a Solids entry can carry several MealItems.
- **AI Draft** — the structured, editable proposal the AI returns from a parent's typed or dictated sentence, for any Meal Type. Never saved until the parent confirms it; never contains an invented amount or food.
- **Mock Mode** — the app's behavior when no `OPENROUTER_API_KEY` is configured: the AI Draft step returns deterministic mock responses instead of a real model call, so the full entry flow works with no key, no paid account, and no network call to the provider. Mock Mode is a rule-based stand-in, not a language model: full AI functionality needs an OpenRouter API key (clarified 2026-12-14, see SM-4).
- **Demo Account** / **Real Account** — two separate accounts in the one application. The Demo Account is seeded with fictional data and reachable via Demo login; the Real Account holds the author's actual child's data. Server-side access control keeps them apart; Demo login never reaches the Real Account.
- **7-Day Overview** — the single view showing the last 7 days of Sleep Entries and Meal Entries, grouped per day.
- **Tier 1 / Tier 2 / Tier 3** — the three scope levels defined in `product_brief.md`. This PRD specifies Tier 1 only; Tier 2/3 items are named in §8 for traceability but not specified here.

## 4. Features

### 4.1 Authentication and Child Profile
**Description:** A parent signs in (or uses Demo login) and maintains one or more Child profiles. Every Sleep Entry and Meal Entry is scoped to a Child.

**Functional Requirements:**

#### FR-1: Sign-in including Demo login
A parent can sign in to their Real Account, or use a one-tap Demo login into the seeded Demo Account, without needing any API key.

**Consequences (testable):**
- Demo login requires no credentials beyond the single tap and never grants access to any Real Account's data.
- Signing in to a Real Account and signing in via Demo login are server-side isolated; no code path reaches across them.

#### FR-2: Child profile
A parent can create, view, and edit a Child profile (name, birth date, optional nickname/comment). A profile photo is Tier 2 (dropped from Tier 1 on 2026-12-13). Editing the profile is separate from the no-in-place-editing rule for Sleep and Meal Entries (FR-7, FR-12).

**Consequences (testable):**
- Every Sleep Entry and Meal Entry created afterward carries the `child_id` of the Child it was logged against.
- The data model supports more than one Child per account from the start (UJ scope is single-child use; multi-child switching UI is Tier 2).

### 4.2 Sleep Logging
**Description:** A parent logs a Child's sleep as it happens — starting an entry when the child falls asleep, completing it later when the child wakes. Realizes UJ-2.

**Functional Requirements:**

#### FR-3: Start a sleep entry
A parent can start a Sleep Entry for a Child at any time, recording only the start time.

#### FR-4: Complete an open sleep entry
A parent can add the end time to an already-started Sleep Entry at a later time (including the next day). Realizes UJ-2.

**Consequences (testable):**
- Duration is computed automatically once both start and end exist.
- A Sleep Entry with no end time yet is visibly distinguishable from a completed one.

#### FR-5: Reject overlapping sleep
The system rejects any new or completed Sleep Entry whose interval overlaps an existing Sleep Entry for the same Child, including intervals that cross midnight.

**Consequences (testable):**
- Touching endpoints (one entry ends exactly when another starts) are allowed, not rejected.
- 100% of overlap test cases, including cross-midnight cases, are rejected — not "most."
- Rejection shows a clear message; no entry is silently modified or dropped.

#### FR-6: Set sleep quality
A parent can set a Sleep Entry's Sleep Quality to `calm`, `restless`, or `not rated`, and can change it again at any later time — Sleep Quality is the one field exempt from the no-in-place-editing rule in FR-7, since it never touches the overlap-sensitive start/end timestamps.

**Consequences (testable):**
- `not rated` is never computed or displayed as equivalent to `calm` anywhere in the app.

#### FR-7: Delete a sleep entry
A parent can delete a Sleep Entry. Correcting a mistake in the start or end time is done by deleting and re-logging — in-place editing of those timestamps is Tier 2. Sleep Quality (FR-6) is the sole exception and remains editable in place.

### 4.3 Meal Logging
**Description:** A parent logs a Child's feeding as one of three Meal Types, each with its own fields. Food items build a personal Food Catalog over time.

**Functional Requirements:**

#### FR-8: Select a meal type
A parent selects a Meal Type — `Breastfeeding`, `Bottle`, or `Solids` — when logging a Meal Entry.

#### FR-9: Log a breastfeeding entry
A parent can log a `Breastfeeding` Meal Entry with a start time, a duration (or end time), and an optional side (left / right / both).

#### FR-10: Log a bottle entry
A parent can log a `Bottle` Meal Entry with a time, an amount in ml, and a Bottle Subtype (`expressed breast milk` or `formula`).

#### FR-11: Log a solids entry
A parent can log a `Solids` Meal Entry with a time and one or more MealItems, each referencing a Food (with an optional amount/unit).

**Consequences (testable):**
- Logging a Food name not already in the Food Catalog creates it automatically; it does not block the entry or require a separate step.
- The Food Catalog records when each Food was first logged and how many times it has been logged since (first-time-food visibility and frequency are a stated differentiator in the brief).

#### FR-12: Delete a meal entry
A parent can delete a Meal Entry of any type. Correcting a mistake is done by deleting and re-logging — in-place editing is Tier 2.

### 4.4 AI-Assisted Entry
**Description:** For any Meal Type, a parent can describe what happened in one sentence — typed, or dictated via the device keyboard's built-in voice-to-text (no extra engineering required for this, distinct from the dedicated in-app voice input bar planned for Tier 2) — and the AI proposes an AI Draft instead of the parent filling fields by hand. Realizes UJ-1.

**Functional Requirements:**

#### FR-13: Generate a structured draft from natural language
Given a parent's free-text sentence, the system returns an editable AI Draft matching the relevant Meal Type's fields (breastfeeding, bottle, or solids), shown beside the original text.

**Consequences (testable):**
- Works for all three Meal Types, not solids only.
- AI meal drafts are correct, or need at most one correction, in at least 8 of 10 test sentences (per Meal Type, informing the test set).

#### FR-14: Require explicit confirmation before saving
An AI Draft is never saved until the parent explicitly confirms it.

**Consequences (testable):**
- No code path persists an AI Draft without a confirmation action from the parent.

#### FR-15: Never invent data
The AI does not invent an amount, food, or duration that the parent's sentence did not state; an unclear or missing value is left blank in the AI Draft for the parent to fill in.

**Consequences (testable):**
- A fixed test set of ambiguous sentences never produces a fabricated quantity or food name in the AI Draft.

#### FR-16: Mock mode when no API key is configured
When `OPENROUTER_API_KEY` is not set, the system returns deterministic mock responses in place of a real AI call, so the entire entry flow (including Demo login) works with no key, no paid account, and no network call to the AI provider.

**Consequences (testable):**
- A fresh local checkout with no `.env` values for the AI key can still complete UJ-1 end-to-end.
- Mock Mode keeps the flow runnable, but it is not the app's AI functionality: its drafts come from fixed rules and a word list. A draft from the real model (FR-13) needs `OPENROUTER_API_KEY` to be set (clarified 2026-12-14).
- An `.env.example` file at the repo root documents every environment variable the app uses, making it explicit that `OPENROUTER_API_KEY` is optional and that its absence triggers Mock Mode rather than an error.
- If a configured AI call fails or times out (provider error or outage), the system falls back to an empty, manually-fillable AI Draft rather than blocking the entry — a live-call failure never prevents logging.

**Feature-specific NFRs:**
- AI calls go through OpenRouter and send only what a draft needs (no name, photo, or date of birth).

### 4.5 7-Day Overview
**Description:** The home view a parent returns to for a glance at the last week. The grouped-list format is deliberately chosen as Tier 1's starting point, not an emergency fallback: it's the most stable rung of a week-grid → day-view → grouped-list risk ladder considered for the calendar view, given that calendar layout/overlap handling is one of the project's few real risks. Realizes UJ-3.

**Functional Requirements:**

#### FR-17: Show the last 7 days grouped per day
A parent sees Sleep Entries and Meal Entries for the last 7 days, grouped per day, in a single list.

**Consequences (testable):**
- Days are grouped by local calendar date (midnight-to-midnight in the device's timezone) — the 7 most recent calendar days including today.
- A Sleep Entry that crosses midnight appears under the day it started, with its full duration, not split across two days.

#### FR-18: Delete from the overview
A parent can delete a mis-logged Sleep Entry or Meal Entry directly from the 7-Day Overview (same deletion behavior as FR-7/FR-12, surfaced here for convenience).

## 5. Cross-Cutting NFRs

- **Performance:** a parent can complete a Sleep or Meal Entry in under 10 seconds, one-handed, on mobile (SM-1).
- **Accessibility:** WCAG AA contrast; tap targets at least 44×44px; logging works with no horizontal scrolling or overlap at a 360px viewport width.
- **Correctness:** sleep-overlap rejection (FR-5) holds in 100% of test cases, including cross-midnight; AI Draft accuracy (FR-13) holds in ≥8/10 test sentences per Meal Type.
- **Local runnability:** the full core flow, including Demo login and an AI Draft, runs after cloning and following the README, with zero API keys, zero paid accounts, and zero network calls when no AI key is configured (Mock Mode, FR-16). Full AI functionality, a draft from the real model, needs an OpenRouter API key in `.env` (clarified 2026-12-14).
- **Empty and error states:** every feature in §4 defines a visible empty state (e.g. no entries logged yet) and a visible error state (e.g. failed save, network error) — not just the happy path.
- **Test coverage:** sleep-interval correctness (FR-5), including cross-midnight cases, and AI Draft safety (FR-15) are covered by automated tests before Tier 1 is considered complete.

## 6. Constraints and Guardrails

### 6.1 Safety
- Barneloggen never gives medical advice, a diagnosis, or dosage guidance, in any tier. The AI only describes what was recorded.
- The limit is enforced in feature design and AI response handling — a fixed-schema output with no free-text advice path (FR-13–FR-15) — not by a disclaimer alone.
- A fixed test set of "is this normal?"-style questions must always receive a non-judgmental, descriptive answer, never an assessment or recommendation.

### 6.2 Privacy
- One application, two separate accounts: a Demo Account seeded with fictional data, and the author's Real Account holding actual child data. Server-side access control keeps them apart; Demo login can never reach the Real Account (FR-1).
- Real child data stays out of source code and seed data at all times; development and demo both run on fictional data only.
- API keys are never exposed to the frontend.
- AI calls (FR-13) go through OpenRouter and send only what a draft needs — never a name, photo, or date of birth. The specific model's data-retention and training terms are checked in the architecture phase (§10, item 1).

## 7. Non-Goals (Explicit)

- No medical advice, diagnosis, or dosage recommendation, in v1 or any later tier — see §6.1 Safety for how this is enforced.
- No free-text question-and-answer path to the AI about a Child's records in v1 — only the fixed-schema AI Draft (FR-13–16). Open-ended AI Q&A is Tier 3 and needs its own safety review first.
- No in-place editing of an already-saved Sleep Entry or Meal Entry's values in v1 — only start/complete (sleep) and delete-and-re-log (both), with one exception: Sleep Quality (FR-6) can always be changed after save, since it never touches the overlap-sensitive timestamps.
- No shared/multi-guardian access in v1 — one account, one data owner. Tier 3.
- No public launch in v1 — this PRD does not consider regulatory requirements (EU medical-device or privacy rules) for a public release; that review happens, if ever, before any launch outside the course context.
- No monetization, subscription, or feature-gating — Barneloggen is free of this by design, distinguishing it from several established competitor apps named in the brief.

## 8. MVP Scope

### 8.1 In Scope
- Sign-in incl. Demo login; Child profile.
- Sleep logging: start, complete, overlap rejection (incl. cross-midnight), quality, delete.
- Meal logging: all three Meal Types (breastfeeding, bottle, solids incl. Food Catalog), delete.
- AI-assisted entry for all Meal Types, with mandatory confirmation, no invented data, and Mock Mode.
- 7-Day Overview with per-day grouping and delete.
- A consistent UI built on an existing component library (not a from-scratch design system).
- Local runnability per README with zero API keys or paid accounts (Mock Mode); full AI functionality with an OpenRouter API key (clarified 2026-12-14).

### 8.2 Out of Scope for MVP
- Diaper logging — Tier 2. A low-regret cut, not just a time-pressure one: the author's own stated daily-use priority is sleep and meals, not diapers.
- In-place history editing (beyond completing an open sleep entry) — Tier 2.
- Dashboard, simple statistics, and calendar-grid view — collapsed into the 7-Day Overview for v1; richer versions are Tier 2.
- Custom design system — Tier 2 (v1 uses an existing component library instead).
- Multi-child switching UI, growth logging, AI trend summaries, AI quick-add for all entry types, AI food suggestions, food-catalog management page, night mode, PWA, dedicated in-app voice input — Tier 2, in the priority order set in `product_brief.md`.
- Pumping, temperature, medication log, milestones, notes, multiple guardians, data export, free-text AI Q&A, public-launch regulatory review — Tier 3.

## 9. Success Metrics

**Primary**
- **SM-1**: Logging speed — a parent logs a Sleep or Meal Entry in under 10 seconds, one-handed, on mobile. Validates FR-3, FR-8–FR-12.
- **SM-2**: AI Draft accuracy — AI Drafts are correct, or need at most one correction, in ≥8/10 test sentences across all three Meal Types. Validates FR-13–FR-15.

**Secondary**
- **SM-3**: Weekly pattern visibility — the 7-Day Overview shows last week's sleep and meals at a glance, with no digging through raw history needed. Validates FR-17.
- **SM-4**: Grader runnability — the full core flow (incl. Demo login and an AI Draft) runs locally per README with zero API keys or paid accounts. A deployed/published version is a bonus on top of this, not a requirement. Validates FR-16 and the Mock Mode / Demo Account design. Clarified 2026-12-14: with zero keys the AI Draft comes from Mock Mode, which is not AI. To test the app with full AI functionality, the grader creates their own OpenRouter API key, as the assignment states, and the README gives that as the test path. The deployed version is not part of the hand-in.
- **SM-5**: Freeze readiness — Tier 1 is feature-complete and polished by the ~10 December feature freeze, and a roughly three-minute demo runs error-free on fictional/Demo data. Validates §8 MVP Scope as a whole.

**Counter-metrics (do not optimize)**
- **SM-C1**: Overlap rejection must hold at 100% of test cases, not "mostly" — never relax FR-5 for a smoother-feeling UX. Counterbalances SM-1.
- **SM-C2**: AI Draft confirmation must never be auto-approved or skipped to inflate the SM-2 accuracy number — every AI Draft is seen and confirmed by the parent. Counterbalances SM-2.

## 10. Open Questions

1. Which specific model on OpenRouter to use, and the cost/budget plan for calls, based on its data-retention and training terms — deferred to the architecture phase (per `product_brief.md`).
2. Backend/frontend/hosting stack choice — deferred to the architecture phase.
3. How a `not rated` Sleep Quality should be handled once Tier 2 trend/statistics features exist (not relevant to Tier 1, which has no statistics view) — revisit when Tier 2 is scoped.
4. What the course rubric specifically rewards beyond what the lecturer feedback already covered — the author noted this is worth a ~15-minute check (per `addendum.md`) but has not blocked progress on it.

## 11. Assumptions Index

*No open inline `[ASSUMPTION]` tags remain — the meal-type taxonomy, field sets, and AI scope that were initially proposed as assumptions were explicitly confirmed by the author during Discovery and are recorded as decisions in `.memlog.md`, not left as assumptions here.*
