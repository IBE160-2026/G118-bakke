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

Testdatabasen `barneloggen_test` lages bare når databasevolumet er nytt. Har du et eldre volum, kjør `docker compose down -v` én gang (det sletter de lokale demodataene, som uansett lages på nytt).
