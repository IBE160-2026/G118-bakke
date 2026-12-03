# Addendum to PRD: Barneloggen

This addendum holds technical-how and delivery-philosophy detail from the original brainstorm (`brainstorm-intent.md`). It informs the architecture and epics/stories phases but does not belong in the PRD itself (capabilities, not implementation).

## Risk and fallback table

| Risk | Fallback |
|---|---|
| Calendar layout with overlaps and cross-midnight | Week grid → day view → grouped list. Tier 1 starts directly from the grouped list (the most stable rung) rather than treating it as an emergency-only fallback — see PRD §4.5. |
| AI safety or unavailability | Schema-only output (PRD FR-13–15); Mock Mode when no key is configured (FR-16); on a live-call failure, fall back to an empty manual draft rather than blocking the entry (FR-16). |
| Timezone and midnight bugs | UTC storage, a single shared date utility, dedicated automated tests for cross-midnight logic (PRD §5 Test coverage NFR references this without specifying the mechanism). |

## Delivery and testing philosophy

- Suggested stack: a "boring," familiar, full-stack TypeScript setup with hosted Postgres and hosted auth — chosen to minimize technical risk on a one-week solo timeline, not for its own sake. The actual choice is confirmed in the architecture phase.
- Test only the riskiest logic given the timeline: sleep overlap/cross-midnight (FR-5), AI output validation (FR-15), and a guardrail test set ("is this normal?" must always produce a non-advice reply, per PRD §6 Constraints > Safety); not aiming for exhaustive coverage elsewhere.
- Keep `main` always deployable; an authenticated, empty app with design tokens should exist as early as possible.
- Seed a fictional dataset (~4 weeks for one child) so every Tier 1 screen is demoable well ahead of the freeze, not scrambled together at the last moment.

## Source

`.docs/brainstorming/brainstorm-barneloggen-scope-2026-09-19/brainstorm-intent.md`, reconciled against `prd.md` on 2026-12-03 during the PRD's input-reconciliation finalize step.
