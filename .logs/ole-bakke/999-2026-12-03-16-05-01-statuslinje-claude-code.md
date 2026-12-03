# Status line for Claude Code

## 2026-12-03 kl. 16:05 — ole-bakke

### Oppgave
Recreate the Claude Code status line from the lecturer's screenshot (`vstudio.png`), using my own session data.

### Plan
- Read the screenshot and look up the status line JSON schema in the Claude Code docs (`code.claude.com/docs/en/statusline`).
- Write the script in Node, since `jq` isn't installed on this machine.
- Register it as `statusLine` in the user-level settings.

### Resultat
- New file `~/.claude/statusline.js`, which prints two lines:
  - `Opus 5.5 • high | <path> • <session name>`: model (built from `model.id`), effort level, folder and session name.
  - `ctx 58% (584k/1000k) | 7d 63% (5d 4h)`: context usage and the 7-day limit with time until reset.
- `~/.claude/settings.json` now has `statusLine: { type: "command", command: "node ~/.claude/statusline.js", padding: 0 }`.
- Tested with sample JSON and with empty input `{}`. Output matches the screenshot.
- No repo files changed apart from this log. The session name shows only when the session has a name (`/rename`), and `7d` shows only for Pro/Max subscriptions, after the first reply.

### Åpne punkter
Ingen.
