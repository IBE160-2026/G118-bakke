# Reconciliation: ARCHITECTURE-SPINE.md vs PRD + addendum

- **Spine:** `architecture-G118-bakke-2026-12-12/ARCHITECTURE-SPINE.md` (draft, 2026-12-12)
- **Sources:** `prds/prd-G118-bakke-2026-12-03/prd.md`, `addendum.md`
- **Date:** 2026-12-12
- **Scope:** FR-1…FR-18, §5 NFRs, §6 constraints, §7 non-goals, §9 metrics, §10 open questions, addendum risk table and testing philosophy. Only findings that could let two separately built stories diverge, or that would break a requirement, are listed. Pure UI detail is left out.

## Verdict

**Mostly landed. Amend before stories are written.** Every FR maps to a governing AD, and the hard invariants (overlap authority, confirm-before-save, ownership isolation, Mock Mode, `.env.example`, no keys in the frontend, no real data in seed) are covered. There is one internal contradiction (AD-12 vs AD-15). The §6.1 "is this normal?" guardrail is underspecified. Several quiet requirements (meal timestamp column, Food Catalog semantics, test-set naming, 360px) have no rule yet, so stories could diverge on them.

## Coverage matrix

| Source item | Spine | Status |
| --- | --- | --- |
| FR-1 Sign-in + Demo login, isolation | AD-5, AD-6, AD-17, AD-20 | Landed |
| FR-2 Child profile (create/view/edit, multi-child model) | AD-5, AD-21, routes | Landed |
| FR-3 Start sleep | AD-8, AD-9 | Landed |
| FR-4 Complete open sleep, derived duration | AD-8, AD-9 | Landed (how the client finds the open sleep is unspecified: minor M3) |
| FR-5 Overlap rejection, touching allowed, cross-midnight | AD-8 (half-open, lock, EXCLUDE backstop) | Landed. Test cases not enumerated (G4) |
| FR-6 Sleep quality editable, `not_rated` ≠ `calm` | AD-9 PATCH, enum | Landed (null vs `not_rated` default unspecified: minor M2) |
| FR-7 / FR-12 / FR-18 Delete | AD-9, query invalidation convention | Landed |
| FR-8…FR-10 Meal types and fields | AD-10 | Partial: common meal timestamp column not named (G5) |
| FR-11 Solids + Food Catalog "first logged + how often" | AD-11 | Partial: user vs child scope, source timestamp and zero-count foods are ambiguous (G6) |
| FR-13 Draft for all three types, beside text | AD-13 schema with `meal_type` | Partial: amount type and number-word handling are undefined, so the flagship UJ-1 sentence fails (G3) |
| FR-14 Explicit confirm | AD-12 | Landed |
| FR-15 Never invent; fixed ambiguous test set | AD-13 guard, AD-22 | Partial: the fixed test set is not named or required in the default run (G4) |
| FR-16 Mock Mode, `.env.example`, failure fallback | AD-14, AD-18, AD-19 | Landed |
| FR-16 NFR no name/photo/DOB to AI | AD-15 | Contradicted by AD-12 / route shape (G1) |
| FR-17 Local-day grouping, 7 calendar days incl. today | AD-7 | Landed |
| FR-17 Cross-midnight sleep shown under start day, full duration | AD-7 ("returns a sleep when `started_at` falls inside the window") | Implicit. The grouping key is not stated as a rule (G5) |
| §5 Performance < 10 s | — | Not architecture-level. Note: `AI_TIMEOUT_SECONDS=10` (minor M5) |
| §5 Accessibility, 360px, 44px, WCAG AA | AD-23 → DESIGN.md | Not testable as stated: no 360px check (G4) |
| §5 Correctness 100% / ≥ 8/10 | AD-8, AD-22 `cli ai-eval` | Landed |
| §5 Local runnability, zero keys / network | AD-19, AD-14, AD-23 (self-hosted font) | Landed (compose must not need `.env`: minor M4) |
| §5 Empty and error states | AD-16 | Partial: only server non-2xx is covered. Network/transport failure has no code (minor M1) |
| §5 Test coverage FR-5, FR-15 | AD-22 | Partial (G4) |
| §6.1 No medical advice; fixed schema, no free text | AD-13 | Landed |
| §6.1 "Is this normal?" test set gets a descriptive, non-judgmental answer | AD-13 ("question → empty draft") | Gap (G2) |
| §6.2 Demo/Real isolation | AD-5, AD-6 | Landed |
| §6.2 No real data in code or seed | AD-17 | Landed |
| §6.2 Keys never in frontend | AD-18 | Landed |
| §6.2 / §10.1 Model retention and training terms checked, cost plan | AD-14 (ZDR, `data_collection: deny`), AD-20 credit limit, model `[ASSUMPTION]` | Partial: the check is not recorded and the budget is not set (G7) |
| §7 Non-goals (advice, Q&A, in-place edit, multi-guardian, launch, monetization) | AD-13, AD-9, AD-5, AD-1 | Landed. Nothing contradicts them |
| §9 SM-1…SM-5, SM-C1, SM-C2 | AD-8, AD-12, AD-17, AD-19, AD-22 | Landed |
| §10.2 Stack | Stack table, AD-1 | Closed |
| §10.3 `not_rated` in stats | Deferred | Correctly deferred |
| Addendum risk: calendar → grouped list | FR-17 / Deferred week-axis | Landed |
| Addendum risk: AI safety/unavailability | AD-13, AD-14 | Landed |
| Addendum risk: timezone/midnight (UTC, one date utility, dedicated tests) | AD-7, AD-22 | Partial: cross-midnight and DST cases are not named (G4) |
| Addendum testing philosophy: overlap, AI output validation, guardrail set | AD-22 | Partial: the guardrail set is missing (G2, G4) |
| Addendum: ~4 weeks of fictional seed | AD-17 (~28 days) | Landed |
| Addendum: suggested full-stack TS + hosted auth | Spine chose FastAPI + own auth | Allowed. The addendum defers the choice to architecture. The rationale lives in technology.md and AD-1 |

