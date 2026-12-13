# G118 — Louis Vui-Ton-of-Bugs

Gruppeprosjekt i **IBE160 Programmering med KI** ved Høgskolen i Molde, høsten 2026 (15 studiepoeng).

Repoet inneholder gruppens applikasjon og dokumentasjon av utvikling, testing og kvalitetssikring med KI.

## Medlemmer

- Ole Christian Risa Bakke

## Kjør lokalt

Det eneste du trenger er Docker. Ingen `.env`, nøkler eller kontoer.

```sh
docker compose up --build
```

Åpne <http://localhost:3000>. API-dokumentasjonen ligger på <http://localhost:3000/api/docs>.
Uten `OPENROUTER_API_KEY` kjører KI-utkastene i Mock Mode. Alle variablene står i `.env.example`.

### Utvikling

Alle kommandoene kjøres fra rotmappen til repoet.

```sh
# Database (5432) og backend med auto-reload (8000)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up db backend

# Frontend på verten, http://localhost:3000
(cd frontend && npm ci && npm run dev)

# Tester
(cd backend && uv run pytest)          # mot barneloggen_test
(cd frontend && npm test && npm run typecheck)

# Regenerer API-typene etter en endring i backend-skjemaene (backend må kjøre)
(cd frontend && npm run gen:api)
```

Med `OPENROUTER_API_KEY` i `.env` måler `(cd backend && uv run python -m app.cli ai-eval)` den ekte modellen på testsetningene i `backend/tests/fixtures`. Den skriver ut poeng per måltidstype og resultatet for de uklare setningene og spørsmålene, og avslutter med feilkode når en type får under 8 av 10, eller når en uklar setning eller et spørsmål ikke består. Hver kjøring sender minst 66 forespørsler, én om gangen, til OpenRouter (en ugyldig modellrespons gir ett nytt forsøk).

Testdatabasen `barneloggen_test` lages bare når databasevolumet er nytt. Har du et eldre volum, kjør `docker compose down -v` én gang (det sletter de lokale demodataene, som uansett lages på nytt).

### Testene i én kjøring

Alle testene kjøres i denne rekkefølgen, fra rotmappen. Pytest trenger databasen på 5432 (dev-oppsettet), mens Playwright tester standardstakken på <http://localhost:3000> i Mock Mode.

```sh
# 1. Backend: hele pytest-pakken mot testdatabasen (TEST_DATABASE_URL, standard barneloggen_test)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d db backend
(cd backend && uv run pytest)

# 2. Frontend: Vitest (blant annet lib/time.ts og token-drift mot DESIGN.md) og typesjekk
(cd frontend && npm ci && npm test && npm run typecheck)

# 3. Ende-til-ende: standardstakken på :3000 (vent til den svarer), så de tre brukerreisene i Playwright
docker compose up --build -d --wait
(cd frontend && npx playwright install chromium && npm run test:e2e)
```

Playwright kjører UJ-1 (måltid fra en setning), UJ-2 (søvn, søvn i ettertid over midnatt og en overlapp som avvises) og UJ-3 (slett fra dagsvisningen) ved 360, 390, 640 og 1280 px bredde. På hver skjerm sjekker testene at siden ikke scroller sidelengs og at alle knapper, lenker, valg og felt er minst 44×44 px, og fra 640 px at kolonnen er sentrert og høyst 640 px bred, med skjemaene på høyst 480 px. Reisene krever Mock Mode, så `OPENROUTER_API_KEY` må være tom (ikke satt i `.env`); røyktesten av `/api/health` stopper kjøringen ellers. Før hver reise kjøres `reset-demo` i `backend`-containeren, så demodataene lages på nytt. Rapporten havner i `frontend/playwright-report`.

Kjører stakken et annet sted, sett `E2E_BASE_URL` (standard `http://localhost:3000`) og `E2E_COMPOSE_PROJECT` (compose-prosjektet med `backend`, standard `barneloggen`), for eksempel `E2E_BASE_URL=http://localhost:3100 E2E_COMPOSE_PROJECT=bl-e2e npm run test:e2e`. Utenfor 10:05–21:50 stiller UJ-1 nettleserklokken til 14:30 i går, fordi «klokken 10» i testsetningen ellers betyr kl. 22 (`E2E_UJ1_CLOCK=fixed` gjør det samme hele døgnet).

## Ekte bruk på Railway

Ekte barnedata ligger bare på Railway. Den lokale compose-stakken har bare demodata, og den brukes også til sensur, så ekte data skal aldri dit. Railway bygger begge tjenestene fra Dockerfilene i repoet og deployer automatisk ved push til `main`. Det finnes ingen CI, så kjør testene lokalt før hver push.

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

Config-filen følger ikke Root Directory, så stien må settes. Railway merker config-as-code som utgående (eldre tjenester støttes til 2027-01-01). Sett derfor også verdiene i tabellen i dashbordet. `--host ::` får uvicorn til å lytte på IPv6, som det private nettet bruker. Pythons asyncio-server binder `::` bare til IPv6. Blir helsesjekken aldri grønn ved første deploy, se i deploy-loggen. I et nytt Railway-miljø med både IPv4 og IPv6 kan startkommandoen bruke `--host 0.0.0.0` i stedet; skriv det i så fall inn både i dashbordet og i `backend/railway.toml`.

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

Senere deployer hver tjeneste seg selv når en push til `main` endrer filer under dens mappe.

### 5. Den ekte kontoen

Det finnes ingen registrering. Kontoen lages én gang, inne i backend-containeren:

```sh
railway link                      # én gang: velg prosjektet
railway ssh --service backend
python -m app.cli create-user     # spør etter e-post og passord (minst 8 tegn)
exit
```

### 6. Sjekk på telefonen

- Logg inn med den ekte kontoen på `https://<domenet>`.
- Legg til barnet under `barn/ny` og logg noe.
- Logg ut, trykk «Prøv demo», og sjekk at ingenting av det ekte barnet vises.
- Logg inn igjen og sjekk at det ekte barnet og dataene fortsatt er der.

### 7. Backup

`cli backup` tar en `pg_dump` av Railway-databasen fra din egen maskin. Det er den sikre backupen, for det er ikke bekreftet at Hobby-planen tar backup av volumet. Ta en backup før større endringer og ellers jevnlig.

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
