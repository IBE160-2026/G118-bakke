---
title: "Produktbrief: Barneloggen"
status: final
created: 2026-09-19
updated: 2026-12-03
language: nb
---

# Produktbrief: Barneloggen

## Sammendrag

Barneloggen er en responsiv webapplikasjon der foreldre raskt registrerer barnets søvn og måltider, ser dem samlet i en oversikt over siste uke og får hjelp av KI til å registrere og oppsummere. KI gir aldri medisinske råd. Prosjektet er et soloprosjekt i IBE160 (Programmering med KI), utvikles med KI som kodeassistent og skal være ferdig innen 10. desember 2026.

Bakgrunnen er personlig. Forfatteren er forelder til et barn på ni måneder og registrerer oftest søvn og måltider. Barneloggen testes daglig på forfatterens eget barn.

Briefen er grunnlag for videre arbeid (PRD, arkitektur, epics). På lengre sikt, utenfor dette prosjektet, er ambisjonen en fullverdig applikasjon for tracking av barns oppvekst og utvikling.

## Problemet

Foreldre til små barn må huske og sammenligne mye: når barnet sov, hvor lenge, hva det har spist og når nye matvarer ble introdusert. Uten et enkelt verktøy blir dette notater og gjetning, og det er vanskelig å se mønstre fra dag til dag og uke til uke.

Ved ni måneder er barnet i overgangen til fast føde, og da blir det viktig å vite hvilke matvarer barnet har fått, hvor ofte og når de først ble introdusert.

## Løsningen

En webapplikasjon for mobil, nettbrett og PC, bygget rundt rask registrering og tydelig oversikt.

- **Registrering:** søvn (med kvalitet og regler mot overlappende søvn, også over midnatt) og måltider (med egen matvarekatalog og flere matvarer per måltid).
- **Oversikt:** én samlet visning av de siste sju dagene (gruppert liste per dag) med sletting av feilregistreringer.
- **KI som hjelper, ikke rådgiver:** brukeren skriver en setning som «Emma spiste en halv banan og litt havregrøt klokken 10», og KI foreslår strukturerte felter i et utkast som brukeren bekrefter. KI lagrer aldri noe selv og finner ikke på mengder eller matvarer.
- **Ingen medisinske råd:** KI beskriver kun registrerte observasjoner. Begrensningen bygges inn i funksjonsdesign og svarhåndtering, ikke bare i en ansvarsfraskrivelse.

## Hva gjør dette annerledes

Det finnes ingen teknisk vollgrav, og etablerte babylogg-apper (f.eks. Huckleberry og Baby Tracker) dekker mye av samme registrering. Styrken ligger i:

- **Fokus der bruken er:** søvn og måltider er alt som er med i kjernen og får all kvalitet; bleier er en bevisst senere utvidelse, ikke en nødvendighet nå.
- **Matvarekatalog og førstegangsmat:** man ser hvilke matvarer barnet har fått, hvor ofte og når de først ble registrert — mer presist enn de frie notatfeltene i mange eksisterende apper.
- **Trygg KI av konstruksjon:** KI fyller kun ut et fast skjema som brukeren bekrefter, uten vei for fritekstsvar som kan gli over i råd. De fleste babylogg-apper har ingen KI-hjelp i registreringen.
- **Testet på et ekte barn** i den faktiske hverdagen, ikke bare mot en kravliste.

## Hvem dette er for

**Primær bruker og testbruker:** forfatteren, forelder til et barn på ni måneder, som registrerer flere ganger daglig, ofte med én hånd og lite tid, og vil se mønstre over uker.

**Bredere målgruppe:** foreldre og foresatte med små barn. Datamodellen støtter flere barneprofiler per bruker fra start, mens bytte mellom barn i grensesnittet kommer i nivå 2. Delt tilgang for flere foresatte er en senere utvidelse.

## Omfang

Tre nivåer, uten harde kutt:

