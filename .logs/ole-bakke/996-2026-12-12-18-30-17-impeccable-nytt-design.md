# Impeccable: init og nytt design

## 2026-12-12 kl. 18:30 — ole-bakke

### Oppgave
Finne neste steg i BMad (`/bmad-help`), og deretter gå tilbake fra arkitektur til design. Planen var å initialisere Impeccable, forkaste BMad-UX-designet og generere 6 nye designretninger i SVG med bred kreativ variasjon og lyse farger. Brukeren valgte retning 5 (Dagsrytme), og den ble bygget ut til alle Tier 1-skjermene med `DESIGN.md`.

### Plan
- `/bmad-help`: brief, PRD og UX var ferdige, og neste påkrevde steg var `bmad-architecture`.
- `/impeccable init`: leste PRD, brief og UX. Brukeren bekreftet produktsammendraget, og `PRODUCT.md` ble skrevet.
- Impeccable new-work (Operate-modus): 7 forankrede kandidater. `concept-seed` kjørte i degradert modus fordi telemetri er av, så den ga ingen challengers (seed:0e2d9fbd76e95e07). Det ble bygget 6 SVG-retninger av Oversikt.
- Brukeren valgte nr. 5, Dagsrytme-tavle. Direction contract ble skrevet i en surface brief, og 9 skjermer ble bygget.
- Finish review (subagent) ga dommen fix med 8 funn. Første rettebatch ble fulgt av en verdict pass som ga fix (1 delvis og 2 regresjoner). Andre rettebatch ble fulgt av en verdict pass som ga **ship** for de scorede fiksene.
- Documenter (subagent) skrev `DESIGN.md` og sidecar, og oppdaterte begge etter siste rettebatch.

### Resultat
- `PRODUCT.md` (rot): produktsannhet. Stacken er uavklart og avgjøres i `bmad-architecture`. BMad-designet er markert som forkastet.
- `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/`: 6 retningsskisser (`1-kartong` … `6-skilt`) med kontaktark og generator.
- `.docs/planning-artifacts/ux-designs/impeccable-2026-12-12/dagsrytme/` inneholder 24 SVG-er, `index.html` og `_generator.py` (én demodatakilde):
  - 21 Tier 1-skjermer: logg inn med feiltilstand, oversikt med tom tilstand, dag med tom tilstand, søvn (sover og våken), søvnoverlapp, nytt måltid, manuelle skjemaer for amming, flaske og fast føde, KI-utkast for alle tre typer, utkast som feilet, lagring som feilet, mat med matkatalog og tom tilstand, og profil.
  - 3 varianter i 360 px bredde.
  - Lexend er innebygd som subset-woff2 (`lexend-latin-subset.woff2`, OFL).
- `DESIGN.md` (rot) og `.impeccable/design.json`: Dagsrytme-systemet.
  - Tokens: lilla grunn, navy primærfarge, fire rollepar og kontrollkant `#7d7699` (minst 3:1).
  - Typografi: bare Lexend, med tabellsifre.
  - 8 navngitte regler (Roles Only, One Navy, Dashed Means Provisional, 06→06 …) og 10 komponenter.
- Surface brief: `.impeccable/surfaces/able-2026-12-12-dagsrytme-02-oversikt-svg-3b60e3de.md` (direction contract og regler fra review).
- Viktige review-fikser: ukerader på en klokkeakse 06→06 med eget spor for søvn og måltider og formkoding (ikke bare farge), rollefarger brukes bare til roller, 44 px sletteknapper, og demodataene er konsistente (fre 11.: 13 t 50 min · 7 måltider).
- Lukket i `issues.md`: «Kjør /impeccable init», «Velg én av de 6 designretningene» og «direction contract + DESIGN.md».
- Detektoren (`impeccable detect`) leser ikke SVG og ga `[]`, så det finnes ingen detektordekning.
- Designarbeidet er committet på main som `a92c5bb`: `PRODUCT.md`, `DESIGN.md`, `.impeccable/` (design.json, surface brief) og designmappen, til sammen 39 filer. Det er ikke pushet. Runtime-mappene review/, mocks/ og questions/ ignorerer seg selv.

### Åpne punkter
- Oppdater `## Stack` i `PRODUCT.md` når `bmad-architecture` har valgt stack. Arkitekturen skal bruke ny `DESIGN.md` i roten, ikke BMad-versjonen i `.docs/…/ux-G118-bakke-2026-12-03/`.
- Bevegelsen for signaturøyeblikket (en ny flis som lander i dagraden) er ikke spesifisert.
- Hover-, fokus- og trykk-tilstander finnes ikke i SVG-ene. CSS-tilstandene i sidecar er syntetisert av documenteren og ikke designet.
- Layout bredere enn 390 px (nettbrett og PC) er ikke designet.
- «← sveip for tidligere» bruker en tekstpil som ikon og bør erstattes med et tegnet ikon.
- Bestem hva som skal skje med den forkastede BMad-UX-mappen (`ux-G118-bakke-2026-12-03/`): beholde som historikk eller arkivere.