## Gaps (ordered by impact)

### G1. AD-12 and AD-15 contradict each other on name redaction

AD-15 requires the child's name and nickname to be replaced with "barnet" before the provider call. That needs the child's name. But AD-12 says `ai_draft` imports no repository or DB session, and the route `POST /api/ai/meal-draft` is not child-scoped, so `require_owned_child` (AD-5) never runs. One builder will make the client send the names. Another will import the `children` repository into `ai_draft`, which breaks AD-12 and the dependency diagram. A third will skip redaction.

**Fix.** Amend AD-12, AD-15 and the Routes convention:
- Move the route to `POST /api/children/{child_id}/ai/meal-draft`.
- The router resolves the child through `require_owned_child` and passes `name` and `nickname` to the stateless `ai_draft` service as plain strings. The service still imports no repository.
- Redaction is case-insensitive and also covers simple genitive forms (`Emmas`).
- The rate limit in AD-20 then applies to `/api/children/*/ai/*`. Update that pattern.

### G2. The §6.1 "is this normal?" guardrail has no defined answer and no defined detection

The PRD requires that a fixed set of "is this normal?" questions *always gets a non-judgmental, descriptive answer*. AD-13 only says "a question or advice-seeking input produces an empty draft". With `status: empty`, the frontend cannot tell "I asked a question" from "the parser found nothing", so it cannot show the descriptive non-advice reply. The spine also does not say who detects a question: the deterministic guard, the provider, or both. MockProvider and OpenRouterProvider could therefore behave differently.

**Fix.** Amend AD-13:
- Add `status: declined` (with `ok | empty | declined | fallback`).
- `guard.py` sets `declined` deterministically from a fixed lexicon: a trailing `?`, "er det normalt", "bør", "skal jeg", "hvor mye bør", "er det farlig", and so on. This runs before and regardless of the provider output, so both providers behave the same.
- The frontend shows one fixed bokmål descriptive text for `declined`, owned by `lib/errors.ts` or a copy file. For example: "Barneloggen registrerer bare det du har logget, og gir ingen vurderinger eller råd." Never model-generated text.
- Link to the test set in G4.

### G3. The guard's "literal number" rule conflicts with Norwegian quantity words and with the PRD's own UJ-1 sentence

The flagship sentence "en halv banan og litt havregrøt klokken 10" has amounts written as words ("en halv", "litt"). "Blank any number that does not appear literally" would blank 0.5 for the banana, and "et kvarter" would never become 15 min. Builders will diverge on the amount type (number or string) and on which word forms count as "stated". Time is also undefined when the sentence has none: if the provider fills in "now", the guard blanks it, and the parent has to type a time every time.

**Fix.** Amend AD-13:
- `amount` is a nullable decimal and `unit` a nullable string from a fixed set (`ml`, `g`, `stk`, `ss`, `ts`, `porsjon`, `min`).
- A shared `ai_draft/lexicon.py` maps number words to values (`en/ett=1`, `halv/en halv=0.5`, `to=2`, …, `et kvarter=15 min`, `en halvtime=30 min`). A value counts as literal if it matches either the digits or a lexicon span.
- Vague quantifiers (`litt`, `noe`, `en del`) give `amount=null` and are not invented.
- `time` missing from the sentence gives `time=null` in the draft, and the *frontend* pre-fills the current local time. Both providers follow this.

### G4. The required test sets are not named in AD-22, so "covered" cannot be checked

The PRD and addendum require three fixed sets in the default test run:
- FR-5 overlap cases, including cross-midnight and touching endpoints.
- The FR-15 ambiguous-sentence set ("never a fabricated quantity or food").
- The §6.1 "is this normal?" guardrail set.

The addendum risk table also asks for dedicated cross-midnight date tests. AD-22 only says "pure domain functions are unit-tested", and the only AI-specific test it names is the opt-in `cli ai-eval`. The 360px "no horizontal scrolling" NFR has no check at all.

