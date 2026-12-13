# Epic 1 Context: Sign in, demo and the child's profile

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

A grader clones the repo, runs `docker compose up` with no `.env` and no keys, taps "Prøv demo" and lands in an authenticated Barneloggen with the Dagsrytme look, the tab bar and a fictional demo child. A parent signs in to a Real Account, or creates one in the app (open signup, added 2026-12-13), adds their child, and can view and edit the profile and log out. The epic also lays the walking skeleton every later epic builds on: the three-service stack, the slice layout, the generated API contract, the error envelope, the design tokens and the shared components. Stories 1.1–1.5 are built; Story 1.6 (in-app signup) was added late at the user's request. Final deadline 2026-12-15.

## Stories

- Story 1.1: Run the app with one command
- Story 1.2: Dagsrytme look and shared controls
- Story 1.3: Sign in and one-tap demo
- Story 1.4: Add the first child
- Story 1.5: View and edit the child's profile
- Story 1.6: Create an account in the app

## Requirements & Constraints

- Zero keys, zero paid accounts, zero calls to the AI provider for the full local flow. `docker compose up` with no `.env` is the grading path.
- Demo login is one tap and never reaches a Real Account. Isolation is server-side (ownership checks), not UI hiding.
- Real Accounts can be created two ways: in the app (`/registrer`) and with `cli create-user`. Both must store accounts identically (same email normalisation, same bcrypt). Open signup on the public URL was explicitly accepted by the user.
- Real child data never appears in source or seed data. Demo data is fictional and regenerated on every start.
- API keys never reach the browser.
- Child profile: name, birth date, optional nickname and comment. No photo. The data model allows several children per account; the UI uses one.
- WCAG AA contrast, tap targets at least 44×44 px, no horizontal page scroll at 360 px. All UI copy is sentence-case Norwegian bokmål; code, DB and API use English glossary terms.
- Every feature has a visible empty state and a visible error state. Failed saves keep the user's input and offer "Prøv igjen".

## Technical Decisions

- **Services:** exactly three: `db` (Postgres 18), `backend` (FastAPI, Python 3.14, uv), `frontend` (Next.js App Router, React 19, TypeScript, Tailwind 4, shadcn/ui, TanStack Query). No Caddy, Redis, object storage, email, CSP or feature flags.
- **Single origin:** the browser calls only relative `/api/*`; Next rewrites to `${API_INTERNAL_URL}` (build arg, default `http://backend:8000`). No CORS, no `NEXT_PUBLIC_*`. Server components never fetch API data; all data goes through TanStack Query on the client.
- **Slices:** `identity`, `children` (later `sleep`, `meals`, `ai_draft`, `overview`), each `router → service → repository` with pure rules in `domain.py`. The frontend `src/modules/<slice>/` mirrors them. Create files only when a story needs them.
- **Contract:** Pydantic schemas are the source; `openapi-typescript` generates the committed `schema.d.ts` (`npm run gen:api`), regenerated on every schema change. No hand-written API types; snake_case JSON end to end.
- **Errors:** every non-2xx is `{"error": {"code", "message", "fields"?, "details"?}}` with an English message. Closed code registry: `validation_error, unauthorized, invalid_credentials, not_found, rate_limited, conflict, sleep_overlap, sleep_end_before_start, sleep_already_completed, in_future, internal_error`, plus client-only `network_error`. `lib/errors.ts` maps every code to bokmål. `apiFetch` is the only `fetch` caller; it throws `ApiError(code, details)` and sends a 401 to `/logg-inn`.
- **DB:** async SQLAlchemy + asyncpg, one `AsyncSession` per request, Alembic only (every schema change ships its migration). UUIDv4 ids. SQLSTATE `23505` maps globally to 409 `conflict`.
- **Session:** email + bcrypt password produce an HS256 JWT in the httpOnly cookie `bl_session` (SameSite=Lax, Secure outside `APP_ENV=local`, lifetime `ACCESS_TOKEN_EXPIRE_MINUTES`, default 43 200). Endpoints `/api/auth/{login, logout, demo, me, register}`; `me` returns `id`, `email`, `is_demo`. The demo account is an ordinary user with `is_demo = true`, and `demo` can only ever issue a session for it. The backend refuses to start outside local with an empty or default `JWT_SECRET`.
- **Signup (AD-6 amended 2026-12-13):** `POST /api/auth/register` takes `email` and `password` (at least 8 characters), creates a non-demo user, sets the session cookie like `login` and returns the `me` body. An email already taken after normalisation (demo included) returns 409 `conflict` with a field error on `email`; bad input returns 422 `validation_error` with field paths. It is same-origin only (`require_same_origin`, like the other auth POSTs). `cli create-user` stays. Older statements that there is no registration endpoint or only one CLI-created Real Account are superseded.
- **Rate limits:** in-memory, one backend instance. Login per normalised email plus a global cap; `/api/auth/demo` under a global cap; `register` per client IP plus a global cap; exceeding returns 429 `rate_limited`. Register is the only IP-keyed bucket. The rate-limit rule elsewhere still says "no IP-based limiting" and warns that the Next rewrite adds no `X-Forwarded-For`, so a per-IP key may behave as one shared bucket; the global cap is the dependable limit.
- **Ownership:** child-scoped routes are nested under `/api/children/{child_id}/…` and resolve through `require_owned_child` (404 when not owned). The frontend active child is the earliest-created one from `GET /api/children`, reached only through `useActiveChild()`; an account with no child goes to `/barn/ny`.
- **Config:** pydantic-settings; `.env.example` lists every variable and marks `OPENROUTER_API_KEY` optional (absent means Mock Mode). Startup logs each integration's mode.
- **Compose and dev:** works with no `.env`; healthchecks with `depends_on: service_healthy`; only the frontend port is published. Backend entrypoint `python -m app.cli start` runs migrations, then `reset-demo`, then uvicorn. Dev override publishes db `5432` and backend `8000` and runs `cli dev` with reload; pytest runs on the host against `TEST_DATABASE_URL` (`barneloggen_test`) with per-test rollback; `next dev` uses `API_INTERNAL_URL=http://localhost:8000`.
- **Logging:** only route, status, error code and duration; never bodies, emails, passwords, names or values.
- **Demo seed:** `cli reset-demo` deletes the demo user's children and foods (FK cascade) and regenerates them through services in one transaction, in `DEMO_TZ=Europe/Oslo` with a fixed RNG seed. It never touches Real Accounts, including ones created through signup.

