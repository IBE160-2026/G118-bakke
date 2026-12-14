# Sensor: programvare og API-er

## 2026-12-14 kl. 12:38 — ole-bakke

### Oppgave
Ole ville at sensor skal få dokumentert hvilke API-er og hvilken programvare som trengs for å kjøre appen.

### Plan
- Les README-en for å se hva sensorveien allerede sier.
- Hent fakta fra kildene:
  - `docker-compose.yml`, de to Dockerfilene og `.env.example`
  - `backend/pyproject.toml` og `frontend/package.json`
  - kall til eksterne adresser i `backend/app` og `frontend/src`
  - OpenAPI-skjemaet i produksjon
- Skriv en ny README-seksjon for sensor foran «fra klone til KI-utkast».

### Resultat
- **Ny seksjon** i `README.md`: «For sensor: programvare og API-er», med tre deler:
  - **Programvare:** Git og Docker med Compose v2 (testet med v5.5.1), en nettleser, nett under bygget (images: `postgres:18`, `python:3.14-slim`, `node:26-alpine`, `ghcr.io/astral-sh/uv:0.13`) og ledig port 3000. Det som bare trengs for testene, står for seg: uv, Node.js 26 og Playwright.
  - **Eksterne API-er:** bare OpenRouter, og den er valgfri. Uten nøkkel brukes Mock Mode. Seksjonen forklarer hvordan sensor kan legge inn en egen nøkkel. Den peker også på at appen på nett allerede bruker den ekte modellen.
  - **Appens eget API:** `/api/docs`, `/api/openapi.json` og en tabell over de 20 endepunktene, gruppert etter område. Den forklarer også innlogging med sesjonskapsel og hvordan sensor finner id-en til barnet.
- Første linje i «fra klone til KI-utkast» lenker nå til den nye seksjonen.
- **Kontrollert:**
  - Det finnes ingen eksterne adresser i `backend/app` eller `frontend/src`, og Lexend følger med fra `@fontsource-variable`.
  - `/api/docs` henter Swagger UI fra `cdn.jsdelivr.net`. Det står i README-en.
  - Endepunktslista kommer fra `openapi.json` i produksjon.
  - `POST /api/auth/demo` fulgt av `GET /api/children` med kapselen gir Emma med id i produksjon.
  - `.env` står i `.gitignore`.
- Ingen endringer i `frontend/src`, så Playwright trengtes ikke.
- `README.md` er ikke committet. Den venter på Oles ja til commit og push.

### Åpne punkter
Ingen.
