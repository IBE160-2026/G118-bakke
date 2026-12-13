---
type: reconcile-review
target: ARCHITECTURE-SPINE.md
against: [PRODUCT.md, DESIGN.md, .impeccable/design.json, ux-designs/impeccable-2026-12-12/dagsrytme/ (21 screens + _generator.py)]
date: 2026-12-12
scope: architecture-relevant gaps only (data, endpoints, routes, token/icon pipeline, product commitments); no visual polish
---

# Reconcile: architecture spine vs design and product authority

## Verdict

**Mostly aligned. Patch before building.** The slices, the tab set (Oversikt / Søvn / Mat / Profil), the login route, the immutability rules, the fallback flow and the no-monetization stance all match the design. Seven gaps would cause rework or unclear builds if left open:

- One is a direct contradiction: the AI guard's "literal number" rule would blank values that the design's own draft screens show as filled.
- Two are contract holes: the 409 overlap payload and the overview read model.
- One is a missing safety property: an idempotent retry after a failed save.
- Three are structural omissions: the route tree, the token source, and pictogram sourcing.

## Screen inventory (from `_generator.py` SCREENS)

| # | Screen / state | Tab | Data / endpoint it needs | Spine covers? |
| --- | --- | --- | --- | --- |
| 01 / 18 | Logg inn, Logg inn feil | none | `POST /auth/login` (401 code), `POST /auth/demo` | Yes |
| 02 | Oversikt, live sleep ("Emma sover nå · siden 13:05", "Emma våknet") | Oversikt | child name, open sleep, today's entries, 7-day rows with totals | Partly (G3) |
| 03 | Oversikt, empty ("Start søvn", empty week card) | Oversikt | the same, empty | Yes |
| 04 / 20 | Dag (back button, "Søvn 10 t 25 min · 9 måltider", entry rows, inline delete confirm), Dag tom ("Søvn" / "Måltid" buttons to add after the fact) | Oversikt | one day's entries and totals, `DELETE`, create with a preset date | Route missing (G2) |
| 05 | Søvn, live card with running duration in Display type, "Våknet kl." preset to now, quality chips, "Tidligere i dag" with editable quality | Søvn | open sleep, `PATCH ended_at + quality`, `PATCH quality` | Partly (G3: duration of an open sleep) |
| 19 | Søvn, awake ("Emma har vært våken i 1 t 10 min", "Legg inn søvn i ettertid", "2 t 10 min søvn" today) | Søvn | last `ended_at` (can be yesterday's night sleep), today's sleeps | Partly (G3) |
| 06 | Legg inn søvn, overlap (banner "Emma sov 09:30–10:15", field error "Må være 09:30 eller tidligere", save disabled) | Søvn | the conflicting interval in the 409 | No (G4) |
| 07 | Nytt måltid, type picker + sentence + "Lag utkast" / "Fyll ut selv i stedet" | Mat | `POST /ai/meal-draft` | Route missing (G2) |
| 11–13 | Manual Amming / Flaske / Fast føde | Mat | `POST /meals` (union) | Route missing (G2) |
| 08 / 14 / 15 | Sjekk utkastet ("Du skrev", dashed missing fields, "Lagre måltid" / "Forkast") | Mat | draft with filled values from number words, per-field and per-item `missing` | Contradiction (G1) |
| 16 | Utkast feilet (info banner, sentence kept, empty manual form) | Mat | `status: fallback` | Yes |
| 17 | Lagring feilet ("Utkastet er tatt vare på", "Prøv igjen") | Mat | a safe retry of `POST /meals` | No (G5) |
| 10 / 21 | Mat ("Siste måltid kl. 12:20 · 2 t 10 min siden", Matkatalog "9 matvarer · nyeste først", "N ganger", "Ny" badge), Mat tom | Mat | last meal, `GET /foods` sorted by `first_logged_at` desc, `times_logged` | Mostly (G3: first-time flag) |
| 09 | Profil (avatar initial, "9 måneder", **Demo** badge, Navn / Fødselsdato / Kallenavn / Kommentar, "Logg ut") | Profil | `GET /auth/me` with `is_demo`, `PATCH /children/{id}`, `POST /auth/logout` | Partly (G3, G7) |

## Gaps and fixes

### G1: The AD-13 guard contradicts the design's draft screens [high]

**Contradiction.** AD-13 says that `guard.py` "blanks any number that does not appear literally in the sentence". The design's reference drafts would fail that rule:

- 08: "en **halv** banan" becomes Banan **½**.
- 14: "i **et kvarter**" becomes Varighet **15 min**.
- 15: "**klokka tre**" becomes Tid **15:00**.

None of these numbers appears literally in its sentence, so a guard written to the letter of AD-13 blanks all three, and the 8/10 accuracy target (SM-2) suffers.

**Related holes:**
- The design shows missing markers per field ("Starttid står ikke i setningen") and per item ("Mengden for havregrøt står ikke i setningen"). AD-13 does not define the format of `missing[]`.
- The draft field `time` is unspecified. "Klokka tre" turns into 15:00 only by reasoning about the client's local time (AD-15 already sends it). The time must then become a UTC instant without the backend deriving a local day (AD-7).

**Fix (amend AD-13):**
- The guard first normalizes the sentence with a fixed bokmål number-word lexicon: en/ett/to…tolv, halv/halvt = 0.5, kvart/kvarter = 15 min, halvtime = 30 min, "klokka/klokken N", and digits with comma decimals. It then matches literally against the normalized tokens. The same lexicon is shared with MockProvider.
- `missing` is a list of field paths: `started_at`, `duration_minutes`, `amount_ml`, `items[i].amount`.
- The draft returns `time` as a local `"HH:MM"` string, or null. The frontend resolves it to UTC in `lib/time.ts`, using the most recent past occurrence.
- Put the three design sentences into the guard unit tests (AD-22) as fixtures that must keep their filled values.

### G2: The frontend route tree covers only the four tabs and login [high]

The spine's tree is `(auth)/logg-inn, (app)/{oversikt,sovn,mat,profil}`. The design also has back-button screens: the day view, after-the-fact sleep entry and overlap, the new-meal flow, the manual forms and the draft. The draft has to survive a save failure (17) and must not auto-submit (AD-12). The frontend module list also lacks auth (login, demo, logout, me).

**Fix (amend Structural Seed):**

```text
app/
  page.tsx                        # redirect → /oversikt or /logg-inn
  (auth)/logg-inn                 # 01, 18
  (app)/layout.tsx                # session guard + current child + tab bar
  (app)/oversikt                  # 02, 03
  (app)/oversikt/[dato]           # 04, 20  (dato = local YYYY-MM-DD; tab = Oversikt)
  (app)/sovn                      # 05, 19
  (app)/sovn/ny?dato=             # after-the-fact sleep, 06 overlap state
  (app)/mat                       # 10, 21
  (app)/mat/ny?type=&dato=        # 07 → draft (08/14/15/16/17) or manual (11–13) as in-page steps
  (app)/profil                    # 09
modules/{identity,children,sleep,meals,ai_draft,overview}/
```

Rule: the sentence → draft → confirm steps live in one client page as React state. They are not separate routes, so the draft and the sentence survive a failed save and "Forkast" is a plain local reset.

### G3: The overview read model is not specified, but four screens depend on it [medium]

The spine names `GET /children/{id}/overview` but gives no response shape. The design needs data the spine does not mention:

- **Open sleep.** The live card's running duration ("1 t 25 min") and "siden 13:05" come from an open sleep. AD-8 says "duration derived on read", which is ambiguous for an open sleep: should the server compute it against server-now, or return null?
- **Time awake** ("våken i 1 t 10 min"). This needs the most recent `ended_at`, which is usually yesterday's night sleep.
- **"Siste måltid … siden"** on Mat.
- **First-time foods.** Day-view rows show "· ny: blåbær" and the catalog shows "Ny". So each meal item needs a flag saying it was the child's first time with that food. AD-11 derives `first_logged_at` only in the foods endpoint.
- **Totals.** Day totals and week-row totals ("11 t 05 søvn · 9 mål"). Per AD-7 these must be computed on the client.
- **Profil.** The Demo badge and "Du er logget inn i demo-kontoen" need `is_demo` on `/auth/me`.

**Fix (add a short read-model note under AD-7, AD-8 and AD-11):**
- The overview returns flat `sleeps[]` and `meals[]` for the UTC window. Each meal item carries `food_id`, `name` and `first_for_child: bool`, computed in the same query (derived, never stored).
- `duration_minutes` is null for an open sleep. The client ticks the running duration from `started_at` with a one-minute timer in `lib/time.ts`.
- Oversikt, Dag, Søvn ("I dag", time awake) and Mat ("siste måltid") all read from this one overview query. No extra list endpoints are needed. If no entry falls inside 7 days, the screen shows its empty state.
- `GET /auth/me` returns `{id, email, is_demo}`.
- The catalog's "Ny" is defined as `times_logged == 1`.

### G4: The 409 `sleep_overlap` carries no conflicting interval [medium]

Screen 06 names the other sleep ("Emma sov 09:30–10:15") and gives a field-level bound ("Må være 09:30 eller tidligere"). The AD-16 envelope is `{code, message, fields?}` and has no room for the conflict.

**Fix (amend AD-8 and AD-16):**
- Add an optional `details` object to the envelope.
- For `sleep_overlap`, return `details: {conflict: {id, started_at, ended_at|null}}` and `fields: {ended_at | started_at}` for the edge that collides.
- The frontend formats the bokmål copy in `errors.ts` from those values. A client pre-check (allowed by AD-3) can disable the save before the request, but the server's payload remains the authority.

### G5: The save-failed retry (17) can create duplicates [medium]

The draft screen keeps the draft and offers "Prøv igjen" after a failed save. If the first `POST /meals` was committed but the response was lost, the retry stores the meal twice. With sleeps, a retry would surface as a false 409 overlap.

**Fix (amend the ID convention):**
- `POST /meals` and `POST /sleeps` accept an optional client-generated UUIDv4 `id`. The frontend creates it when the confirm screen opens and reuses it on retry.
- The server inserts with that `id`. If a row with that `id` already exists for the same `child_id`, it returns 200 or 201 with the existing entry and does not create a duplicate.
- Without an `id`, the server still generates one.

### G6: The token pipeline points at a file that does not hold the tokens [medium]

AD-23 says "tokens from `.impeccable/design.json` declared once in `globals.css @theme`". But `design.json` holds only:

- `colorMeta`: a canonical oklch value, a tonal ramp and a display name per colour.
- `typographyMeta`: purposes only, with no sizes.
- Component HTML and CSS snippets.

It has no radii, spacing or type scale. The actual values (hex colours, the 11-step type ladder, eight radii, five spacings, component sizes) are in the YAML frontmatter of root `DESIGN.md`. The generator holds a third copy.

shadcn components also ship with `shadow-*` utilities and a `.dark` block, which conflicts with DESIGN.md's "no shadows, light only" rules.

**Fix (amend AD-23):**
- **Token source.** Root `DESIGN.md` frontmatter is the token source of truth. `design.json` is reference metadata only.
- **`@theme` contents.** `globals.css` `@theme` declares `--color-*` for all 20 colours, `--radius-*` for the eight radii, `--spacing-*` for the named gaps and `--text-*` for the type ladder.
- **shadcn mapping.** Map the shadcn semantic variables once:

  | shadcn variable | Token |
  | --- | --- |
  | `--background` | lilac-ground |
  | `--card` | surface |
  | `--primary` | navy |
  | `--destructive` | danger |
  | `--border` / `--input` | control-edge |
  | `--ring` | navy |

- **No shadows, light only.** Set `--shadow-*: none` and delete the `.dark` block.
- **Numerals.** Set `font-variant-numeric: tabular-nums` on `body`.
- **Drift check.** Add a tiny Vitest that parses the DESIGN.md frontmatter and asserts that the hex values in `globals.css` match.

### G7: Pictogram sourcing is unstated [low]

The design draws 19 custom line pictograms on a 24-px grid with a 2-px stroke and round caps: moon, drop, bottle, spoon, pen, list, user, plus, check, sun, chev, back, trash, alert, info, mic, x, retry and clock. Their path data is in the `ICONS` table of `_generator.py`. The role marks (drop for amming, bottle, spoon) have no exact match in lucide. shadcn pulls in `lucide-react` anyway, and technology.md lists it, but the spine's Stack table does not.

**Fix:**
- Port `ICONS` verbatim into `frontend/src/components/pictograms.tsx` as the single source for all app pictograms, with `strokeWidth` 2 and `size` 24 by default.
- Add `lucide-react` to the Stack table, scoped to shadcn internals only.
- Record the rule: an app screen never imports a lucide icon directly.

## Smaller items (fold into the patch)

- **No-child state for a Real Account.** FR-2 requires *create* a child. `create-user` makes only a user, and the design has no create-child screen: 03 already shows "Emma". Fix: have `cli create-user --child-name --birth-date` create the child too, or have `(app)/layout` redirect to `/profil` in create mode when `GET /children` is empty. The current child is always `children[0]`, because switching is Tier 2.
- **Photo (FR-2, AD-21) is absent from the design.** Profil shows an initial avatar and no upload control. Either hand the design a follow-up (the avatar shows the photo when one exists, plus a "Bytt bilde" control), or record that AD-21 is built but that the design will add the photo later. Do not drop AD-21 silently, because FR-2 names the photo.
- **06→06 axis vs calendar-day grouping.** FR-17 and AD-7 group by local midnight-to-midnight, but the week row draws a 06→06 axis. An event between 00:00 and 06:00, such as a 03:00 feed, then plots at the right end of its own calendar day's row, after that evening's entries. That reads as the wrong chronology. The spine defers the axis math as presentation, but the grouping key belongs to `lib/time.ts`. Fix: record that the row key stays the calendar date (FR-17), and ask design how to place 00–06 events. One option is to extend the axis to start at 00:00 for a day that has such events, or to start every row at 00:00.
- **Demo seed vs design states.**
  - AD-17 should state that the seed has **no open sleep** at startup. Otherwise UJ "Start søvn" first requires "Emma våknet", and the open sleep keeps growing until grading time.
  - It should include at least one food with `times_logged == 1` inside the window, so that "Ny" and "· ny: X" are visible.
  - It should include one day without events, so that "ingen hendelser" appears.
  - It should use the fictional child name "Emma", born about 9 months before seed time, to match the design copy.
- **Bokmål rendering.**
  - Add `<html lang="nb">`.
  - Put `nb-NO` formatting helpers in `lib/time.ts`, as the single place for "Lørdag 12. desember" with a capitalized weekday, "1 t 25 min", "11 t 05", "2 t 10 min siden" and "9 måneder".
  - The age is derived on the client from `birth_date`.
- **PRODUCT.md `## Stack`** still says "Undecided … update this section once that decision is recorded". When the spine is accepted, replace it with: FastAPI + Postgres 18 backend, Next.js 16 + shadcn/ui + Tailwind v4 frontend, OpenRouter via the backend only with Mock Mode, `docker compose up`, and Railway as an optional bonus.
- **No monetization.** AD-1 already excludes Stripe and Vipps. Nothing to add.
- **Draft `status: empty`** (a question or advice-seeking input) has no screen of its own. Record that it reuses the 16 layout with neutral copy, so the builder does not invent an advice-like message.

## Confirmed aligned (no action)

- **Tabs and routes.** The tab labels and routes match: Oversikt / Søvn / Mat / Profil map to `oversikt / sovn / mat / profil`, and login maps to `logg-inn`.
- **Sleep edits.** Completing a live sleep (05) and editing quality on earlier sleeps (05, 19) fit AD-9's PATCH rules exactly. The hint "Tidspunkter rettes ved å slette og legge inn på nytt" fits AD-9.
- **AI fallback.** The fallback state (16) maps to AD-14 `status: fallback` with HTTP 200, and the copy "Ingenting lagres før du har sjekket utkastet" fits AD-12.
- **Food catalog.** It needs only `GET /children/{id}/foods` with derived `first_logged_at` and `times_logged` (AD-11). The order "nyeste først" is a client sort.
- **Dictation.** "Du kan også diktere med tastaturet" relies on OS dictation only. There is no in-app voice, which is Tier 2, so no endpoint is needed.
- **Font.** Lexend is self-hosted via `@fontsource-variable/lexend`. The latin subset covers æ, ø, å and ½.
