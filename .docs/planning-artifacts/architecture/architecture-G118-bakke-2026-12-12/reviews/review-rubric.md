---
type: rubric-review
target: ARCHITECTURE-SPINE.md (Barneloggen, draft 2026-12-12)
against: good-spine checklist (9 items); PRD prd-G118-bakke-2026-12-03 (FR-1..FR-18); DESIGN.md and the Dagsrytme screens where they show a contract
date: 2026-12-12
mode: read-only (spine not edited)
---

# Rubric review: ARCHITECTURE-SPINE.md

## Verdict

**Solid, but patch it before writing stories.** The spine covers every FR and fixes most of the real divergence points: overlap authority, ownership, confirm-before-save, the error envelope, the overview read model and the generated contract. No critical findings. Six high findings remain:

- Three are missing divergence points: which child is active, the order of the idempotency check against the overlap check, and the dev/test environment.
- One rule does not prevent what it says it prevents: the rate-limit client IP can be spoofed.
- One AD contradicts another: AD-7 against the AD-17 seed.
- One operational dimension is undecided: where the Real Account lives and how its data survives.

## Checklist results

| # | Check | Result |
| --- | --- | --- |
| 1 | Fixes the real divergence points, misses none | **Partly.** Misses: active-child selection (H1), idempotency ordering (H2), dev/test environment (H4), the sleep POST body (M4), the error-code registry (M5), resolving the draft `time` to a date (M7). |
| 2 | Every Rule is enforceable and prevents its divergence | **Mostly.** AD-20 fails (H3). AD-24's backstop cannot deliver AD-8's `details.conflict` (M5). AD-13's guard misses enum fields (M6). |
| 3 | Nothing deferred could let two units diverge | **Mostly.** The week-axis placement deferral (M11) and the deployment deferral (H5) can. The other Deferred items are safe. |
| 4 | Tech plausibly current | **One obvious issue.** Next.js is pinned to "≥ the 2026-12-15 security patch", a date after today (M9). Nothing else looks wrong; a separate reviewer checks the versions. |
| 5 | Covers every PRD FR | **Yes.** FR-1..FR-18 all map to a governing AD. PRD §5 (empty/error states, 360 px, tests) and §6 (safety, privacy) are covered. |
| 6 | Every owned dimension decided, deferred or open, including the operational envelope | **No.** The local grading environment is decided (AD-19). The dev/test environment is missing (H4). The real-use environment and its backups are missing (H5). CI and the deploy trigger are deferred properly. Logging and health are decided. |
| 7 | Over-specification / bloat | **Moderate** (M10). Several ADs carry seed data, styling detail or changelog text that belongs in conventions or story acceptance criteria. |
| 8 | Internal contradictions | AD-7 vs AD-17 (H6). The paradigm text vs `require_owned_child` (M1). AD-1's Supabase pooler reference vs no Supabase (M2). The frontend route table vs the Deferred claim that the create-child route exists (M3). |
| 9 | Mermaid validity | **All four diagrams parse** (flowchart ×3, erDiagram ×1). No reserved-word ids, all subgraphs are closed, and the edge labels are valid. One semantic nit (L9). |

## Findings

### Critical

None.

### High

**H1. The active child is never defined.**
The data model allows several children per user (AD-5, FR-2). Every child-scoped endpoint needs a `child_id`, and query keys are `[slice, child_id, …]`. But the frontend routes (`(app)/oversikt`, `(app)/sovn`, …) carry no `child_id`, and the multi-child UI is deferred. So the `sleep`, `meals`, `ai_draft` and `overview` frontend stories will each decide for themselves which child to use: first in the list, latest created, or a value from localStorage.

*Fix:* add to AD-5: "The active child is the earliest-created child returned by `GET /api/children` (ordered by `created_at`). It is exposed only through `modules/children/hooks.ts::useActiveChild()`. No other module reads `/api/children` to choose a child. With no child, the hook redirects to the create-child route."

**H2. AD-26 idempotency can collide with the overlap check.**
Take a "Prøv igjen" retry of `POST …/sleeps` whose first attempt actually committed. If the overlap check runs first, the retry overlaps the stored entry, which is itself, and returns 409 `sleep_overlap` instead of 200. The EXCLUDE backstop does the same through 23P01. Two more cases are undefined:
- the id already exists under another child or user, which today gives a raw 23505 → 409 `conflict` and shows that the id exists;
- the payload of the retry differs from the stored entry.

*Fix:* add to AD-26: "Under the child lock, and before any validation or overlap check, look up `id`. If it exists for this child, return 200 with the stored entry and ignore the payload. If it exists anywhere else, return 409 `conflict` with no details. Only then run the overlap check and the insert." Add a test case "retry of a committed sleep → 200" to `sleep_overlap_cases`.

