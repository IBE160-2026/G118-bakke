# Arkitektur for Barneloggen

## 2026-12-12 kl. 21:40 — ole-bakke

### Oppgave
Kjøre `bmad-help` for å se hvor prosjektet står, og deretter `bmad-architecture` for Tier 1 av Barneloggen. `architecture/technology.md` (oppsettet fra pytagoras-website-v2) skulle brukes som foretrukket teknologi for MVP-en.

### Plan
- `bmad-help`: planleggingen er ferdig (brief, PRD og Impeccable-design). Arkitektur er neste steg som kreves.
- `bmad-architecture` på Fast path, med spine som eneste leveranse. Coaching-dialogen ble hoppet over, i tråd med brukerens preferanse.
- Inndata: PRD med addendum, PRODUCT.md, DESIGN.md (Dagsrytme) og technology.md. Den forkastede BMad-UX-en ble ignorert.
- Versjoner ble sjekket direkte mot npm, PyPI, endoflife.date og OpenRouters ZDR-endepunktliste.
- Avstemming med tre underagenter (PRD, technology.md, design). Deretter reviewer-gate med tre underagenter (rubrikk, versjonssjekk, adversarial). Funnene ble lagt inn i spinen.
- Spinen: [ARCHITECTURE-SPINE.md](../../.docs/planning-artifacts/architecture/architecture-G118-bakke-2026-12-12/ARCHITECTURE-SPINE.md). Begrunnelsene står i `.memlog.md` i samme mappe, og alle rapportene ligger i `reviews/`.

### Resultat
- Spinen er satt til `status: final` og har 28 beslutninger (AD-1 til AD-28):
  - **Stack:** technology.md trimmet til tre tjenester: Postgres 18, FastAPI på Python 3.14 og Next.js 16.5.1. Caddy er erstattet med Next-rewrites, og Redis, Storage, betaling, e-post og feature-flagg er fjernet.
  - **Søvn:** halvåpne intervaller med én overlappfunksjon, radlås og en `EXCLUDE`-constraint i databasen som ekstra sikring.
  - **AI-utkast:** et tilstandsløst utkast med fast skjema og en deterministisk vakt med bokmål-leksikon. Mock Mode, ZDR-ruting og dataminimering er med.
  - **Felles kontrakter:** create-kontrakten for måltider og overview-kontrakten er felles for alle skjermer, og nye oppføringer kan sendes på nytt uten duplikater.
  - **Sikkerhet:** demo- og ekte konto er skilt gjennom eierskap. Rate-limit går per identitet, ikke per IP, fordi Next-rewrites ikke setter `X-Forwarded-For`.
  - **Miljøer:** `docker compose up` er rettingsveien, og det finnes en egen dev/test-profil.
- Versjonssjekken fant at `npm ci` feiler med TypeScript 6 og openapi-typescript. Løsningen, en `overrides`-linje i `package.json`, ble testet av underagenten og står i spinen.
- `## Stack` i PRODUCT.md er oppdatert.
- Bivirkning: versjonssjekk-agenten tvangsavsluttet alle `node.exe`-prosesser på maskinen da den stoppet testserverne sine.
- Lukket i issues.md: «Kjør `bmad-architecture`» og «Oppdater `## Stack` i PRODUCT.md».
- Oppfølging samme kveld: brukeren bekreftet Railway for den ekte kontoen. AD-28 er nå `[ADOPTED]` med oppsett for backend, frontend og Postgres-template, privat nettverk og `cli backup`. Brukeren satte endelig frist til 2026-12-15, så feature freeze-datoen gjelder ikke lenger.
- Arkitekturmappa og endringen i PRODUCT.md er ukommittert.

### Åpne punkter
- Opprett Railway-kontoen (Hobby, 5 USD i måneden) og prosjektet når backend og frontend har Dockerfiler (AD-28).
- Bekreft OpenRouter-modellen `mistralai/mistral-small-2603` med `cli ai-eval` når koden finnes. Kravet er minst 8 av 10 per måltidstype (SM-2). Alternativ er `google/gemini-3.5-flash-lite`.
- Sett en kredittgrense på 5 USD på OpenRouter-nøkkelen (AD-20).
- Oppgrader Next.js til sikkerhetsoppdateringen i 16.5.x som kommer etter 2026-12-15.
- Design skjermen for å opprette første barn (prosess: utvid Dagsrytme-generatoren med Impeccable) (`barn/ny`) og bildefeltet i barneprofilen med Impeccable (FR-2).
- Sjekk kursets vurderingsrubrikk (PRD åpent spørsmål 4) før epics og stories ferdigstilles.
- Neste steg: `bmad-create-epics-and-stories` i et nytt kontekstvindu, med spinen som inndata.
