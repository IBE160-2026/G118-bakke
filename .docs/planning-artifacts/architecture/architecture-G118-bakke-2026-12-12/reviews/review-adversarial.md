# Adversarial review: ARCHITECTURE-SPINE.md (Barneloggen)

- **Spine:** `architecture-G118-bakke-2026-12-12/ARCHITECTURE-SPINE.md` (draft, 2026-12-12)
- **Context:** `prds/prd-G118-bakke-2026-12-03/prd.md`, root `DESIGN.md`, sibling reconcile reviews
- **Method:** for each hole, two units one level down (stories) that each obey every AD and convention to the letter, yet produce code that does not fit together. Each hole ends with the smallest rule that would close it. Only holes likely to bite in a one-week solo build with AI-assisted stories are listed. Far-fetched cases (multi-instance rate limits, travel across timezones, NFD input from desktop paste) were dropped.
- **Mode:** read-only. The spine was not edited.

## Verdict

The invariants are sound, but the spine fixes *where* things live much better than *what crosses the seams*. The draft-to-create contract, the meaning of a local `HH:MM`, the overview window and the client side of idempotency are each left open enough that two correct stories will disagree. Five amendments (H1–H5) close the holes most likely to bite. None of them changes the paradigm.

## Top holes

### H1. Draft editor vs manual meal form: there is no shared create contract [high]

**Pair:** story "Manual meal forms (FR-9…FR-11)" vs story "AI draft confirm (FR-13/14)". A third party is the backend story "Meal create schema".

**Both comply:**
- AD-10 says there is a discriminated union and nullable per-type columns, but it never names the per-type fields. It does not say whether the bottle amount is `amount` or `amount_ml`, or whether the subtype is `bottle_subtype` or `subtype`.
- AD-13 says the draft has "per-type fields" and `items[{name, amount, unit}]`, again without names.
- AD-11 says foods are created "inside the meal-create transaction". That implies items carry a name, but nothing forbids a `food_id`.
- AD-4 forbids hand-written types, so each side generates its own types from its own schema without complaint.

**How it breaks:**
- The manual Solids form adds catalog autocomplete and sends `items[{food_id, amount, unit}]`, which is natural because `meal_items` reference `foods`. The draft editor sends `items[{name, …}]`. The backend accepts only one of these.
- The draft schema names the bottle field `amount_ml` while `BottleCreate` names it `amount`. The draft editor then needs a hand-written mapping, and that mapping is where `missing[]` stops lining up with the form fields.
- The 422 `fields` from Pydantic for a discriminated union have locs like `("body", "solids", "items", 0, "amount")`, with the discriminator tag inside the path. `missing[]` uses `items[0].amount`. `errors.ts` and the draft editor highlight different paths, so the server's "this field is missing" lands nowhere on screen.
- Required-ness is unstated. One story makes the bottle `amount_ml` optional ("didn't measure"), and the backend CHECK makes it NOT NULL. The draft confirm then returns 422 on a value the guard correctly left blank.

**Rule (amend AD-10 and AD-13):**
- `meals/schemas.py` defines the field sets once:
  - `BreastfeedingCreate{meal_type, started_at, ended_at? | duration_minutes?, side?}`, with exactly one of `ended_at` and `duration_minutes`.
  - `BottleCreate{meal_type, started_at, bottle_subtype, amount_ml}`. Both `bottle_subtype` and `amount_ml` are required, and `amount_ml` is greater than 0.
  - `SolidsCreate{meal_type, started_at, items[1..]{name, amount?, unit?}}`.
- Items are sent **by `name` only, never by `food_id`**. Catalog autocomplete fills in the name.
- `ai_draft` `MealDraft` uses **the same field names**, with every field optional and `time` (local `HH:MM`) in place of `started_at`.
- The frontend has **one** meal form component in `modules/meals`. The manual path seeds it empty; the draft path seeds it from the draft plus `missing[]`. One `toCreatePayload()` serves both.
- The error handler flattens a 422 loc by dropping `body` and the discriminator tag, then renders it in the `missing[]` syntax (`items[0].amount`). `fields` and `missing[]` are therefore keyed identically.

