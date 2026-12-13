# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Decided on 2026-12-12 in `.docs/planning-artifacts/architecture/architecture-G118-bakke-2026-12-12/ARCHITECTURE-SPINE.md`, which is the authority for versions.
- **Frontend:** Next.js 16.5 (App Router) with React 19 and TypeScript 6. Styling is Tailwind CSS v4 with shadcn/ui, restyled to the tokens in root `DESIGN.md`. Data fetching uses TanStack Query, and Lexend is self-hosted.
- **Backend:** FastAPI on Python 3.14 with SQLAlchemy 2 (async) and Alembic, running on PostgreSQL 18.
- **AI:** pydantic-ai calls OpenRouter with zero data retention, from the server only. Without a key, the app falls back to Mock Mode.
- **Running and hosting:** `docker compose up` runs it locally with zero keys. Railway is the optional deploy target.

## Users

Primary user and test user: the author, a parent of a nine-month-old baby. They log sleep and meals several times a day, often one-handed and short on time, sometimes at night, and want to see patterns over weeks instead of relying on memory and scattered notes. The wider intended audience is parents and guardians of small children, but v1 serves one account owner. Other guardians, health professionals and the general public are not v1 users.

Jobs:
- Log a sleep or meal entry in under 10 seconds, one-handed, on a phone.
- Describe a meal in one typed or dictated sentence and let the AI fill in the fields.
- See the last 7 days of sleep and meals at a glance, for example before a health-nurse check-in.
- Trust that the tool reflects back only what was logged and never judges or advises.

## Product Purpose

Barneloggen is a responsive web app for logging a baby's sleep and meals quickly and seeing them together over the last week. It is a solo IBE160 (Programming with AI) course project with a feature freeze around 10 December 2026. Success means Tier 1 is finished and polished, a demo of about three minutes runs without errors on Demo data, and the app runs locally per the README with zero API keys or paid accounts.

## Positioning

- Free, with no subscription or locked features. Established baby-log apps (Huckleberry, Baby Tracker, Nara Baby) are moving core features behind paywalls.
- The whole core is sleep and meals, and all the quality goes there. Diapers are a deliberate later addition.
- A Food Catalog shows which foods the child has had, how often, and when each was first introduced.
- The AI is safe by construction. It fills only a fixed schema that the parent confirms, with no free-text path that could drift into advice.
- Tested daily on a real child, not just against a requirements list.

## Operating Context

The app is used on a phone first, with one hand while holding or feeding a child, often tired and at any hour. Tablet and PC are supported. Entries are made as things happen: a sleep entry starts when the child falls asleep and is completed later, sometimes the next morning. The 7-Day Overview is used to look back, for example before a routine health-nurse check-in. The course lecturer grades the project and runs it locally with Demo login.

## Capabilities and Constraints

Tier 1 scope, defined in `.docs/planning-artifacts/prds/prd-G118-bakke-2026-12-03/prd.md`:
- Sign-in, including a one-tap Demo login into a seeded Demo Account. Demo and Real Accounts are isolated server-side.
- An editable Child profile. The data model supports several children, but the UI for switching between them is Tier 2.
- Sleep: start an entry, then complete it later. Duration is computed. Overlapping intervals are rejected in 100% of cases, including across midnight, and touching endpoints are allowed. Sleep Quality is calm, restless or not rated, and "not rated" never counts as calm. Entries can be deleted.
- Meals: Breastfeeding, Bottle or Solids, each with its own fields. A Solids entry has several MealItems and builds the Food Catalog automatically. Entries can be deleted.
- AI-assisted entry for all three Meal Types. A typed or dictated sentence becomes an editable AI Draft, shown beside the original text. Nothing is saved without explicit confirmation, and no invented amounts or foods are added. Mock Mode returns deterministic responses when no `OPENROUTER_API_KEY` is set, and a failed AI call falls back to an empty draft.
- 7-Day Overview: a grouped list per local calendar day. Cross-midnight sleep is shown under the day it started. Entries can be deleted from here.
- No in-place editing of saved entries in v1, except Sleep Quality. Corrections are made by deleting and logging again.
- Every feature needs a visible empty state and a visible error state.

Terminology: the UI is Norwegian (bokmål) only, and the data model uses English glossary terms (PRD §3).

Tier 2, not in v1: diapers, history editing, calendar grid and dashboard, a custom design system, child switching, night mode, PWA, in-app voice input. Tier 3: shared guardians, export, free-text AI Q&A.

## Brand Commitments

- Name: Barneloggen.
- The UI language is Norwegian bokmål only, with no language switcher.
- Barneloggen never gives medical advice, a diagnosis or dosage guidance in any tier, and the AI only describes what was recorded. This is enforced through feature design and a fixed-schema AI output, not a disclaimer alone.
- No monetization, subscription or feature-gating.

## Evidence on Hand

- Product brief, lecturer feedback, PRD and brainstorm in `.docs/`.
- The earlier BMad UX design (`.docs/planning-artifacts/ux-designs/ux-G118-bakke-2026-12-03/`: DESIGN.md, EXPERIENCE.md, mockups) was **discarded by the user on 2026-12-12** in favor of a new design made with Impeccable. Treat it as evidence of past decisions and as an anti-reference for the visual world, not as visual authority. Its interaction findings (for example the accessibility review) may still inform the new work where they follow from the PRD.
- No real user testimonials, usage data or published deployment exist. Do not fabricate any. All demo content must be fictional, and real child data never goes into source code or seed data.

## Product Principles

1. Speed for one hand: every logging flow is built around finishing in under 10 seconds on a phone.
2. The parent decides, and the AI proposes. Nothing reaches storage without the parent seeing and confirming it.
3. Describe, never judge. The product reflects back what was recorded and never assesses the child.
4. Make the core finished and solid, not broad: sleep and meals done well rather than many things half-done.
5. It runs anywhere with nothing: no keys, no paid accounts, fictional data.

## Accessibility & Inclusion

WCAG AA contrast, tap targets at least 44×44 px, and no horizontal scrolling or overlap at 360 px width (PRD §5). The lecturer explicitly asked for checkable basic universal design ("grunnleggende universell utforming"). Use is often one-handed and tired, sometimes in low light.
