# Impeccable: init og nytt design

## 2026-12-12 kl. 18:30 — ole-bakke

### Oppgave
Finne neste steg i BMad (`/bmad-help`), deretter gå tilbake fra arkitektur til design: initialisere Impeccable, forkaste BMad-UX-designet og generere 6 nye, kreativt varierte designretninger i SVG, med lyse farger (ikke mørk bakgrunn).

### Plan
- `/bmad-help`: status — brief, PRD og UX ferdige; neste påkrevde steg var `bmad-architecture`.
- `/impeccable init`: lest PRD, brief og UX-filer; produktsammendrag bekreftet av brukeren; skrevet `PRODUCT.md`.
- Impeccable new-work (Operate-modus, Oversikt-skjermen på mobil): 7 forankrede kandidater fra norske småbarnsforeldres hverdag, `concept-seed --scope direction --mode operate` kjørt (degradert: telemetri av, ingen challengers; seed:0e2d9fbd76e95e07, tildelt kandidat 7).
- Bygget 6 SVG-er (tildelt + mitt førstevalg + fire til), verifisert med `impeccable shot` og rettet i én batch.

### Resultat
- `PRODUCT.md` (rot): plattform web, stack uavklart (→ bmad-architecture), brukere, posisjonering, Tier 1-scope, norsk bokmål, aldri medisinske råd, WCAG AA. BMad-designet er markert som forkastet anti-referanse under «Evidence on Hand».
- `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/`: `1-kartong.svg` (tildelt av rullingen), `2-langtidsvarsel.svg` (meteogram-striper 06–06, mitt førstevalg), `3-helsekort.svg`, `4-rutetabell.svg`, `5-dagsrytme.svg`, `6-skilt.svg`, `index.html` (kontaktark) og `_generator.py` (Python som genererer SVG-ene). Alle er 390×844, med fiktive demodata (Emma, 9 mnd), og XML-en er validert.
- Rettet etter første gjennomsyn: søvn over midnatt i meteogrammet, kollisjoner i Dagsrytme, Helsekort og Langtidsvarsel, og dobbelt klokkeslett i Rutetabell.
- Kandidat 5 (skandinavisk barnemøbeldesign) ble ikke bygget, fordi den lå for nær 4 og 6.
- Ikke gjort: decision page, direction contract og DESIGN.md. Dette venter på at brukeren velger retning.
- Lukket i `issues.md`: «Kjør /impeccable init». UX-default-punktet fra 2026-12-03 er markert som foreldet.
- PRODUCT.md og designfilene er ikke committet.

### Åpne punkter
- Velg én av de 6 designretningene (eller be om re-roll) før videre bygging.
- Etter valget skal direction contract skrives i en surface brief, og Impeccable skal skrive ny DESIGN.md fra det bygde designet. Den erstatter BMad-DESIGN.md.
- Oppdater `## Stack` i PRODUCT.md når `bmad-architecture` har valgt stack.