### H2. Local `HH:MM` to UTC: which day, which half of the clock, and is the future allowed [high]

**Pair:** story "lexicon + guard + MockProvider" vs story "draft editor / `lib/time.ts`". A secondary pair is the OpenRouterProvider story vs the guard story.

**Both comply:**
- AD-13 says `time` is a local `"HH:MM"`. AD-7 says `lib/time.ts` owns "local `HH:MM` ↔ UTC conversion". Neither says which date the `HH:MM` falls on, or how 12-hour speech becomes 24-hour time.
- The AD-13 lexicon lists `halv` as a number and `klokka N` with N from `en` to `tolv`.

**How it breaks:**
- **Day:** at 00:20 the parent types "spiste klokka 23" about the meal 80 minutes ago. The natural `toUtc(today, hhmm)` gives 23:00 *today*, almost 23 hours in the future. A different story resolves it to yesterday. The server has no rule against future instants, so the entry is stored and shows on the wrong day row (AD-7 `dayKey`). For sleep it is worse, because an open sleep at a future start blocks every real start (AD-8).
- **12-hour clock:** "klokka tre" in the afternoon. The real model, which receives the client's local time (AD-15), returns `15:00`. MockProvider reads `tre` = 3 and returns `03:00`. The mock and real providers drift, which AD-13 exists to prevent.
- **"halv elleve" means 10:30** in Norwegian. The real model returns `10:30`. The guard checks "numbers present in the normalized sentence", finds only 0.5 and 11, and **blanks the correct time**. Mock may produce 11:30. This is an everyday phrase, so it will turn up in the SM-2 test sentences.

**Rule (amend AD-13 and AD-7):**
- `lexicon.py` parses clock expressions as units: `klokka/kl. N[.MM]`, `halv N` = (N−1):30, `kvart over N` = N:15, `kvart på N` = (N−1):45. It yields a set of clock readings with both 12-hour halves. The guard accepts `time` only if it equals one of these readings. It does not check bare numbers for `time`.
- Both providers choose the half that is the most recent at or before the client's local time that was sent. The guard enforces that choice, so mock and real give the same answer.
- `lib/time.ts::resolveLocalTime(hhmm, now)` returns the most recent local instant at or before `now`: today if that is not in the future, otherwise yesterday. Draft time and every manual time picker use this one function.
- The backend rejects any `started_at`/`ended_at` later than `server_now + 5 min` with 422 `in_future`, for sleeps and meals alike.

### H3. Overview window: bounds, a frozen `to`, and where the open sleep lives [high]

**Pair:** story "Oversikt / 7-Day Overview (FR-17)" vs story "Søvn screen (live card, 'våken i …')" vs story "overview service". A further pair is the day view vs Oversikt.

**Both comply:**
- AD-25 gives `?from=&to=` with no format, no inclusive/exclusive rule and no anchor.
- AD-25 says `open_sleep` is "returned whatever the window". It does not say whether the open sleep is also in `sleeps[]`.
- The convention sets query keys as `[slice, child_id, …]`.