## UX & Interaction Patterns

- Root `DESIGN.md` frontmatter is the only token source. Tokens are declared once in `globals.css` `@theme` with shadcn variables mapped onto them; no shadows, no dark mode, `tabular-nums` on body, Lexend. A token-drift test guards it.
- Rules: role colours only for the four roles; one navy primary per screen; control boundaries in Control Edge `#7d7699`; dashed means provisional only; flat tonal depth; no uppercase or eyebrows.
- Shell: one column, 16 px gutter, 24 px inset. From a 640 px viewport the column centres at up to 640 px, with form content in a centred block of up to 480 px. 70 px tab bar (Oversikt, Søvn, Mat, Profil), hidden on `logg-inn`, `registrer` and `barn/ny`. Visible 2 px navy focus ring on every interactive element.
- Logg inn (screens 01, 18): wordmark, fields, "Logg inn", "Prøv demo", error banner "Feil e-post eller passord", plus a secondary text link "Opprett konto" to `/registrer`.
- Registrer (`/registrer`, not designed; build it from the sign-in screen's components): fields E-post, Passord, "Gjenta passord"; primary "Opprett konto"; link back "Har du konto? Logg inn". Mismatched or short passwords show field errors without a request; a taken email shows its error under E-post; a failed request shows an error banner with "Prøv igjen". Success lands signed in on `/barn/ny`. A signed-in visitor is redirected into the app, as on `/logg-inn`.
- Legg til barnet (screens 22–25): live preview card, always-enabled "Lagre og start", validation on tap, save-error banner and "Prøv igjen", "Feil konto? Logg ut".
- Profil (screen 09): profile card with initial avatar, age in months, Demo badge and demo note, editable fields, "Lagre endringer", "Logg ut" text link. Screen SVGs live in `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/dagsrytme/`.

## Cross-Story Dependencies

- 1.1 provides the stack, error envelope, `apiFetch`, `lib/errors.ts`, config and test harness used by every later story.
- 1.2 provides tokens, pictograms and shared components used by 1.3–1.6 and all later UI.
- 1.3 creates `users`, sessions, the demo user, login rate limits and `require_same_origin`; 1.4 adds `children`, ownership checks, `useActiveChild()` and the demo child; 1.5 edits the child.
- 1.6 builds on 1.3 (user creation shared with `create-user`, cookie issuing, `me` body, rate limiter) and hands off to 1.4's `/barn/ny`. It also updates the README (Story 6.2) to say accounts can be created in the app as well as with `create-user` (the spine's AD-6 already says so since 2026-12-13); the Railway deploy (Story 6.3) inherits open signup on the public URL.
- Epics 2–5 extend the demo seed, the overview endpoint and the `(app)` shell built here; Epic 6 deploys the same Dockerfiles to Railway.