**Fix.** Amend AD-22. The default `pytest` and `vitest` runs must include:
- `tests/unit/sleep/test_overlap_cases.py`: a table covering touching, contained, straddling, cross-midnight, open-vs-new and complete-into-overlap cases. It runs against both `overlaps()` and the API (for the EXCLUDE backstop).
- `tests/unit/ai_draft/fixtures/ambiguous.yaml` and `is_this_normal.yaml`. These run through `guard` + `MockProvider` and assert no fabricated values and `status=declined`. `cli ai-eval` runs the same files against the real model.
- Vitest cases for `lib/time.ts`: a cross-midnight sleep is grouped under its start day with full duration, the 7-day window crosses a DST change (Europe/Oslo, last Sunday of March and October), and "today" at 23:59 vs 00:01.
- Playwright smoke at a 360×800 viewport that asserts `scrollWidth <= clientWidth` on the logging screens.

### G5. The meal timestamp column and the overview grouping key are not fixed

AD-10 stores breastfeeding as `started_at` + `ended_at`. Bottle and solids have only "a time" (the draft field `time`), and no column is named. The overview window filter (AD-7), the Food Catalog "first logged" (AD-11) and client grouping all depend on a single meal timestamp. Separate stories will pick `time`, `logged_at`, `occurred_at` or `created_at`. For sleep, the rule "group under the local date of `started_at`, with full duration, not clipped at midnight" exists only as an inference from AD-7.

**Fix.**
- Amend AD-10: every meal type has `started_at timestamptz NOT NULL` (the meal time), and `ended_at` is used only for breastfeeding. The draft field `time` maps to `started_at`.
- Amend AD-7: the overview filters both sleeps and meals on `started_at ∈ [from, to)`. `lib/time.ts::dayKey(started_at)` is the only grouping function. A sleep is never split or clipped. An open sleep that started before `from` is returned separately as `open_sleep` (see M3).

### G6. Food Catalog semantics are ambiguous (scope, source timestamp, zero-count)

The PRD defines the Food Catalog *per user*, showing "first logged and how often". AD-11 owns foods per user but computes stats "per child", and the route is `/api/children/{child_id}/foods`. It also does not say:
- whether `first_logged_at` is the meal's time or the row's `created_at` (back-logged meals make these differ),
- whether foods whose meals were all deleted (count 0) are listed.

**Fix.** Amend AD-11:
- Foods are unique per user. The catalog endpoint is child-scoped and computes `first_logged_at = min(meal_entries.started_at)` and `times_logged = count(meal_items)` over that child's meals.
- Foods with `times_logged = 0` are omitted from the response but kept in the table, so their spelling can be reused.

### G7. §10.1 / §6.2 model retention check and budget are not closed

The PRD defers "which model, based on its data-retention and training terms, plus cost/budget plan" to architecture. The spine sets ZDR routing and `data_collection: deny`, but the model is still `[ASSUMPTION]` and the check is not recorded. There is also a silent failure mode: with `zdr: true` and `allow_fallbacks: false`, a model that has no ZDR-compliant endpoint makes *every* call fail and fall back. The app then looks like it works but never drafts. The credit limit amount is not set either.

**Fix.** Amend AD-14 and AD-20:
- Record the check: the date, the fact that `mistralai/mistral-small-2603` has at least one ZDR endpoint on OpenRouter, and the provider's training policy.
- Set a concrete credit cap, for example a USD amount for the course period.
- `GET /api/health` (or `cli ai-eval`) reports `ai_provider: mock | openrouter` and the result of the last provider call, so a permanent fallback is visible.

## Minor / lower-risk findings (fold in when convenient)

- **M1 (AD-16).** The error envelope covers only server non-2xx responses. Add: `lib/api/client.ts` maps fetch rejection, timeout and non-JSON to the synthetic codes `network_error` and `unknown_error`. Mutations are not optimistic, so a failed save never appears saved. This is the PRD §5 "failed save, network error" state.
- **M2 (AD-8 / enum convention).** State `quality NOT NULL DEFAULT 'not_rated'` and never null, so stories do not mix `null` and `not_rated`. The FR-6 rule `not_rated ≠ calm` stays.
- **M3 (AD-8 / routes).** Say how the client finds the current open sleep, for example `GET /api/children/{id}/sleeps?open=true`, or `open_sleep` in the overview response. Today FR-4 ("open the same entry next morning") and the 7-day window filter could disagree for an open sleep older than the window.
- **M4 (AD-19).** Compose must work with no `.env` file: use `env_file` with `required: false` or inline defaults, and default to `APP_ENV=local`. Otherwise the AD-6 JWT check or a missing file breaks the zero-key grading path.
- **M5 (AD-14).** `AI_TIMEOUT_SECONDS=10` alone uses up the SM-1 10-second budget on the UJ-1 path. Consider 5–6 s.
- **M6 (AD-17).** Several graders share one demo account on a deployed instance. That is acceptable, but the spine should say so. Mention it in the README if the Railway bonus is pursued.