**How it breaks:**
- **Frozen `to`:** Oversikt computes `to = now()` at mount, so the key is `['overview', id, from, to]`. After the parent logs a meal, the mutation invalidates `overview`, and the refetch reuses the *same* key with the old `to`. The new meal's `started_at` is after `to`, so it never appears. The app looks as though the save failed, and the parent saves again, which makes a duplicate.
- **Inclusive vs exclusive:** the service uses `started_at <= to` while `lib/time.ts` uses `to` = next local midnight. An entry at exactly 00:00 then appears in both the 7-day list and the next day's view, or `dayKey` puts it under a day outside the window.
- **Open sleep duplicated:** the overview service returns every sleep with `started_at` in the window, open ones included, and also returns `open_sleep`. The day band renders the live tile twice. The second tile has `duration_minutes: null`, and `formatDuration(null)` throws or prints "NaN".
- **"våken i …":** this needs the latest `ended_at`, which is usually last night's sleep. If Søvn uses a "today" window, the value is missing every morning. If it uses the 7-day window, the value is still missing after 7 days without a sleep log, which happens with a fresh Real Account.
- Oversikt, Søvn, Mat and the day view each pick their own `from/to`. That gives four cache entries and four refetches per mutation, plus a midnight rollover bug if the app stays open overnight.

**Rule (amend AD-25):**
- `from` is inclusive and `to` is exclusive. Both are UTC instants with a `Z` suffix, and both are produced only by `lib/time.ts::sevenDayWindow(localDate)`: `from` = local midnight of the date 6 days back, and `to` = local midnight of the **next** day, never "now".
- The query key holds the **local anchor date**, as `['overview', child_id, '2026-12-12']`, and it is recomputed when the app gains focus and at local midnight.
- Oversikt, Søvn, Mat and the day view share that single query. The day view filters on the client with `dayKey`.
- `sleeps[]` contains only completed sleeps. `open_sleep` is the only place an open sleep appears.
- The response adds `last_sleep_ended_at` (the latest `ended_at` for the child, whatever the window) for "våken i".

### H4. Idempotent create: the client-side id lifecycle and the order relative to the overlap check [high]

**Pair:** story "Start søvn button / Oversikt primary action" vs story "sleep create service with AD-26". A secondary pair is the "draft Prøv igjen" story vs the meal create service.

**Both comply:**
- AD-26 says the client *may* send a UUID `id`, and an existing id for the same child returns the existing entry (200). It does not say when the client mints the id, when it discards it, where the lookup sits relative to the AD-8 lock and overlap check, or what happens with an id that belongs to another child.

**How it breaks:**
- **Stale id:** the Oversikt component mints the id once with `useMemo(() => uuid())`. The parent taps "Start søvn", which succeeds, then "Emma våknet". Two hours later she taps "Start søvn" again on the same mounted page. The server finds the old *completed* sleep under that id and returns 200. The UI thinks a sleep has started, and nothing new was stored.
- **Retry hits overlap:** the service does lock child → `overlaps()` → idempotency lookup → insert. When the first POST committed but its response was lost, the retry finds an overlap with *itself* and returns 409 `sleep_overlap`. That is exactly the failure AD-26 was written to prevent (see reconcile-design).
- **Edited retry:** the draft save fails on the network, but it actually committed. The parent corrects the amount and taps "Prøv igjen" with the same id. The server returns the old entry with 200, and the correction is silently lost.
- **Other child:** an id that exists under another child (for example after the demo is regenerated with a fixed RNG seed, or a hand-pasted UUID in tests) hits the PK. That raises 23505, which maps to 409 `conflict`. Or, if the lookup omits `child_id`, the service returns another child's entry, which breaks AD-5.
- **PATCH complete is not idempotent:** a "Prøv igjen" on "Emma våknet" after a lost response sends `PATCH ended_at` to a sleep that is already completed. AD-9 forbids that, so the retry errors.

**Rule (amend AD-26 and AD-9):**
- The client mints the id **at the first submit of one user intent**. It keeps the id only for "Prøv igjen" of that unchanged payload, and drops it on success or on any field edit.
- The server performs the idempotency lookup (`WHERE id = :id AND child_id = :child_id`) **before** the AD-8 lock and overlap check. An id that exists under another child returns 409 `conflict` and never the entry.
- `PATCH ended_at` on a completed sleep returns 200 with the entry when the stored value equals the one sent. Otherwise it returns 409 `sleep_already_completed`.

### H5. Demo seed vs the domain rules: constraint crashes and the local day [high, grading path]