**H3. AD-20's client IP is spoofable, so the rule does not prevent brute force or key burn.**
"Reads the first `X-Forwarded-For` hop" takes a value the client controls. A client can send its own `X-Forwarded-For: <random>` on every request, get a fresh bucket each time, and bypass the login and AI limits. AD-20 says it prevents exactly that. The rule also trusts "the compose network only", which does not exist on the Railway bonus path.

*Fix:*
- Do not parse XFF by hand. Run uvicorn with `--proxy-headers --forwarded-allow-ips=<frontend container / compose subnet>` (on Railway, the platform's proxy range) and use `request.client.host`. Uvicorn then resolves the rightmost untrusted hop.
- Check that the Next rewrite proxy really appends `X-Forwarded-For`. If it does not, every client shares one bucket.
- Add an API test: a spoofed leading XFF value must not get a new bucket.

**H4. There is no dev/test environment, and it conflicts with AD-19 and AD-22.**
AD-19 publishes only the frontend port. But:
- AD-22's API tests need a reachable `barneloggen_test` database, and nothing creates it;
- AD-17 mentions a "uvicorn reload" dev mode;
- `next dev` on the host cannot resolve the default `API_INTERNAL_URL=http://backend:8000`.

The first infra story and every test story will each improvise their own setup: host vs container, ports, test DB creation.

*Fix:* extend AD-19 with a dev profile. A `docker-compose.override.yml` (or `compose.dev.yml`) publishes `db:5432` and `backend:8000`, bind-mounts `backend/`, and runs `uvicorn --reload`. A `db/init/01-test-db.sql` creates `barneloggen_test`. Tests read `TEST_DATABASE_URL`. `next dev` uses `API_INTERNAL_URL=http://localhost:8000`. State where pytest and Playwright run: on the host, against the dev profile.

**H5. The real-use environment and data durability are undecided.**
The PRD says the author is the primary user, logs from a phone several times a day, and keeps a Real Account with real child data. The spine decides only the grader's laptop compose (AD-19) and defers deployment as an optional bonus. So nothing says:
- where the Real Account lives;
- how a phone reaches it;
- which `APP_ENV` and `JWT_SECRET` apply there (AD-6's Secure cookie);
- what protects the data from `docker compose down -v`, or from a mistake in `reset-demo` scoping.

This is the operational envelope, and checklist item 6 expects this altitude to own it.

*Fix:* add an AD "Real-use environment", choosing one of two options:
- (a) Railway is where the Real Account lives. Move it out of Deferred: `APP_ENV=production`, a required `JWT_SECRET`, Railway Postgres with its managed backups, `create-user` run once via `railway run`, and `reset-demo` on every deploy, scoped to `is_demo`.
- (b) Local only. Accept that a phone needs LAN access over plain http with `APP_ENV=local`, and add a `cli backup` (pg_dump) convention.

In both cases, add an API test that `reset-demo` leaves a non-demo user's rows untouched.

**H6. AD-7 contradicts AD-17.**
AD-7 says "the backend never derives a local calendar day". AD-17 needs the backend seed to produce "one day with no entries" in the last 7 days, a first-time food inside that window, and realistic night sleeps. All of these are defined in local days and local hours. If the seed is built in UTC, the empty day and the night sleeps land on the wrong local days and hours in the 7-Day Overview, and the grading demo (SM-5) runs on exactly that data.

*Fix:* add an explicit exception to AD-7: "`seed/demo.py` alone generates in a fixed `DEMO_TZ = Europe/Oslo` (zoneinfo). The empty day and the night-sleep times are defined in that zone. No other backend code uses local time."

### Medium (11)

- **M1. The paradigm text conflicts with ownership.** It says "only `overview`" reads another slice. Yet every child-scoped router (`sleep`, `meals`, `ai_draft`, `overview`, `children`) imports `require_owned_child`, and the first diagram draws `AIR → children`. *Fix:* move `require_owned_child` to `core/auth.py`, or state that `children.deps.require_owned_child` is the one allowed cross-slice import.
- **M2. AD-1 has a dangling Supabase reference.** "Schema stays 16-compatible, using Supabase's session pooler" refers to a provider the spine never uses: Deferred names Railway Postgres. *Fix:* drop the Supabase clause, or state the real reason for staying 16-compatible.
- **M3. The create-child route is missing.** AD-5 routes an account with no child to create-child, and Deferred says "the architecture already provides the routes". The Frontend routes convention lists none. *Fix:* add `(app)/barn/ny`, or say explicitly that `(app)/profil` handles create.
- **M4. The sleep write bodies are unspecified.** The design has "Legg inn søvn i ettertid" (screen 06: start, end and quality in one form). AD-9 does not say whether `POST …/sleeps` accepts `ended_at` and `quality`, so a retro entry could become a non-atomic POST + PATCH. The error for a PATCH of `ended_at` when it is already set is also undefined. *Fix:* "POST accepts `started_at`, optional `ended_at`, optional `quality`. PATCH of `ended_at` on a completed sleep returns 409 `sleep_already_completed`."
- **M5. The error-code registry is incomplete, and AD-24 does not match AD-8.** `errors.ts` maps codes to bokmål, but only `validation_error`, `sleep_overlap`, `sleep_end_before_start`, `conflict` and `network_error` are named. Unnamed codes include `not_found`, `unauthorized`, `invalid_credentials`, `rate_limited`, the photo codes and the M4 code. Also, AD-24's 23P01 → `sleep_overlap` backstop cannot supply the `details.conflict` that AD-8 promises. *Fix:* list every code in AD-16. In AD-24, look up the conflicting row before responding, or make `details` optional on the backstop path.
- **M6. The guard ignores enum fields.** AD-13 blanks unstated numbers and foods only. A provider can still fill `bottle_subtype: formula` or `side: left` when the sentence says neither, which goes against FR-15's "never invent". *Fix:* the guard nulls every enum field that has no matching lexicon token (`morsmelk`/`pumpet`, `erstatning`, `venstre`/`høyre`/`begge`) and lists it in `missing[]`.
- **M7. The draft `time` has no date-resolution rule.** `"HH:MM"` has no date. "klokka 23" typed at 00:10 could mean today or yesterday. *Fix:* in AD-13/AD-7, `lib/time.ts::resolveDraftTime(hhmm, now)` returns the most recent past occurrence, and no other code resolves it.
- **M8. The photo limit is ambiguous.** "At most 1 MB": is that the upload or the stored re-encode? Phone photos are usually 3–6 MB. The frontend story (resize on the client?) and the backend story (reject?) will diverge. The transport (multipart) is also unstated. *Fix:* "Multipart upload ≤ 10 MB; the server downsizes to ≤ 1024 px and re-encodes to JPEG ≤ 1 MB; 413 `photo_too_large` above the upload cap."
- **M9. The Next.js pin is dated in the future.** "≥ the 2026-12-15 security patch" is three days after this spine was written, so it cannot be installed or checked today. *Fix:* pin the latest released 16.5.x and add a note to bump when the patch ships.
- **M10. Bloat: implementation detail inside ADs.** Move these to conventions or story acceptance criteria:
  - AD-1's deviation changelog (keep only "exactly three services; not in Tier 1: …");
  - AD-17's seed contents (28 days, first-time food, empty day);
  - AD-19's volume mount path;
  - AD-23's `--shadow-*`, `tabular-nums` and lucide detail (keep "DESIGN.md is the single token source, plus the drift test");
  - AD-24's `expire_on_commit=False` (keep the no-rollback rule and the SQLSTATE mapping);
  - AD-13's lexicon word list;
  - AD-22's viewport size.

  The invariants are what stay. The detail makes the ADs harder to scan and will churn.
- **M11. The week-axis deferral can diverge.** The DESIGN.md 06→06 rule meets calendar-day grouping (AD-7): an entry at 00:00–06:00 is grouped under day D but falls outside D's 06→06 axis. The deferral says only that "DESIGN.md decides". The week row and the day view could then place or regroup such entries differently, or quietly move to 06→06 grouping. *Fix:* decide the rule in `lib/time.ts::axisOffset(dayKey, t)`, for example "pre-06:00 entries are pinned at the left edge of their own calendar day's row", and leave only the visual style to DESIGN.md.

### Low (10)

- **L1.** zod is in the stack but no AD or convention says what it is for (form validation? not API types, per AD-4). State its role or drop it.
- **L2.** `seed/demo.py` writes through every slice, but the paradigm's dependency rule does not mention it as an exception.
- **L3.** The frontend has no cross-slice dependency rule. Overview delete calls `sleep`/`meals` hooks, and `ai_draft` feeds the `meals` form. The backend has such rules; the frontend does not.
- **L4.** The DESIGN.md token-drift test reads a root file that is outside the `frontend/` Docker build context. Say that it runs on the host or in CI only.
- **L5.** Mat "siste måltid" and Søvn "våken i …" read the 7-day overview window. Say what is shown when the last entry is older than the window.
- **L6.** The child's `birth_date` is a `date`, not a `timestamptz`. Note it as outside AD-7's "every timestamp".
- **L7.** AD-13 `declined` vs mixed input ("spiste banan, er det normalt?"). State which wins, and whether the draft is discarded.
- **L8.** AD-15 name replacement: say whether it is case-insensitive and whether it covers the genitive ("Emmas").
- **L9.** In mermaid diagram 1, only `service` points at `core`, while routers also depend on `core/auth` (cookie and session). This is a semantic gap, not a syntax error.
- **L10.** The root route `/` is unspecified (redirect to `/oversikt` or `/logg-inn`).
