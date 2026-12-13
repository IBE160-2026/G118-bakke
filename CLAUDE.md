## Sesjonslogg

Når en oppgave eller økt avsluttes, før sluttoppsummeringen, bruk `sesjonslogg`-skillen: dokumenter Oppgave + Plan + Resultat + åpne punkter i `.logs/<bruker>/`, og før åpne punkter i `.logs/<bruker>/issues.md`. Skillen committer loggfila lokalt; push gjør du selv. Gruppens egne regler for commit og språk gjelder foran dette.

## UI-endringer: Playwright før push

Alle endringer i det brukeren ser (`frontend/src`) skal gjennom hele Playwright-pakken før push, også små rettinger. Det holder ikke med Vitest. Rotens `.env` har en ekte OpenRouter-nøkkel, men Playwright krever Mock Mode. Kjør derfor mot en egen stakk:

```sh
export OPENROUTER_API_KEY= FRONTEND_PORT=3100
docker compose -p bl-e2e up --build -d --wait
(cd frontend && E2E_BASE_URL=http://localhost:3100 E2E_COMPOSE_PROJECT=bl-e2e npm run test:e2e)
docker compose -p bl-e2e down -v --rmi local
```

Bakgrunnen er tiltak 2 i retrospektiven 2026-12-13 (`.docs/implementation-artifacts/epic-1-6-retro-2026-12-13.md`). Den eneste UI-feilen som slapp gjennom, kom fra en liten endring som ble pushet uten Playwright.
