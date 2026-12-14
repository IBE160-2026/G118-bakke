# G118 — Louis Vui-Ton-of-Bugs

Gruppeprosjekt i **IBE160 Programmering med KI** ved Høgskolen i Molde, høsten 2026 (15 studiepoeng).

Repoet inneholder gruppens applikasjon, **Barneloggen**, og dokumentasjon av utvikling, testing og kvalitetssikring med KI.

## Medlemmer

- Ole Christian Risa Bakke

## Barneloggen

Barneloggen er en logg for søvn, måltider og bleieskift for et lite barn, laget for mobilen. Du starter og avslutter søvn med ett trykk, logger måltider for hånd eller fra én setning («Emma spiste en halv banan»), logger et bleieskift på fanen «Bleie» med et par trykk, og ser dagen og de siste sju dagene på Oversikt. Frontend er Next.js, backend er FastAPI, og databasen er PostgreSQL. Lokalt kjører alt i Docker med demodata; den ekte, daglige bruken går på Railway (se [Ekte bruk på Railway](#ekte-bruk-på-railway)).

- **KI-en gir aldri medisinske råd.** Den lager bare et utkast av måltidet du beskriver, med det setningen sier og ingenting mer. Er setningen bare et spørsmål, får du ett fast svar: «Barneloggen beskriver bare det du logger, og gir ikke råd.» Har setningen både et måltid og et spørsmål, får du utkastet av måltidet med linjen «Utkastet viser bare måltidet du skrev om.» Utkastet lagres aldri før du har sjekket det og trykket «Lagre måltid».
- **Demodataene er oppdiktet.** Demobarnet «Emma» og de fire ukene med søvn, måltider og bleieskift lages av en generator ved hver oppstart. Ingen ekte barnedata finnes i repoet eller i den lokale stakken.
- **Kontoer.** «Prøv demo» trenger ingen konto. En egen, ekte konto oppretter du i appen: «Opprett konto» under innloggingen fører til `/registrer` (e-post, passord på minst 8 tegn, gjentatt), og etterpå er du logget inn og legger til barnet. Registreringen er åpen for alle som når adressen. Den begrenses til 10 forsøk i timen per IP-adresse (IPv6 per /64) og 50 i timen totalt, i minnet til backend; en omstart av backend nullstiller grensene. IP-adressen leses fra `X-Real-IP`, og ellers fra den siste adressen i `X-Forwarded-For`. Lokalt finnes ingen proxy foran Next, så der deler alle nettlesere én grense, og en klient kan sette overskriftene selv; den totale grensen holder uansett. På Railway setter proxyen `X-Real-IP` til klientens adresse. Grensen ble testet der 13.12.2026: ti forsøk fra samme adresse ble behandlet, og det ellevte ble avvist. Kontoer kan fortsatt lages med `create-user` på kommandolinjen (se [Kommandolinjen](#kommandolinjen)), med de samme reglene.

## For sensor: programvare og API-er

**Kort sagt:** Innleveringen er dette repoet, og appen testes lokalt på din egen maskin. Til det trenger du Git, Docker og din egen API-nøkkel fra OpenRouter, fra en konto med kreditt. Du trenger ikke installere Python, Node.js eller PostgreSQL, for de kjører inne i containerne.

**Nøkkelen må til for å teste hele appen.** «Skriv en setning» sender setningen til en språkmodell gjennom OpenRouter. Uten nøkkel starter appen likevel, men i Mock Mode: da lager faste regler og en ordliste i backend utkastene, uten KI. Mock Mode finnes for de automatiske testene og er ikke appen med full funksjonalitet.

Appen kjører også [på nett](#appen-på-nett-ikke-en-del-av-innleveringen). Det er ikke en del av innleveringen.

### Programvare

| Programvare | Trengs til | Merknad |
| --- | --- | --- |
| Git | Hente koden | Du kan også laste ned koden som ZIP fra GitHub («Code» → «Download ZIP»). Mappen heter da `G118-bakke-main`. |
| Docker med Compose v2 | Bygge og kjøre de tre tjenestene | Docker Desktop på Windows og macOS, eller Docker Engine med Compose-tillegget på Linux. Kommandoen er `docker compose`, med mellomrom. Docker Desktop må være startet før du kjører den. Testet med Docker Compose v5.5.1 på Windows 11 (x86-64), ikke på macOS eller Linux. |
| En nettleser | Bruke appen | Appen er laget for mobil, men virker også på PC. Der er kolonnen inntil 640 px bred. |
| Nettilgang | Bygget og KI-utkastene | Bygget henter `postgres:18`, `python:3.14-slim`, `node:26-alpine` og `ghcr.io/astral-sh/uv:0.13`, og pakkene fra npm og PyPI. Når appen kjører, går hver setning du lager utkast av, til OpenRouter. Ellers kaller appen ingen tjenester utenfor maskinen. |
| Ledig port 3000 | Frontend | Er porten opptatt, velg en annen med `FRONTEND_PORT` i `.env` (se [Fra klone til KI-utkast](#for-sensor-fra-klone-til-ki-utkast)). |

Inne i containerne kjører PostgreSQL 18, Python 3.14 med FastAPI og Node.js 26 med Next.js 16. Versjonene av pakkene er låst i `backend/uv.lock` og `frontend/package-lock.json`.

Bare for å kjøre testene eller utvikle videre trenger du også [uv](https://docs.astral.sh/uv/) (Python 3.14), Node.js 26 med npm og Playwright med Chromium. Se [Utvikling](#utvikling).

### Eksterne API-er

| API | Trengs for sensor? | Brukes til |
| --- | --- | --- |
| [OpenRouter](https://openrouter.ai) | Ja, for full funksjonalitet | KI-utkast av måltider fra én setning, med modellen `mistralai/mistral-small-2603`. Du trenger en OpenRouter-konto med kreditt og en API-nøkkel i `.env`. Uten nøkkel går appen i Mock Mode, uten KI. |

Appen bruker ingen andre eksterne API-er. Skrifttypen (Lexend) følger med i bygget, og appen har ingen analyse eller sporing. Det eneste unntaket er API-dokumentasjonen på `/api/docs`, som henter filene sine fra et CDN (se under).

Nøkkelen lager du under «Keys» på <https://openrouter.ai>, og den settes i fila `.env` i rotmappen. [Fra klone til KI-utkast](#for-sensor-fra-klone-til-ki-utkast) viser stegene. Repoet inneholder ingen nøkkel, og `.env` er i `.gitignore`.

Forespørslene trekkes fra kreditten på OpenRouter-kontoen. Kostnaden er liten: prosjektets egen nøkkel hadde per 14.12.2026 brukt rundt 0,02 USD i alt. Playwright-testene krever Mock Mode og må derfor kjøres uten nøkkelen (se [Testene i én kjøring](#testene-i-én-kjøring)). Se [KI-utkast: OpenRouter og Mock Mode](#ki-utkast-openrouter-og-mock-mode) for hvordan nøkkelen og svarene håndteres.

### Appens eget API

Backend er et REST-API laget med FastAPI. Det nås gjennom frontend under `/api`, både lokalt og på nett:

- <http://localhost:3000/api/docs>: interaktiv dokumentasjon (Swagger UI), der hvert endepunkt kan prøves. Nettleseren henter Swagger UI fra `cdn.jsdelivr.net`, så denne siden trenger nett.
- <http://localhost:3000/api/openapi.json>: OpenAPI-skjemaet.
- På nett: <https://frontend-production-b16ff4c0.up.railway.app/api/docs>.

Innloggingen er en sesjonskapsel (HttpOnly). Logg derfor inn i appen først, for eksempel med «Prøv demo», og åpne `/api/docs` i den samme nettleseren. Da sender «Try it out» kapselen med. `GET /api/children` gir id-en til barnet, som de andre endepunktene trenger.

| Område | Endepunkter |
| --- | --- |
| Helse | `GET /api/health`, som også viser KI-modus og modell |
| Innlogging | `POST /api/auth/login`, `/api/auth/register`, `/api/auth/demo` og `/api/auth/logout`, og `GET /api/auth/me` |
| Barn | `GET` og `POST /api/children`, `GET` og `PATCH /api/children/{child_id}` |
| KI-utkast | `POST …/ai/meal-draft`, som lager et utkast og ikke lagrer noe |
| Søvn | `POST …/sleeps`, `PATCH` og `DELETE …/sleeps/{id}` |
| Måltider | `POST …/meals`, `DELETE …/meals/{id}`, og `GET …/foods` (matkatalogen) |
| Bleier | `POST …/diapers` og `DELETE …/diapers/{id}` |
| Oversikt | `GET …/overview` (dagen og de siste sju dagene) |

`…` står for `/api/children/{child_id}`.

## For sensor: fra klone til KI-utkast

Du trenger Git, Docker og en API-nøkkel fra OpenRouter (se [Programvare og API-er](#for-sensor-programvare-og-api-er)).

1. Lag din egen API-nøkkel under «Keys» på <https://openrouter.ai>. Kontoen må ha kreditt.
2. Hent koden og lag `.env` av eksempelfila:

   ```sh
   git clone https://github.com/IBE160-2026/G118-bakke.git
   cd G118-bakke
   cp .env.example .env
   ```

   I PowerShell er den siste linjen `Copy-Item .env.example .env`.

3. Åpne `.env` i en teksteditor og lim inn nøkkelen rett etter `OPENROUTER_API_KEY=`. De andre linjene kan stå som de er.
4. Start appen:

   ```sh
   docker compose up --build
   ```

Første bygg tar noen minutter (`docker compose up` uten `--build` bygger også første gang, men bruker et gammelt bygg senere). Frontend starter først når backend svarer på helsesjekken. Når loggen viser `✓ Ready` fra `frontend-1`:

1. Åpne <http://localhost:3000/api/health>. Svaret skal være `{"status":"ok","ai_mode":"openrouter","model":"mistralai/mistral-small-2603"}`. Står det `"ai_mode":"mock"`, er nøkkelen ikke lest. Sjekk at `.env` ligger i rotmappen og at nøkkelen står på linjen `OPENROUTER_API_KEY=`, og start på nytt med `docker compose up --build`.
2. Åpne <http://localhost:3000> og trykk **«Prøv demo»**. Du er logget inn som demokontoen og ser Oversikt for Emma.
3. Trykk **«Skriv en setning»**, skriv for eksempel `Emma spiste en halv banan og litt mango`, og trykk **«Lag utkast»**. Modellen lager et utkast med banan ½ og mango, der mengden for mango mangler fordi setningen ikke sier den.
4. Prøv gjerne en setning med annen mat, for eksempel `Emma spiste pannekaker med syltetøy`. Modellen lager et utkast av den også. I Mock Mode gir den samme setningen «Fikk ikke laget utkast nå».

Får du «Fikk ikke laget utkast nå» på alle setninger selv om `/api/health` viser `openrouter`, svarte ikke modellen. Sjekk at OpenRouter-kontoen har kreditt, og se etter linjen `ai draft provider failed` i `docker compose logs backend`.

Denne veien ble prøvd 14.12.2026 fra en ren klone på Windows 11: `.env` kopiert fra `.env.example`, nøkkelen limt inn, og setningene over ga utkastene som er beskrevet.

Stakken har tre tjenester (`db`, `backend`, `frontend`), og bare frontend publiserer en port. API-et nås gjennom den: <http://localhost:3000/api/health> og dokumentasjonen på <http://localhost:3000/api/docs>. Er port 3000 opptatt, sett `FRONTEND_PORT=3100` i `.env`, start på nytt og åpne <http://localhost:3100>.

Stopp med Ctrl+C. `docker compose down -v` sletter containerne og databasen (demodataene lages på nytt ved neste oppstart).

## Demomanus (ca. tre minutter)

Backend kjører `reset-demo` ved hver oppstart. For å starte på nytt uten å starte stakken på nytt: `docker compose exec backend python -m app.cli reset-demo`, og last siden på nytt. Manuset er automatisert i `frontend/tests/e2e/demo-script.spec.ts`, som kjører i Mock Mode (se [Testene i én kjøring](#testene-i-én-kjøring)). Setningen i steg 3 gir det samme utkastet med modellen og i Mock Mode.

1. **Innlogging.** Åpne <http://localhost:3000> og trykk «Prøv demo». Oversikt viser dagsbåndet «I dag» med dagens hendelser som fliser, og de seks dagene før som rader på en klokkeakse.
2. **Søvn.** Gå til fanen «Søvn» og trykk «Start søvn». Kortet «Sover nå» teller minuttene. Velg «Rolig» og trykk «Lagre oppvåkning». Søvnen havner i listen over dagens søvn.
3. **Måltid fra en setning.** Gå til «Oversikt», trykk «Skriv en setning», skriv `Emma spiste en halv banan og litt mango` og trykk «Lag utkast». Utkastet viser «Fast føde · ikke lagret ennå», tiden er nå, banan har ½, og mengden for mango er merket med «?» fordi setningen ikke sier den. Skriv `2 ss` og trykk «Lagre måltid». Måltidet lander som en ny flis i dagsbåndet.
4. **Matkatalog.** Gå til «Mat». Under «Matkatalog» står mango øverst, merket «Ny» og logget «1 gang». Katalogen viser hver matvare med datoen den ble smakt første gang.
5. **Oversikt.** Gå til «Oversikt». Trykk på raden for i går for å se dagen hendelse for hendelse, og gå «Tilbake».
6. **Bleie.** Gå til «Bleie» og trykk «Nytt bleieskift». Velg «Skitten», så «Gul» og «Myk», og trykk «Lagre bleieskift». Kortet «Siste bleie» viser det nye klokkeslettet, og bleien er med i tellingen for i dag.
7. **Slett i dagsvisningen.** Trykk på overskriften «I dag» i dagsbåndet. Den åpner dagens dagsvisning. Trykk søppelbøtta på måltidet du nettopp logget, og bekreft med «Slett». Måltidet er borte fra dagen, fra dagsbåndet og etter at siden lastes på nytt.

Setningen har ingen klokkeslett, så måltidet havner på dagens dato uansett når manuset kjøres, og mango finnes ikke i demodataene, så den vises som ny i katalogen. Siden måltidet slettes til slutt, står bare demosøvnen og bleieskiftet igjen etter manuset.

## For sensor: dokumentasjon av prosessen

Appen er planlagt og bygget med KI-agenter. Sporene etter arbeidet ligger her:

| Hva | Hvor |
| --- | --- |
| Refleksjonsrapport, prompter og skjermbilder | `refleksjon/` |
| Idémyldring | `.docs/brainstorming/` |
| Produktbrief, PRD, arkitektur og epics med stories | `.docs/planning-artifacts/` |
| Spesifikasjoner for storiene, sprintstatus, utsatt arbeid og to retrospektiver | `.docs/implementation-artifacts/` |
| Design: retningen Dagsrytme og skjermene | `DESIGN.md`, `PRODUCT.md` og `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/` |
| Sesjonslogger og listen over åpne punkter | `.logs/ole-bakke/` |
| Instruksene til KI-agentene | `CLAUDE.md`, `.claude/skills/` og `_bmad/` |

Mappene `.docs`, `.logs` og `.claude` begynner med punktum og er skjult i noen filbehandlere. På GitHub vises de.

## Appen på nett (ikke en del av innleveringen)

Barneloggen kjører også på Railway: **<https://frontend-production-b16ff4c0.up.railway.app>**

Appen på nett er ikke en del av innleveringen. Det er der appen brukes til daglig (se [Ekte bruk på Railway](#ekte-bruk-på-railway)). Appen skal testes lokalt, som beskrevet over.

Trykk **«Prøv demo»** for å se den med demodata, uten konto. Nøkkelen til OpenRouter er satt der, så «Skriv en setning» bruker modellen `mistralai/mistral-small-2603`. Demokontoen deles av alle som trykker «Prøv demo», og den lages på nytt ved hver deploy. Du kan også opprette en egen konto med «Opprett konto». Bruk aldri ekte data om et barn i demoen.

## Målt: logging på under 10 sekunder (SM-1)

Suksessmålet SM-1 i PRD-en er at en forelder skal kunne logge en søvn eller et måltid på under 10 sekunder, med én hånd, på mobil. Ole målte tiden med stoppeklokke på telefonen 13.12.2026, med én hånd. Med appen åpen og knappene klare tok en registrering under 10 sekunder. Tiden det tar å låse opp telefonen og åpne appen er ikke med i målingen.

## Bleier: kursendring 13.12.2026

PRD-en flyttet bleielogging til Tier 2 (§8.2) for at søvn, måltider og KI-utkastet skulle bli ferdige og solide først. Idémyldringen hadde bleier i Tier 1. Da epic 1–6 var ferdige og godkjent i retrospektiven 13.12.2026, to dager før fristen, tok Ole bleier inn igjen som epic 7 (FR-19 og FR-20 i `.docs/planning-artifacts/epics.md`).

- **Fanen «Bleie»** viser siste bleieskift og dagens antall, og «Nytt bleieskift» åpner skjemaet: tid, type («Våt», «Skitten» eller «Begge»), farge og konsistens når bleien er skitten, og en valgfri kommentar.
- **Oversikt** viser bleiene som gule fliser i «I dag», som dråper på klokkeaksen i ukeradene, og i dagsvisningen, der et feilført bleieskift kan slettes.
- **Arbeidet gikk på grenen `feature/bleier`.** Den ble merget til `main` først da alle testene var grønne (merge-commit `2d1d2fb`), og grenen ble slettet etterpå. Produksjonsdatabasen ble sikkerhetskopiert før migrasjonen `0005_diapers` ble rullet ut.

## KI-utkast: OpenRouter og Mock Mode

- **OpenRouter** (full funksjonalitet): med `OPENROUTER_API_KEY` satt kaller backend modellen i `OPENROUTER_MODEL` gjennom OpenRouter, med null datalagring hos leverandøren (`zdr`, `data_collection: deny`). Nøkkelen brukes bare på serveren og når aldri nettleseren. Svaret går gjennom en vakt (`backend/app/modules/ai_draft/guard.py`), som fjerner alt setningen ikke sier. Svarer modellen ikke, eller svarer den feil, viser appen «Fikk ikke laget utkast nå» og lar deg fylle ut feltene selv, med setningen din synlig.
- **Mock Mode** (uten nøkkel): uten `OPENROUTER_API_KEY` lager backend utkastene selv, med de samme reglene og den samme ordlista som vakten. Det er ikke KI. Mock Mode kjenner 59 matord (`FOOD_WORDS` i `backend/app/modules/ai_draft/lexicon.py`) og sammensetninger av dem. Annen mat faller bort, og en setning uten kjent mat, som `Emma spiste pannekaker med syltetøy`, gir «Fikk ikke laget utkast nå». Mock Mode er deterministisk, går ikke ut på nettet og koster ingenting, og derfor bruker de automatiske testene den.
- <http://localhost:3000/api/health> viser hvilken modus som kjører: `"ai_mode":"openrouter"` med navnet på modellen, eller `{"status":"ok","ai_mode":"mock","model":null}`.

Standardmodellen `mistralai/mistral-small-2603` besto `ai-eval` 2026-12-13 (Story 6.4): amming 12/12, flaske 12/12, fast føde 11/11, alle uklare setninger og alle spørsmål. Modellen svarer litt ulikt fra kjøring til kjøring, så enkelte verdier kan mangle i et utkast; da fyller du dem inn selv.

## Utvikling

Alle kommandoene kjøres fra rotmappen til repoet. Du trenger Docker, [uv](https://docs.astral.sh/uv/) (Python 3.14) og Node.js 26. Kommandoene er skrevet for bash (på Windows: Git Bash).

Dev-oppsettet bruker tilleggsfila `docker-compose.dev.yml`: databasen publiseres på 5432, backend publiseres på 8000 og kjører `cli dev` med auto-reload av `backend/app`, og Next kjører på verten.

```sh
# Database (5432) og backend med auto-reload (8000)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend

# Frontend på verten, http://localhost:3000 (API_INTERNAL_URL er da http://localhost:8000)
(cd frontend && npm ci && npm run dev)

# Regenerer API-typene (frontend/src/lib/api/schema.d.ts) etter en endring i backend-skjemaene.
# Backend må kjøre; skriptet leser API_INTERNAL_URL, standard http://localhost:8000.
(cd frontend && npm run gen:api)
```

Kjører standardstakken allerede på port 3000, stopp den først (`docker compose down`), eller bruk `npm run dev -- -p 3001`.

Testdatabasen `barneloggen_test` lages av `db/init` bare når databasevolumet er nytt. Har du et eldre volum, kjør `docker compose down -v` én gang (det sletter de lokale demodataene, som uansett lages på nytt).

### Testene i én kjøring

Alle testene kjøres i denne rekkefølgen, fra rotmappen. Pytest trenger databasen på 5432 (dev-oppsettet), mens Playwright tester standardstakken på <http://localhost:3000> i Mock Mode. Stakken startes derfor uten nøkkelen, også når `.env` har en.

```sh
# 1. Backend: hele pytest-pakken mot testdatabasen
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d db backend
(cd backend && uv run pytest)

# 2. Frontend: Vitest (blant annet lib/time.ts og token-drift mot DESIGN.md) og typesjekk
(cd frontend && npm ci && npm test && npm run typecheck)

# 3. Ende-til-ende: standardstakken på :3000 i Mock Mode (vent til den svarer), så Playwright.
#    Den tomme variabelen overstyrer nøkkelen i .env.
OPENROUTER_API_KEY= docker compose up --build -d --wait
(cd frontend && npx playwright install chromium && npm run test:e2e)
```

Pytest bruker `TEST_DATABASE_URL`, standard `postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen_test`. Hver test kjører i en transaksjon som rulles tilbake, og migreringene kjøres én gang per kjøring. Vil du bruke en annen database, sett variabelen i skallet, for eksempel `TEST_DATABASE_URL=postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/min_test uv run pytest` (databasen må finnes; `test_db_smoke` forventer navnet `barneloggen_test`). Én fil: `uv run pytest tests/api/test_foods.py`.

Playwright kjører en røyktest av API-et gjennom frontend, demomanuset over (ved 390 px) og de fire brukerreisene UJ-1 (måltid fra en setning), UJ-2 (søvn, søvn i ettertid over midnatt og en overlapp som avvises), UJ-3 (slett fra dagsvisningen) og UJ-4 (bleieskift fra fanen «Bleie» til sletting i dagsvisningen) ved 360, 390, 640 og 1280 px bredde. Ved 390 px kjører også registreringen («Opprett konto» fra innloggingen til skjermen for å legge til barnet) og et nytt forsøk på å opprette barnet etter et tapt svar, som skal gi ett barn og ikke to. En egen test sjekker at dagsbåndet «I dag» får knappene «tidligere» og «nyere» med mus, og sveipehintet med berøring. Registreringstesten lager en ny ekte konto med en unik e-post hver gang, fordi `reset-demo` aldri sletter ekte kontoer, og sender en unik `X-Forwarded-For` så gjentatte kjøringer ikke treffer grensen per IP. Kontoene forsvinner med `docker compose down -v`. På hver skjerm sjekker testene at siden ikke scroller sidelengs og at alle knapper, lenker, valg og felt er minst 44×44 px, og fra 640 px at kolonnen er sentrert og høyst 640 px bred, med skjemaene på høyst 480 px. Testene krever Mock Mode. Kommandoen over starter derfor stakken med en tom `OPENROUTER_API_KEY`, som overstyrer nøkkelen i `.env`; røyktesten av `/api/health` stopper kjøringen hvis stakken likevel bruker OpenRouter. Start stakken på nytt med `docker compose up --build` etter testene for å få modellen tilbake. Før hver test kjøres `reset-demo` i `backend`-containeren, så demodataene lages på nytt. Rapporten havner i `frontend/playwright-report`. Bare demomanuset: `npm run test:e2e -- --project=demo-script`.

Playwright leser disse variablene fra skallet (ikke fra `.env`):

| Variabel | Standard | Betydning |
| --- | --- | --- |
| `E2E_BASE_URL` | `http://localhost:3000` | Der stakkens frontend svarer. |
| `E2E_COMPOSE_PROJECT` | `barneloggen` | Compose-prosjektet med `backend`, der `reset-demo` kjøres. |
| `E2E_UJ1_CLOCK` | (tom) | `fixed` stiller UJ-1s nettleserklokke til 14:30 i går hele døgnet. Uten den skjer det bare utenfor 10:05–21:50, fordi «klokken 10» i testsetningen ellers betyr kl. 22. |

En egen stakk ved siden av den vanlige, for eksempel på port 3100:

```sh
OPENROUTER_API_KEY= FRONTEND_PORT=3100 docker compose -p bl-e2e up --build -d --wait
(cd frontend && E2E_BASE_URL=http://localhost:3100 E2E_COMPOSE_PROJECT=bl-e2e npm run test:e2e)
docker compose -p bl-e2e down -v --rmi local
```

## Kommandolinjen

Backend har én kommandolinje, `python -m app.cli <kommando>`. På verten kjøres den fra `backend/` med `uv run python -m app.cli …`, og i stakken med `docker compose exec backend python -m app.cli …`. `--help` etter en kommando viser valgene.

| Kommando | Hva den gjør |
| --- | --- |
| `start [--host H] [--port P]` | Kjører migreringene (`alembic upgrade head`), så `reset-demo`, så uvicorn. Dette er containerens startkommando. Standard er `HOST` og `PORT`; Railway bruker `--host ::`. |
| `dev` | Som `start`, men med auto-reload av `backend/app`. Brukes av dev-oppsettet. |
| `reset-demo` | Sletter og lager demokontoens data på nytt: demobarnet Emma og fire uker med søvn, måltider og bleieskift. Ekte kontoer røres aldri. |
| `create-user [--email E] [--password P]` | Lager en ekte konto. Spør etter e-post og passord (minst 8 tegn, to ganger) når valgene mangler. Reglene er de samme som for «Opprett konto» i appen (`/registrer`), som er den vanlige veien; kommandoen finnes fortsatt for drift og testing. |
| `ai-eval [--fixtures MAPPE]` | Måler den ekte modellen på testsetningene i `backend/tests/fixtures` gjennom den samme vakten. Krever `OPENROUTER_API_KEY`. Skriver ut poeng per måltidstype og resultatet for de uklare setningene og spørsmålene, og avslutter med feilkode når en type får under 8 av 10, når en uklar setning eller et spørsmål beholder noe setningen ikke sier, eller når et spørsmål verken avslås eller får spørsmålet ignorert. Verdier modellen utelot, vises som merknader uten å gi feil. Hver kjøring sender minst 66 forespørsler, én om gangen, til OpenRouter (en ugyldig modellrespons gir ett nytt forsøk). |
| `backup [--database-url URL] [--out-dir MAPPE]` | Tar en `pg_dump` av Railway-databasen til en fil utenfor repoet. URL-en leses fra `DATABASE_PUBLIC_URL` i skallet. Se [Backup](#7-backup). |

## Miljøvariabler

For full funksjonalitet kopierer du `.env.example` til `.env` og setter `OPENROUTER_API_KEY`. Alle de andre variablene har en lokal standardverdi, så `docker compose up` starter også uten `.env`, men da i Mock Mode. Commit aldri `.env`. Backend på verten (dev, pytest og kommandolinjen) leser `.env` i rotmappen. Compose leser den samme fila, men sender bare videre det `docker-compose.yml` ber om: `APP_ENV`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `OPENROUTER_*`, `AI_TIMEOUT_SECONDS`, `DEMO_TZ`, `POSTGRES_*` (som compose også bygger containerens `DATABASE_URL` av), `API_INTERNAL_URL` (bare ved bygg) og `FRONTEND_PORT`. Etter en endring: `docker compose up --build`.

| Variabel | Standard | Betydning |
| --- | --- | --- |
| `APP_ENV` | `local` | `local` eller `production`. Utenfor `local` må `JWT_SECRET` være satt, og sesjonskapselen blir `Secure`. |
| `JWT_SECRET` | en offentlig verdi for lokal bruk | Nøkkelen som signerer sesjonen (HS256). Utenfor `local`: minst 32 byte og ikke standardverdien, ellers nekter backend å starte. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `43200` | Hvor lenge en innlogging varer (30 dager). |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `barneloggen` | Brukeren, passordet og databasen til `db`-tjenesten. Compose bygger backendens `DATABASE_URL` av dem. |
| `DATABASE_URL` | `postgresql+asyncpg://barneloggen:barneloggen@localhost:5432/barneloggen` | Databasen backend bruker når den kjører på verten. `postgres://` og `postgresql://` skrives om til `postgresql+asyncpg://`. |
| `TEST_DATABASE_URL` | `…/barneloggen_test` | Databasen pytest bruker. |
| `DATABASE_PUBLIC_URL` | (ingen) | Bare for `backup`, og bare i skallet, aldri i `.env`: den offentlige adressen til Railway-databasen. |
| `OPENROUTER_API_KEY` | (tom) | Nøkkelen fra OpenRouter. Den trengs for KI-utkast fra modellen. Tom gir Mock Mode, uten KI. |
| `OPENROUTER_MODEL` | `mistralai/mistral-small-2603` | Modellen OpenRouter kaller. |
| `AI_TIMEOUT_SECONDS` | `10` | Hvor lenge backend venter på modellen før den gir deg skjemaet i stedet. |
| `DEMO_TZ` | `Europe/Oslo` | Tidssonen demodataene lages i. |
| `HOST`, `PORT` | `0.0.0.0`, `8000` | Adressen og porten backend lytter på (i compose alltid disse). |
| `API_INTERNAL_URL` | `http://backend:8000` i compose, `http://localhost:8000` under `npm run dev` | Der Next sender `/api/*`. Bestemmes når frontend bygges (build-argument), og brukes også av `npm run gen:api`. |
| `FRONTEND_PORT` | `3000` | Porten frontend publiseres på i compose. |

## Ekte bruk på Railway

Denne delen handler om driften av appen på nett. Den er ikke en del av innleveringen.

Ekte barnedata ligger bare på Railway. Den lokale compose-stakken har bare demodata, og den brukes også til sensur, så ekte data skal aldri dit. Railway bygger begge tjenestene fra Dockerfilene i repoet. Den ekte instansen rulles ut med `railway up` fra maskinen (se under), ikke automatisk ved push til `main`. Det finnes ingen CI, så kjør testene lokalt før hver utrulling.

### Uten GitHub-tilgang: Railway CLI

Ligger repoet i en GitHub-organisasjon der du ikke er administrator, kan ikke Railway kobles til det. Da laster CLI-en opp koden fra maskinen din i stedet. Det er slik den ekte instansen er satt opp. Railway deployer da ikke ved push: kjør `railway up` for tjenesten du har endret.

```powershell
npm install -g --allow-scripts=@railway/cli @railway/cli
railway login
railway link --project <prosjektnavn>          # prosjektet med Postgres

# Én gang: tjenestene og variablene (se tabellene under). JWT_SECRET sendes inn via stdin, så den aldri vises:
railway add --service backend --variables 'APP_ENV=production' --variables 'DATABASE_URL=${{Postgres.DATABASE_URL}}' --variables 'PORT=8000'
python -c "import secrets; print(secrets.token_urlsafe(48), end='')" | railway variable set JWT_SECRET --stdin --service backend --skip-deploys
railway add --service frontend --variables 'API_INTERNAL_URL=http://backend.railway.internal:8000' --variables 'PORT=3000'

# Hver deploy (fra rota av repoet). railway.toml i mappa gir startkommando og helsesjekk:
railway up backend --path-as-root --service backend --ci
railway up frontend --path-as-root --service frontend --ci

# Én gang: offentlig adresse for frontend
railway domain --service frontend --port 3000
```

`railway up` følger `.gitignore`, så `.env` blir aldri lastet opp. Deploy backend før frontend når begge er endret.

Del 1–4 under viser oppsettet i Railways dashbord når GitHub er koblet til. Den ekte instansen bruker CLI-veien over, med de samme variablene. Del 5–8 gjelder uansett.

### 1. Prosjektet

1. Lag et nytt prosjekt i Railway og legg til en **PostgreSQL**-database. Tjenesten skal hete `Postgres`, for variablene under refererer til det navnet.
2. Legg til to tjenester fra dette GitHub-repoet og kall dem `backend` og `frontend`. Navnet `backend` gir den private adressen `backend.railway.internal`.
3. Begge tjenestene følger grenen `main`.

### 2. Tjenesten `backend`

| Innstilling | Verdi |
| --- | --- |
| Root Directory | `/backend` |
| Config file path | `/backend/railway.toml` |
| Builder | Dockerfile |
| Watch Paths | `/backend/**` |
| Custom Start Command | `python -m app.cli start --host ::` |
| Healthcheck Path | `/api/health` |
| Restart Policy | On Failure |
| Offentlig domene | Nei. Backend nås bare fra frontend over det private nettet. |

Config-filen følger ikke Root Directory, så stien må settes. Railway merker config-as-code som utgående (eldre tjenester støttes til 2027-01-01). Sett derfor også verdiene i tabellen i dashbordet. `--host ::` åpner én socket som tar imot både IPv6 (det private nettet, `backend.railway.internal`) og IPv4 (helsesjekken og nyere miljøer), så startkommandoen er den samme i alle Railway-miljøer. Blir helsesjekken aldri grønn ved første deploy, se i deploy-loggen.

Variabler:

| Variabel | Verdi |
| --- | --- |
| `APP_ENV` | `production` |
| `JWT_SECRET` | En ny, hemmelig verdi på minst 32 byte. Lag den med `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Backend nekter å starte med standardverdien eller en for kort verdi. |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}`. Skjemaet skrives om til `postgresql+asyncpg` automatisk. |
| `PORT` | `8000` |
| `OPENROUTER_API_KEY` | Valgfri. Uten nøkkel kjører KI-utkastene i Mock Mode. |
| `OPENROUTER_MODEL` | Valgfri. Standard står i `.env.example`. |

Med `APP_ENV=production` blir sesjonskapselen `Secure`. Hver deploy kjører migreringene og `reset-demo`, som bare rører demokontoen.

### 3. Tjenesten `frontend`

| Innstilling | Verdi |
| --- | --- |
| Root Directory | `/frontend` |
| Config file path | `/frontend/railway.toml` |
| Builder | Dockerfile |
| Watch Paths | `/frontend/**` |
| Healthcheck Path | `/api/health` |
| Restart Policy | On Failure |
| Offentlig domene | Ja. Generate Domain, målport `3000`. |

Variabler:

| Variabel | Verdi |
| --- | --- |
| `API_INTERNAL_URL` | `http://backend.railway.internal:8000` |
| `PORT` | `3000` |

`API_INTERNAL_URL` brukes når Next bygger, fordi `/api`-omskrivingen bestemmes ved `next build`. Railway sender variabelen inn som build-argument fordi Dockerfilen deklarerer `ARG API_INTERNAL_URL`. Endrer du den, må frontend bygges på nytt. Helsesjekken går gjennom omskrivingen til backend, så en feil verdi stopper deployen i stedet for å gi en side som ikke virker.

### 4. Første deploy

1. Deploy `backend` først og vent til helsesjekken er grønn. Loggen skal vise `app_env=production`.
2. Deploy `frontend`.
3. Åpne `https://<domenet>/api/health`. Svaret skal være `{"status":"ok",...}`.

Med GitHub koblet til deployer hver tjeneste seg selv senere, når en push til `main` endrer filer under dens mappe. Med CLI-en kjører du `railway up` selv.

### 5. Den ekte kontoen

Åpne `https://<domenet>`, trykk «Opprett konto» under innloggingen og registrer deg med e-post og passord (minst 8 tegn). Du er da logget inn og kommer rett til skjermen for å legge til barnet. Merk at registreringen er åpen for alle som kjenner adressen.

Kontoen kan også lages med `create-user`, inne i backend-containeren:

```sh
railway link                      # én gang: velg prosjektet
railway ssh --service backend
python -m app.cli create-user     # spør etter e-post og passord (minst 8 tegn)
exit
```

### 6. Sjekk på telefonen

- Logg inn med den ekte kontoen på `https://<domenet>` (etter «Opprett konto» er du allerede logget inn).
- Legg til barnet under `barn/ny` og logg noe.
- Logg ut, trykk «Prøv demo», og sjekk at ingenting av det ekte barnet vises.
- Logg inn igjen og sjekk at det ekte barnet og dataene fortsatt er der.

### 7. Backup

`cli backup` tar en `pg_dump` av Railway-databasen fra din egen maskin. Det er den sikre backupen, for det er ikke bekreftet at Hobby-planen tar backup av volumet. Ta en backup før større endringer og ellers jevnlig.

Databasen må ha en offentlig TCP-proxy (Postgres → Settings → Networking → TCP Proxy, port 5432, eller `railway tcp-proxy create --service Postgres --port 5432`). Uten den når ingen backup databasen. Slå den gjerne av igjen etter backupen (`railway tcp-proxy delete`).

1. Kopier `DATABASE_PUBLIC_URL` fra variablene til `Postgres`-tjenesten i Railway. Bruk den offentlige adressen, ikke `DATABASE_URL` (`*.railway.internal` nås ikke utenfra, og kommandoen avviser den).
2. Sett den bare i skallet, aldri i `.env`, og kjør:

```sh
cd backend
DATABASE_PUBLIC_URL='postgresql://…' uv run python -m app.cli backup
```

I PowerShell:

```powershell
cd backend
$env:DATABASE_PUBLIC_URL = 'postgresql://…'
uv run python -m app.cli backup
Remove-Item Env:DATABASE_PUBLIC_URL
```

Mangler `DATABASE_PUBLIC_URL` i variablene (noen Postgres-tjenester har den ikke), sett den sammen av `PGUSER`, `PGPASSWORD`, `RAILWAY_TCP_PROXY_DOMAIN`, `RAILWAY_TCP_PROXY_PORT` og `PGDATABASE` uten å skrive passordet ut, for eksempel i Git Bash med et lite skript som leser `railway variable list --service Postgres --json` fra stdin og skriver `postgresql://bruker:passord@domene:port/database`:

```sh
DATABASE_PUBLIC_URL="$(railway variable list --service Postgres --json | python pub_url.py)" uv run python -m app.cli backup
```

Filen havner i `~/barneloggen-backups` med tidspunktet i UTC i navnet, for eksempel `barneloggen-20261213T120000Z.dump` (pg_dump custom format). Velg en annen mappe med `--out-dir`. Mapper inne i repoet avvises. Kommandoen bruker en lokal `pg_dump` versjon 18 eller nyere, og ellers Docker-imaget `postgres:18` (lastes ned første gang). Passordet sendes som miljøvariabel og havner aldri på kommandolinjen. Filen inneholder ekte barnedata: hold den privat, og aldri commit eller last den opp.

### 8. Gjenopprett en backup (test)

Gjenopprett i en egen Postgres 18-container som kastes etterpå, aldri i compose-stakken (den har bare demodata). Containeren publiserer ingen port. Containerstiene er relative (`backup.dump`, som havner i `/`), slik at Git Bash på Windows ikke skriver dem om.

```sh
DUMP=~/barneloggen-backups/barneloggen-20261213T120000Z.dump   # filen du vil teste

docker run -d --name barneloggen-restore -e POSTGRES_PASSWORD=restore postgres:18
until docker exec barneloggen-restore pg_isready -U postgres -h 127.0.0.1; do sleep 1; done

docker cp "$DUMP" barneloggen-restore:backup.dump
docker exec barneloggen-restore createdb -U postgres restore
docker exec barneloggen-restore pg_restore -U postgres -d restore --no-owner --no-privileges backup.dump
docker exec barneloggen-restore psql -U postgres -d restore -c '\dt'
docker exec barneloggen-restore psql -U postgres -d restore -c 'SELECT email FROM users'
docker exec barneloggen-restore psql -U postgres -d restore -c 'SELECT count(*) FROM children'

docker rm -f barneloggen-restore    # slett containeren og dataene i den
```

I PowerShell:

```powershell
$DUMP = Join-Path $HOME 'barneloggen-backups\barneloggen-20261213T120000Z.dump'   # filen du vil teste

docker run -d --name barneloggen-restore -e POSTGRES_PASSWORD=restore postgres:18
do { Start-Sleep 1; docker exec barneloggen-restore pg_isready -U postgres -h 127.0.0.1 } until ($LASTEXITCODE -eq 0)

docker cp "$DUMP" barneloggen-restore:backup.dump
docker exec barneloggen-restore createdb -U postgres restore
docker exec barneloggen-restore pg_restore -U postgres -d restore --no-owner --no-privileges backup.dump
docker exec barneloggen-restore psql -U postgres -d restore -c '\dt'
docker exec barneloggen-restore psql -U postgres -d restore -c 'SELECT email FROM users'
docker exec barneloggen-restore psql -U postgres -d restore -c 'SELECT count(*) FROM children'

docker rm -f barneloggen-restore    # slett containeren og dataene i den
```

`\dt` skal liste tabellene. `SELECT email FROM users` skal vise den ekte kontoen og demokontoen, og `children` skal telle barna dine pluss demobarnet.