**Pair:** story "`seed/demo.py` + `cli reset-demo` (AD-17)" vs stories "sleep overlap constraint (AD-8)", "Food Catalog (AD-11)" and "7-Day Overview (AD-7)".

**Both comply:**
- AD-17 asks for a deterministic generator "relative to now", with a day that has no entries, at least one first-time food in the last 7 days, and no open sleep.
- AD-7 says "the backend never derives a local calendar day", yet the seed is backend code and needs exactly that to make an *empty local day*.
- Nothing says the seed must go through the services.

**How it breaks:**
- The generator bulk-inserts rows for speed. On some runs a nap overlaps the night sleep, because the jitter is relative to `now`, and only the time of day changes between runs. The EXCLUDE constraint then aborts `reset-demo`, `cli start` exits, the backend healthcheck never passes, and the frontend never starts. This happens **only when the grader runs `docker compose up` at certain hours** (for example 23:50, when "tonight's" sleep would end in the future and gets shifted).
- The "empty day" is empty as a UTC day. In Oslo (UTC+1) it shows 23:00–00:59 entries at its edges, so the empty-day state never appears in the demo.
- Foods are inserted with a `name` but a `normalized_name` computed differently from the meals domain (or not computed at all). Demo foods then duplicate the moment a grader logs "Banan" by hand.
- If the night that is in progress is left out (or clamped), the seed may end the last sleep after `now`, which breaks the H2 `in_future` rule and shows a negative "våken i".

**Rule (amend AD-17):**
- `seed/demo.py` is the one documented exception to AD-7. It lays out days in the fixed zone `Europe/Oslo` (zoneinfo), and nothing else in the backend may use it.
- Every generated instant is at or before `now − 1 min`.
- The seed writes through the sleep and meal **services**, or at minimum through `overlaps()` and the shared food normalizer, inside one transaction.
- A unit test runs the generator at fixed `now` values (00:05, 06:00, 23:55, and both DST change days) and checks: no overlap, no open sleep, an empty local day, a first-time food within 7 days, and no future instant.

## Other holes (ranked, briefly)

