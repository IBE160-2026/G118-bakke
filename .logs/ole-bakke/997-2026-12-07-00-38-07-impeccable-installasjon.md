# Impeccable-installasjon

## 2026-12-07 kl. 00:38 — ole-bakke

### Oppgave
Installere designskillen Impeccable (pbakaus/impeccable) for Claude Code.

### Plan
- Sjekket README på github.com/pbakaus/impeccable for installasjonsvalg.
- Brukeren valgte global installasjon (ikke per prosjekt) med designhook.
- Kjørte `npx impeccable install --providers=claude --global --yes` og slo av telemetri.

### Resultat
- Skillen ligger i `~/.claude/skills/impeccable`, agentene i `~/.claude/agents`, og motoren v0.1.36 i `~/.impeccable/bin/0.1.36/impeccable.exe`.
- Hooks er lagt inn i `~/.claude/settings.json`: SessionStart, PostToolUse (Edit|Write) og Stop. De kjører `impeccable hook`, som er en slop-detektor for UI-filer.
- Telemetri er slått av permanent (`"telemetry": false` i `~/.impeccable/config.json`), verifisert med `npx impeccable telemetry status`.
- Ingen endringer i repoet ut over denne loggen.

### Åpne punkter
- Kjør `/impeccable init` i G118-bakke for å lage PRODUCT.md. Legg eventuelt inn `.impeccable/`-ignore-linjer i `.gitignore` hvis mappa dukker opp.