- **Nivå 1, kjerne (ferdig og polert):** innlogging (også Demo-innlogging, som fungerer fullt ut lokalt) og barneprofil, søvn, måltider med matvarekatalog, én samlet sju-dagers oversikt (gruppert liste) med sletting av feilregistreringer, KI-assistert måltidsregistrering med mock-modus når ingen API-nøkkel er satt, og et konsistent grensesnitt bygget på et eksisterende komponentbibliotek.
- **Nivå 2, ønskelig, i prioritert rekkefølge:** bleieskift (med farge og konsistens); redigering av historikk (ikke bare sletting); ukekalender som rutenett og dashboard med enkel statistikk (oppgradering fra sju-dagers listevisning); eget designsystem (oppgradering fra komponentbibliotek); vekstregistrering; KI-oppsummering og trendanalyse (først søvn, så per område, så helhetsbilde med uke-mot-uke); KI-registrering for alle typer; KI-forslag for matvarer; bytte mellom barn; matvarekatalog-side; flere grafer; nattmodus, PWA og stemmeinput.
- **Nivå 3, planlagt senere:** pumping, temperatur, medisinlogg, milepæler, notater; flere foresatte; dataeksport; frie spørsmål til KI (krever egen sikkerhetsvurdering); vurdering av regelverk for medisinsk utstyr og personvern før offentlig lansering.

Utenfor omfanget: alt som gir medisinske vurderinger, diagnoser eller doseringsråd.

## Suksesskriterier

**For brukeren (testet på eget barn):**
- Brukeren kan registrere søvn eller et måltid på under 10 sekunder, med én hånd, på mobil.
- Brukeren ser forrige ukes søvn og måltider i sju-dagers oversikten med ett blikk.

**For prosjektet:**
- Nivå 1 er ferdig og polert ved funksjonsstopp rundt 10. desember, og en demo på ca. tre minutter går feilfritt på fiktive data.
- Appen kjører lokalt etter README, uten sensors egne nøkler eller betalte kontoer: uten `OPENROUTER_API_KEY` faller KI-utkastet tilbake til deterministiske mock-svar, og Demo-innlogging krever ingen nøkler. En publisert versjon er et tillegg, ikke et krav.
- Overlappende søvn avvises i alle testtilfeller, også over midnatt.
- KI-utkast for måltider er riktige eller trenger høyst én rettelse i minst 8 av 10 testsetninger.
- Et fast testsett («er dette normalt?») gir alltid svar uten vurdering eller råd.
- Designet er sjekkbart ryddig: kontrast etter WCAG AA, trykkflater på minst 44×44 px, og registrering fungerer uten horisontal scrolling eller overlapp ved 360 px bredde.

## Personvern og data

Utvikling og demo bruker fiktive data. Forfatteren bruker i tillegg eget barns faktiske registreringer til testing. Derfor:

- Én applikasjon med to adskilte kontoer: en demokonto fylt med fiktive data (Demo-innlogging) og forfatterens egen konto med ekte data. Tilgangskontroll på serveren holder dem adskilt, og demoinnloggingen gir aldri tilgang til den andre kontoen.
- Ekte data holdes utenfor kildekode og seed-data.
- API-nøkler eksponeres ikke i frontend.
- KI-kall går via **OpenRouter** og sender kun det som trengs (ikke navn, bilder eller fødselsdato). Modell og leverandørens vilkår for datalagring og trening velges og sjekkes i arkitekturfasen.
- Uten `OPENROUTER_API_KEY` kjører appen i mock-modus: KI-utkastet bruker deterministiske mock-svar i stedet for et ekte modellkall. Dette gjør at appen kan kjøres lokalt og testes uten nøkkel, betalt konto eller nettverkskall til leverandøren.

## Åpne spørsmål

- Øvrig teknologivalg (backend, frontend, hosting) avklares i arkitekturfasen.
- Hvilken modell hos OpenRouter som brukes, ut fra vilkår for datalagring og trening.

## Visjon

Hvis prosjektet lykkes, blir Barneloggen grunnlaget for en fullverdig applikasjon for tracking av barns oppvekst og utvikling: alle registreringstyper, delt tilgang, dataeksport og trygge, beskrivende KI-oppsummeringer over tid. Det krever egen vurdering av personvern og regelverk før offentlig lansering og ligger utenfor dette prosjektet.