6. **After-the-fact sleep vs start/complete [high].** AD-9 does not say whether `POST /sleeps` accepts `ended_at`. If the sleep story builds a POST that takes only a start, the design's after-the-fact sleep screen (reconcile-design 06) must POST an open sleep and then PATCH it. An open sleep `[start, ∞)` overlaps every later sleep, so logging yesterday's nap after last night's sleep **always** returns 409. *Rule:* `POST /sleeps` accepts optional `ended_at` and `quality`, and the overlap check runs once on the final interval.
7. **Food name normalization lives in two slices [high].** The guard must match a provider food name against the sentence (AD-13), and meals must normalize on create (AD-11). The paradigm forbids `ai_draft` from importing `meals`, so two normalizers appear. The guard's casefold/prefix matching drifts from the stored `normalized_name`, and inflected forms ("bananen", "havregrøten") are blanked by the guard while the real model returns "banan". *Rule:* a single pure `core/text.py::normalize_name()` (NFC, trim, casefold, collapse whitespace) used by both. The guard accepts a name whose normalized form equals a normalized sentence token span, or such a span with a definite suffix (`-en/-et/-a/-ene`) removed. No other stemming is done.
8. **`INSERT … ON CONFLICT DO NOTHING RETURNING id` returns no row for an existing food [high].** The obvious implementation then inserts a `meal_items.food_id` of NULL or crashes. *Rule:* use `ON CONFLICT (user_id, normalized_name) DO UPDATE SET name = foods.name RETURNING id` (a no-op update), or follow the insert with a select. State this in AD-11.
9. **Breastfeeding timestamp meaning [medium-high].** A parent logs a feed *after* it ends. One form pre-fills `started_at = now` with 15 min, which makes `ended_at` 15 min in the future and trips H2. The draft "ammet et kvarter, ferdig klokka 10" is read as either a start or an end. *Rule:* `started_at` is always the start. When the time is absent for breastfeeding, the client pre-fills `started_at = now − duration`. A draft `time` is always a start time. If a sentence names an end time ("ferdig/sluttet klokka"), the guard puts it in `missing[]` and does not convert it.
10. **The AI draft as a TanStack `useQuery` [medium-high].** With `refetchOnWindowFocus`, the parent edits the draft, switches apps and comes back, and the draft is re-requested and overwrites her edits. It also spends AI budget (AD-20). *Rule:* the draft is a `useMutation`. The response seeds local form state once and is never cached as a query.
11. **Sleep PATCH partial semantics [medium].** If `SleepPatch` has `ended_at: datetime | None = None`, a quality-only PATCH from generated types can send `ended_at: null`, and `model_dump(exclude_none)` vs `exclude_unset` decides whether that nulls or ignores the field. It also leaves open whether quality may be set while the sleep is open (the design's live card has chips). *Rule:* use `exclude_unset`. An explicit `null` for either field returns 422. `quality` is patchable on open and completed sleeps. `ended_at` follows H4.
12. **`first_for_child` vs the catalog's "Ny" [medium].** The overview flags the first item (by `started_at`) per food. The catalog story uses `times_logged == 1` (reconcile-design). A food logged three times this week is "ny" on Monday's row but has no "Ny" badge in the catalog. Ties at the same `started_at`, such as two items of the same food in one meal, are also undefined. *Rule:* one definition. `first_for_child` = the item with the minimum `(started_at, meal_entries.id, meal_items.id)` for that child and food. Catalog "Ny" = `first_logged_at` inside the current 7-day window.
13. **Rounding of durations [medium].** The server rounds `duration_minutes` while the client sums from timestamps for daily totals and ticks the open sleep with `Math.round`. Oversikt and Søvn then show totals that differ by a minute. *Rule:* the server floors to whole minutes, and the client sums `duration_minutes` and never recomputes from timestamps (the live timer floors too).
14. **`status: ok` counts a filled `meal_type` [medium].** Mock echoes the type hint, so almost every sentence is `ok`, never `empty`, and the empty state is unreachable in Mock Mode. When the hint and the sentence disagree ("Flaske" tile, "ammet 10 min"), who wins is undefined. *Rule:* `meal_type` and `time` do not count towards `ok`. The sentence's meal type overrides the hint, and the form switches type with the draft.
15. **The race path of `sleep_overlap` carries no `details.conflict` [low-medium].** The AD-24 global handler maps `23P01` from SQLSTATE and cannot fill in `details.conflict`, which AD-8 promises. `errors.ts` then composes "overlapper med undefined". The same happens with an open conflict (`ended_at: null`). *Rule:* `details.conflict` is optional, and `errors.ts` has wording for it being absent and for an open conflict ("pågår").
16. **Double-tap DELETE [low-medium].** From the overview (FR-18), the second DELETE returns 404 and shows an error banner for a delete that succeeded. *Rule:* DELETE of a missing entry under an owned child returns 204.
17. **Wipe order in `reset-demo` [low].** Without `ON DELETE CASCADE`, wiping the demo user's child fails on `meal_items`/`foods`/`child_photos` foreign keys, and startup aborts as in H5. *Rule:* every child- and user-owned FK cascades, and `reset-demo` deletes the demo user's child and foods in one transaction.

## What held up

- AD-8 (half-open interval, a single `overlaps()`, a row lock, and EXCLUDE as a backstop) leaves no gap between create and complete, apart from H4 and item 6.
- AD-12 with the child-scoped route closes the redaction contradiction that reconcile-prd found.
- AD-5 with `require_owned_child` and repositories that filter by child gives a single isolation choke point, apart from the cross-child id case in H4.

## Count

5 top holes (H1–H5) and 12 others (items 6–17), 17 in total.
