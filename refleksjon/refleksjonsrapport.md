# Refleksjonsrapport - Programmering med KI

## 1. Gruppeinformasjon

**Gruppenavn:** Louis Vui-Ton-of-Bugs / G118-bakke

**Gruppemedlemmer:**
- Ole Christian Risa Bakke - ole.c.bakke@himolde.no

**Dato:** 14.12.2026

---

## 2. Utviklingsprosessen

### 2.1 Oversikt over prosjektet
Jeg har utviklet Barneloggen, en webapp der foreldre logger søvn, måltider og bleieskift for et lite barn, og ser det samlet for dagen og den siste uka. Appen er laget for mobil. Måltider kan logges for hånd, eller ved å skrive én setning, for eksempel «Emma spiste en halv banan og litt havregrøt klokka 10». Da foreslår en KI-modell et utkast, og ingenting lagres før brukeren har godkjent det.

Bakgrunnen er personlig. Jeg har selv en baby, og brukte appen Nara Baby til den havnet bak betalingsmur. Hovedmålet var derfor en enkel logg uten abonnement, der en hendelse kan logges på under ti sekunder med én hånd på mobilen. Fordi jeg selv har brukt en slik app, visste jeg hva som faktisk trengs av funksjoner, uten å måtte finne opp hjulet på nytt. KI-en skal bare hjelpe til med å fylle ut. Barnets navn fjernes før setningen sendes til KI-en, og den skal aldri gi medisinske råd.

### 2.2 Arbeidsmetodikk
Dette har vært en enpersonsgruppe, så samarbeidet har vært organisert som kontinuerlig mental drøfting med meg selv. Min kone har fungert til tider som støttepartner og kasteball for ideer.
Git har vært det underliggende verktøyet for kodebasen, og alt arbeid har blitt utført ved hjelp av Claude Code gjennom VS Code. Claude har naturlig nok blitt brukt på alle steg i prosessen.

Arbeidet fulgte BMad-metoden. Først kom produktbrief, kravdokument (PRD) og arkitektur. Deretter ble arbeidet delt i 7 epics og 34 stories, som Claude bygde én om gangen ut fra en spesifikasjon per story. Til slutt gjennomførte jeg retrospektiver. Hver arbeidsøkt ble avsluttet med en sesjonslogg i repoet og en liste over åpne punkter, slik at jeg kunne ta opp tråden etter pauser.

### 2.3 Teknologi og verktøy
- Frontend: Next.js 16 med React 19 og TypeScript, Tailwind CSS 4, TanStack Query
- Backend: Python 3.14 med FastAPI, SQLAlchemy og Alembic
- Database: PostgreSQL 18
- KI-verktøy: Claude Code (hovedsakelig Claude Opus 5.5, noe Claude Sonnet). I selve appen: Mistral Small via OpenRouter, som lager måltidsutkastene
- Andre verktøy: VS Code, BMad-metoden, Impeccable (design), Git og GitHub, Docker Compose, Railway (drift), Playwright, Vitest og pytest (testing)

### 2.4 Utviklingsfaser

**Fase 1: Planlegging**
- Hva gjorde dere i denne fasen?
  - September: idédugnad om omfang og første produktbrief (19.09). Faglærer ga tilbakemelding på briefen i oktober.
  - 03.12: oppdaterte briefen etter tilbakemeldingen, skrev kravdokument (PRD) og et første UX-utkast.
  - 07.12–12.12: installerte Impeccable og laget et nytt design, «Dagsrytme», som erstattet det første UX-utkastet. Deretter skrev jeg arkitekturen.
  - 13.12, morgen: delte arbeidet i epics og stories og kjørte sprintplanlegging.
- Hvordan brukte dere KI her?
  - Hvert steg var en BMad-skill i Claude Code: `bmad-brainstorming`, `bmad-product-brief`, `bmad-prd`, `bmad-ux`, `bmad-architecture`, `bmad-create-epics-and-stories` og `bmad-sprint-planning`. Designet ble laget med `impeccable`.
  - Skillen stilte spørsmål, jeg svarte og tok valgene, og Claude skrev dokumentet. Dokumentene ligger i `.docs/planning-artifacts/`.

**Fase 2: Utvikling**
- Hva gjorde dere i denne fasen?
  - 13.12: bygde de 28 storiene i epic 1–6: skjelett med Docker Compose, innlogging og barneprofil, søvn, måltider, KI-utkast, oversikt, ende-til-ende-tester og README. Appen ble rullet ut til Railway.
  - 13.12, kveld: retrospektiv for epic 1–6, og tre rettinger derfra.
  - 14.12, natt: bleielogging (epic 7, seks stories) på en egen gren, som så ble flettet inn og rullet ut.
  - 14.12: retrospektiv for epic 7, små rettinger og dokumentasjon for sensor.
- Hvordan brukte dere KI her?
  - Hver story ble bygget med `bmad-build`: Claude skrev en spesifikasjon, deretter kode og tester.
  - Etter den første storyen ble storiene bygget av delagenter i egne arbeidskopier, opptil fire samtidig. Hovedagenten flettet inn grenene og løste konflikter.
  - Hver story fikk kodegjennomgang av tre delagenter med hver sin oppgave, og funnene ble rettet før fletting.
  - Testene (pytest, Vitest og Playwright) ble kjørt før push.
  - Min rolle var å ta beslutningene, teste appen i nettleseren og si fra om feil.
  - Oppgavene jeg ga, er dokumentert i sesjonsloggene i `.logs/ole-bakke/`. De ordrette promptene ligger i vedlegget `prompter.md`.

---

## 3. Utfordringer og løsninger

### 3.1 Tekniske utfordringer

**Utfordring 1: Lav forståelse av kode - høy grad av usikkerhet**
- Problem: Jeg føler en stor grad av usikkerhet rundt det å iverksette arbeid uten en komplett forståelse av hva som skal gjøres og hvordan. Jeg har derfor ønsket å se forelesningsvideoer ferdig før jeg ber Claude om å gjøre noe. Dette skyldes mye at jeg ikke føler meg i stand til å nøste opp i eventuelle feil som gjøres og "backtracke" eller "undo" ting som har blitt feil. 
- Løsning: Som konsekvens har arbeidet med appen blitt utført i kortere og konsentrerte sprints etter at jeg har sett videoene. 
- KI sin rolle: KI-en gjorde sin jobb utmerket, men jeg traff på Claudes bruksgrense på fem timer, som førte til stopp i arbeidet mens man venter på å kunne fortsette. Det endte med at jeg oppgraderte til Claude Max for å ikke miste verdifull arbeidstid. Jeg er imponert over at Claude ikke bare droppet arbeidet, men pauset i påvente av tillatelse til å fortsette, slik at den kunne fortsette der den slapp.

**Utfordring 2: Språk**
- Problem: Jeg startet denne prosessen med engelsk som arbeidsspråk, med tanken om at det ville være fordelaktig å forholde seg til ett språk siden engelsk er hoved-arbeidsspråk for alt av IT. Jeg tenkte det ville være lettere å gjøre arbeidet med å bruke ett språk. I tillegg var jeg bevisst på at norsk ville medføre økt token-forbruk. I realiteten ble arbeidet i stedet mer vanskelig, da tilbakemeldinger og kommunikasjon med KI ble "sammensauset" med KI-ens løpende arbeidstekst og koding. 
- Løsning: Jeg byttet arbeidsspråk til norsk sent i prosessen, natt til 7. desember, da etter en hel arbeidsdag på engelsk. Jeg byttet da språk i dialogen med Claude, men plandokumenter og kode er fortsatt på engelsk.
- KI sin rolle: KI-en var fullt ut i stand til å håndtere norsk som dialogspråk uten negativ påvirkning på arbeidet den skulle gjøre med koding. Det ble mye lettere å få verdifull tilbakemelding og forstå hva KI-en mente når den spurte om beslutninger. Særlig når jeg nådde grensen for min egen kunnskap, var forklaringer på norsk lettere å forstå.

**Utfordring 3: KI-test vs min egen test**
- Problem: Testene var "grønne" som Claude beskrev det, men flere feil viste seg først da appen ble kjørt på ordentlig. Feltene for valg av tid viste AM/PM fordi de fulgte nettleserens språk. Noen knapper var mindre enn kravet på 44 piksler. Den ekte KI-modellen tømte setninger som inneholdt både et måltid og et spørsmål.
- Løsning: Feilene ble rettet én for én. Etter retrospektiven ble det en fast regel at alle endringer i brukergrensesnittet skal gjennom tester i en ekte nettleser før push.
- KI sin rolle: Claude fant og rettet årsakene raskt da feilene først var oppdaget. Men Claude hadde skrevet både koden og testene, og testene sjekket bare det Claude selv hadde tenkt på. Det var ekte nettleser og min egen testing som fant feilene.

### 3.2 Samarbeidsutfordringer
- Den eneste utfordringen her er min egen tendens til å utsette ting. Det er irriterende nok for meg selv, for jeg vet jo at det ikke er smart, og det blir ekstra forsterket når jeg har en baby som krever mesteparten av min tid. Heldigvis hadde jeg ikke noen andre gruppemedlemmer å irritere.

### 3.3 KI-spesifikke utfordringer
Jeg opplevde noen ganger at jeg byttet /effort nivå uten å selv vite dette. Det skyldes ene og alene brukerfeil, da jeg trykket på tastaturkombinasjoner som jeg ikke visste hva var, som shift+piltast. Jeg føler KI-en presterte meget bra til tross for min lave kunnskap om hvordan man arbeider effektivt med KI.

Kontekstvindu er en kontinuerlig utfordring. Jeg opplevde ved store oppgaver, som sluttfasen av arbeidsflyten for epics og stories at kontekstvinduet ble veldig stort (over 44%), men siden jeg da var midt i en prosess hvor KI-en holder på, med subagenter i sving, så følte jeg meg ikke trygg på å kjøre /compact før den var ferdig. Jeg syntes også det var vanskelig å forstå hva alle mappene og filene i prosjektet er til, og hvilke som er nødvendige. Jeg var derfor usikker på om Claude leste inn mer enn den trengte, og brukte opp kontekstvinduet unødvendig.

Jeg ba Claude om å handle framfor å spørre. Det ga fart, men også beslutninger jeg ikke visste om. Arkitekturen sa for eksempel at appen ikke skulle ha mulighet for åpen registrering. Det oppdaget jeg først da appen var rullet ut og jeg ikke kunne opprette en konto til meg selv. Den beslutningen var skrevet ned og begrunnet i plandokumenter, men den nådde meg aldri som et valg. KI-en gjør også antakelser som jeg må rydde opp i etterpå. Et eksempel er klokkeslettene, som ble vist med 12-timers klokke og AM/PM i en norsk app.

---

## 4. Kritisk vurdering av KI sin påvirkning

### 4.1 Fordeler med KI-assistanse

**Effektivitet og produktivitet:**
- Arbeidshastigheten hadde vært så og si ikke-eksisterende uten KI. Jeg kan skrive en enkel nettside i HTML, og jeg har noe erfaring med CSS. Men utover det er min kode-kunnskap ganske lav. Det ville tatt meg et helt år å lage bare en brøkdel av det som KI har fått til på kort tid. Til sammenligning ble de 28 første storiene bygget på én dag.


**Læring og forståelse:**
- Hva lærte dere ved å bruke KI?
  - Jeg lærte prosessen rundt utvikling med KI: hvordan et prosjekt går fra idé til krav, arkitektur, stories og ferdig app. Jeg lærte også hvordan man styrer en KI-agent, med skills, kontekstvindu, tokenforbruk og innsatsnivå.
- Bidro KI til bedre forståelse av konsepter?
  - Ja, når jeg spurte. Jeg stilte mange spørsmål underveis, blant annet med /btw, og fikk gode svar. Claude forklarte for eksempel grener og fletting i Git da jeg lurte på om vi fortsatt hadde en gren. Men forståelsen kom bare der jeg selv stilte spørsmål. Koden kan jeg fortsatt ikke lese godt nok til å vurdere den selv.
  - Ikke alt hjalp. Da jeg følte at jeg hadde mistet oversikten, prøvde jeg foreleserens tips om å be om en SVG-illustrasjon. Claude laget en figur av alle epics og stories med avhengighetene mellom dem (`.docs/planning-artifacts/epics-graph/epics-dependencies.svg`), men jeg forstod ikke noe av den.

**Kvalitet på koden:**
- Hvordan påvirket KI kodekvaliteten?
  - Kvaliteten er høyere enn jeg kunne fått til selv. Appen har flere hundre automatiske tester, hver story fikk kodegjennomgang, og kravene til universell utforming er testet. Men jeg kan ikke bedømme kvaliteten selv. Jeg må stole på testene, gjennomgangene og det jeg ser når jeg bruker appen.
- Eksempler på forbedringer KI foreslo
  - Claude oppdaget at spesifikasjonen ga et umulig råd når en ny søvn overlappet en søvn som pågikk, og foreslo å markere begge feltene. Jeg godtok anbefalingen.

### 4.2 Begrensninger og ulemper

**Kvalitet og pålitelighet:**
- Eksempler på feil eller dårlige løsninger fra KI
  - Planen forutsatte at Railway skulle rulle ut automatisk fra GitHub. Jeg er ikke administrator i kursets organisasjon, så utrullingen måtte jeg kjøre for hånd.
  - Under oppsettet av Railway skrev en kommando en hemmelig nøkkel ut i terminalen. Nøkkelen måtte byttes ut med en ny.
  - To delagenter skrev den samme datosjekken hver for seg, fordi de ikke så hverandres kode.
  - Flere eksempler står under Utfordring 3 i 3.1.
- Hvordan oppdaget og håndterte dere disse?
  - De fleste ble funnet av Claude selv, i kodegjennomgang, ende-til-ende-tester, forsøk mot den utrullede appen og retrospektiven. Noen fant jeg ved å bruke appen. Feilene ble rettet, eller ført i en liste over utsatt arbeid.

**Avhengighet og forståelse:**
- Ble dere for avhengige av KI?
  - Ja, til en viss grad. Ved et tilfelle ba Claude meg bekrefte tre ting. Jeg ba om en forklaring, fikk tre anbefalinger og svarte «ja, ja, ja» på de tre anbefalingene. Det viste seg at jeg ikke forstod alt jeg sa ja til. Én av de tre, strengere regler for testing av KI-modellen, måtte løsnes igjen samme kveld, da den var for streng.
  - Det gikk også andre veien. Da Claude mente at kursets rubrikk kunne kreve nye stories og ville starte med det, måtte jeg gripe inn og forklare at rubrikken er bakgrunnsinfo og ikke en del av selve appen.
- Var det tilfeller hvor KI hindret læring?
  - Nei, ikke den læringen kurset sikter mot. Claude gjorde jo alt arbeidet med koden, så jeg trengte aldri å forstå den i detalj, og 28 stories på én dag er for fort til å følge med på alt som ble bygget. Men målet var å lære prosess og styring av KI, og det lærte jeg nettopp ved å la Claude bygge.

**Kreativitet og problemløsning:**
- Påvirket KI deres egen kreativitet?
  - Både og. I UX-arbeidet kom mange av ideene fra meg, for eksempel funksjoner som tilbakedatering av søvn og en egen demoknapp, og Claude gjorde dem om til spesifikasjoner. I det visuelle designet var det omvendt. Impeccable laget seks forslag med ganske løse krav fra meg, og jeg valgte et av dem. Der valgte jeg mellom ferdige forslag i stedet for å skape noe selv.
- Eksempler på situasjoner hvor KI begrenset kreativ tenkning
  - Når Claude la fram ferdige forslag med en anbefaling, var det lettest å si ja. Da jeg la til bleier som et siste tillegg i appen, ba jeg Claude om å handle framfor å spørre. Da valgte Claude standardløsninger uten at jeg ga meg selv anledning til å tenke gjennom alternativene.

### 4.3 Sammenligning: Med og uten KI
- Hva ville vært annerledes?
  - Uten KI ville jeg ikke hatt en ferdig app. Jeg kan lage en enkel nettside, men ikke en backend, en database eller innlogging. Resultatet ville trolig blitt en statisk side med et skjema.
  - Tidsbruken ville også vært snudd. Nå gikk det meste av tiden til planlegging, og selve byggingen tok få dager. Uten KI ville jeg brukt hele semesteret på å lære grunnleggende programmering.
- Hvilke deler av prosjektet ville vært vanskeligere/lettere?
  - Vanskeligere: alt det tekniske, og særlig testing, sikkerhet og utrulling. Mye av dette ville jeg ikke visst at jeg trengte.
  - Lettere: å forstå det jeg hadde laget. Appen har rundt 14 000 linjer kode og enda flere linjer med tester. Et lite prosjekt jeg hadde skrevet selv, ville jeg forstått fullt ut.
- Ville sluttresultatet vært bedre eller dårligere?
  - Appen ville vært mye dårligere, potensielt ikke-fungerende, men min egen forståelse av koden ville vært bedre.

### 4.4 Samlet vurdering
- Var KI en netto positiv eller negativ faktor?
  - Netto positiv, både for produktet og for læringen. Uten KI hadde det ikke blitt noen app. Jeg lærte prosess og styring av KI, og det er det dette kurset handler om.
- Hva var den viktigste lærdommen om å bruke KI i utviklingsprosessen?
  - KI flytter arbeidet fra å skrive kode til å ta beslutninger og kontrollere. Da må jeg forstå det jeg sier ja til.

---

## 5. Etiske implikasjoner

### 5.1 Ansvar og eierskap
- Hvem er ansvarlig for koden når KI har bidratt?
  - Det er jeg som er ansvarlig. Jeg leverer appen inn under mitt navn, og jeg tok beslutningene og godkjente det som ble bygget av KI. At jeg ikke kan lese all koden selv, fritar meg ikke fra ansvar. Men dersom man ikke forstår det man har gjort, kan ansvaret, og konsekvensene av det, komme som en overraskelse om noe går galt.
- Hvordan sikrer man kvalitet når KI genererer kode?
  - Med kontroller som ikke er avhengige av at jeg leser koden: automatiske tester, kodegjennomgang av egne delagenter, ende-til-ende-tester i ekte nettleser og min egen testing. Erfaringen min er at den siste kontrollen må være et menneske som bruker appen. For denne applikasjonen har det vært nok for meg å stole på at det KI-en gjør, er godt nok. Appen ligger åpent på Railway, men bare som demo. Dersom jeg skulle lansert den som en ekte tjeneste for andre foreldre, måtte jeg ha sikret den mer. For eksempel kunne jeg fått mennesker til å teste den for sårbarheter.
- Diskuter spørsmål om opphavsrett og intellektuell eiendom
  - Koden er skrevet av Claude etter mine beslutninger. Etter norsk rett kreves en menneskelig skapende innsats for at noe skal være et åndsverk. Det er derfor uklart hvor mye av koden som er vernet, og hvem som i så fall har rettighetene. Koden er også skrevet ved hjelp av BMad-rammeverket, som er skrevet av andre.
  - Appen bygger på åpen kildekode, som Next.js, FastAPI og PostgreSQL, og lisensene deres må følges. I tillegg kan en KI-modell gjengi kode den er trent på, også kode som er vernet åndsverk, uten å oppgi kilden. Det har jeg ingen god måte å kontrollere på.

### 5.2 Transparens
- Bør det være transparent at KI er brukt?
  - Ja. Den som skal vurdere, vedlikeholde eller stole på koden, må vite hvordan den er laget. Det samme gjelder overfor brukeren av appen. Jeg har bygget inn en trygghet for brukeren i appen ved at KI-utkastet vises som et utkast som må godkjennes, og appen sier at KI-en aldri får barnets navn. Navnefjerningen er dekket av automatiske tester, men testene er skrevet av Claude, så jeg stoler også her på KI-en.
- Hvordan dokumenterer man KI sin bidrag?
  - I dette prosjektet er det dokumentert ved at 172 av 173 commits er merket med Claude som medforfatter. I tillegg finnes det sesjonslogger for arbeidsøktene, en spesifikasjon for hver story med logg over kodegjennomgangen, og to retrospektiver.
  - Også denne rapporten er skrevet med hjelp fra Claude. Jeg har brukt Claude til formuleringer og til å gå gjennom prosjektet for å finne svar på spørsmålene i malen.
- Hva er konsekvensene av å ikke være åpen om KI-bruk?
  - I et universitets- eller høgskolekurs ville det vært direkte fusk, som kan gi meget alvorlige konsekvenser, i ytterste fall utestenging fra studiet. I arbeidslivet ville kolleger og kunder tro at noen forstår koden bedre enn de faktisk gjør, og ingen ville vite hvilke deler som trenger ekstra kontroll. Blir det oppdaget i ettertid, går det ut over tilliten. For virksomheter som behandler sensitive data, kan følgene bli alvorlige dersom data kommer på avveie og det skyldes KI-generert kode som ingen visste om eller hadde kontrollert. De som rammes, får personopplysningene sine spredt, og virksomheten risikerer gebyr fra Datatilsynet og tapt omdømme.

### 5.3 Påvirkning på læring og kompetanse
- Hvordan påvirker KI-avhengighet fremtidig kompetanse?
  - Kompetansen flytter seg. Jeg har lært å planlegge, spesifisere, styre og kontrollere, og det er det dette kurset skal gi. Risikoen er at man blir avhengig av at verktøyet finnes og virker. Da jeg traff bruksgrensen hos Claude, stoppet arbeidet helt til jeg oppgraderte abonnementet.
- Hvilke ferdigheter risikerer man å ikke utvikle?
  - Å lese og feilsøke kode selv, og å vurdere om en teknisk løsning er god. Uten det er det vanskelig å oppdage når KI-en tar feil, og jeg må stole på tester og gjennomganger som KI-en også har laget.
- Balanse mellom effektivitet og læring
  - I dette prosjektet valgte jeg effektivitet, med 28 stories på én dag. Det ga en ferdig app, men lite tid til å forstå hver del. Det som ga læring, var å stille spørsmål underveis og be om forklaringer før jeg sa ja. Med bedre tid ville jeg bygget færre stories om gangen.

### 5.4 Arbeidsmarkedet
- Hvordan kan utbredt KI-bruk påvirke fremtidige jobber i IT?
  - Terskelen for å lage programvare blir lavere. Jeg har ingen programmeringsbakgrunn, men fikk laget en fungerende app på få dager. Da blir det mindre behov for folk som bare skriver kode etter bestilling, og mer behov for folk som kan avgjøre hva som skal bygges, og kontrollere at det ble riktig.
- Hvilke roller vil bli viktigere/mindre viktige?
  - Viktigere blir de som forstår behovet til brukeren, og de som kan arkitektur, testing og sikkerhet. Det var disse rollene jeg selv måtte fylle i prosjektet, eller la delagenter fylle. Mindre viktig blir rutinepreget koding.
- Deres refleksjoner om fremtidig karriere i en KI-drevet verden
  - Jeg studerer logistikk, ikke IT. For meg betyr KI at jeg ikke er avhengig av en utvikler for å få laget et verktøy. Jeg kan selv beskrive et behov og styre en KI-agent fram til en løsning som virker. Prosjektet har også vist meg at jeg må kunne kontrollere resultatet og forstå det jeg sier ja til. Jeg tror kombinasjonen av fagkunnskap og KI-styring blir viktigere enn å kunne programmere selv.

### 5.5 Datasikkerhet og personvern
- Hvilke data delte dere med KI-verktøy?
  - Med Claude Code delte jeg hele kodebasen, plandokumentene og alt jeg skrev i dialogen. Claude hadde også tilgang til terminalen og filene i prosjektmappen, inkludert fila med API-nøkkelen til OpenRouter.
  - Jeg opprettet en ekte konto i appen på Railway, med navnet og fødselsdatoen til mitt eget barn. Claude tok sikkerhetskopi av databasen og testet at den kunne gjenopprettes, og hadde dermed tilgang til kontoen og det jeg hadde logget der.
  - Med KI-modellen i appen deles bare setningen brukeren skriver, med barnets navn fjernet, sammen med måltidstype og klokkeslett. OpenRouter er satt opp til å bruke bare leverandører som ikke lagrer data eller trener på dem.
- Potensielle risikoer ved å dele kode og data med KI
  - Hemmeligheter kan lekke. Under oppsettet av Railway ble en hemmelig nøkkel skrevet ut i terminalen, og dermed også til KI-en. Den måtte byttes.
  - Alt jeg skriver til Claude, sendes til Anthropic. Hva som lagres og brukes videre, avhenger av vilkår og innstillinger som jeg ikke har satt meg godt inn i.
  - En agent med tilgang til terminalen kan gjøre skade, for eksempel slette filer eller rulle ut noe uferdig. Jeg ba Claude arbeide uten å stille spørsmål, og startet Claude Code med flagget `--dangerously-skip-permissions`, som slår av tillatelsesspørsmålene.
- Hvordan skal man tenke på sikkerhet når man bruker KI?
  - Gi KI-en så lite som mulig: ingen ekte persondata, og hemmeligheter i egne filer som aldri limes inn i dialogen eller sjekkes inn i Git. API-nøkkelen til OpenRouter har en kredittgrense på 15 USD.
  - Bygg sikkerheten inn i løsningen i stedet for å stole på KI-en. I appen fjernes navnet i koden før noe sendes, og et utkast lagres aldri uten at brukeren godkjenner det.
  - Vær bevisst på hvilke tillatelser agenten har, og ta sikkerhetskopi før store endringer.

---

## 6. Teknologiske implikasjoner

### 6.1 Kodekvalitet og vedlikehold
- Hvordan påvirker KI-generert kode langsiktig vedlikehold?
  - Koden er godt dokumentert. Hver story har en spesifikasjon, arkitekturen har nummererte beslutninger, og utsatt arbeid står i en egen liste. Det gjør vedlikehold mulig. Men jeg kan ikke vedlikeholde appen uten en KI-agent. Den første oppgaven venter allerede: en sikkerhetsoppdatering av Next.js som kommer etter innleveringen.
- Er KI-kode like forståelig som menneskeskrevet kode?
  - Koden følger et fast mønster og er kommentert, og kommentarene viser til beslutningene i arkitekturen. For en utvikler tror jeg den er forståelig. Mengden er utfordringen: rundt 14 000 linjer ble skrevet på få dager, og ingen mennesker har lest alt.
- Utfordringer med å debugge KI-generert kode
  - Jeg kan ikke feilsøke koden selv, så jeg må beskrive feilen og la Claude finne årsaken. Det gikk raskt hver gang. Utfordringen er at Claude ikke husker tidligere økter. Uten sesjonsloggene og spesifikasjonene måtte hver feilsøking startet fra bunnen.

### 6.2 Standarder og beste praksis
- Følger KI alltid beste praksis og industristandarder?
  - Stort sett, så vidt jeg har forutsetning for å mene noe. Claude la selv inn krav til universell utforming, hashing av passord og tester på flere nivåer. Samtidig gjorde den feil som en erfaren utvikler ville unngått.
- Eksempler på hvor KI foreslo utdaterte eller dårlige løsninger
  - Serveren lyttet først bare på IPv6, noe som måtte rettes før utrullingen.
  - Grensen for antall registreringer per IP-adresse kunne omgås på Railway.
  - En hemmelig nøkkel ble sendt som argument på kommandolinjen og dermed skrevet ut i terminalen.
  - Claude valgte helt nye versjoner av rammeverkene, ikke utdaterte. Det ga den motsatte risikoen, med en sikkerhetsoppdatering som alt er varslet.
- Viktigheten av å validere KI sine forslag
  - Validering trengs begge veier. Kodegjennomgangen fant ekte feil, men mange av funnene var også falske alarmer. I gjennomgangen av KI-utkastet var det 31 funn. Bare 6 ble rettet, og 13 ble avvist. Hadde alle forslagene blitt fulgt blindt, ville koden blitt dårligere.

### 6.3 Fremtidig utvikling
- Hvordan tror dere KI vil påvirke programvareutvikling fremover?
  - Jeg tror mer av selve kodingen blir gjort av agenter, og at flere agenter jobber samtidig. I prosjektet mitt bygget opptil fire delagenter hver sin story parallelt, mens en hovedagent flettet arbeidet sammen. Flaskehalsen flytter seg da fra å skrive kode til å bestemme hva som skal bygges, og til å kontrollere resultatet.
- Hvilke ferdigheter blir viktigere for utviklere?
  - Å skrive presise krav, å teste og kontrollere, og å forstå nok til å stille de riktige spørsmålene. Sikkerhet blir også viktigere, fordi en agent kan gjøre mye på kort tid, også feil.
  - I tillegg kommer det praktiske håndverket med KI: å holde orden på kontekstvindu og tokenforbruk, og å velge gode skills.
- Deres anbefalinger for hvordan man bør bruke KI i utviklingsprosesser
  - Bruk en fast metode framfor løse prompter. BMad ga en rekkefølge og dokumenter som gjorde arbeidet sporbart.
  - La KI-en legge fram beslutninger som endrer hva brukeren kan gjøre, også når den ellers får handle selv.
  - Test i ekte nettleser og mot ekte tjenester før noe regnes som ferdig.
  - Skriv ned hva som ble gjort i hver økt, slik at neste økt kan fortsette derfra.

---

## 7. Konklusjon og læring

### 7.1 Viktigste lærdommer
1. KI er avhengig av gode skills, som er utformet med omhu. BMad og Impeccable ga Claude en fast arbeidsmåte, og det betydde mer for resultatet enn hvordan jeg formulerte meg.
2. Vær varsom med forbruk av tokens - man brenner dem fortere enn man skulle tro. Bruksgrensen stoppet arbeidet flere ganger, og jeg måtte oppgradere abonnementet for å bli ferdig. Jeg kjørte høyt innsatsnivå også på enkle oppgaver, og brente flere tokens enn nødvendig. Den kraftigste modellen, Fable, valgte jeg bort for å spare tokens.
3. Skippertak er ikke så bra. Selv KI trenger tid for å jobbe. Med fire agenter samtidig gikk maskinen tom for minne, og jeg rakk ikke å sette meg inn i alt som ble bygget.
4. Slå. Av. Windows. Update. Jeg satte Claude i gang med en stor oppgave, bleiefunksjonen med tilhørende dokumenter, epics og stories, og kom tilbake til en maskin som hadde startet på nytt etter en automatisk oppdatering. Da visste jeg ikke om Claude var blitt avbrutt, eller om oppgaven var fullført før oppdateringen slo inn. Den viste seg heldigvis å være fullført.
5. Forstå det du sier ja til. KI-en tar gjerne beslutningene for deg hvis du lar den.

### 7.2 Hva ville dere gjort annerledes?
- Tekniske valg: Jeg ville sjekket tilgangen til GitHub og Railway allerede i planleggingen, slik at utrullingen kunne gått automatisk. Jeg ville også bestemt hvor strengt KI-modellen skulle testes før den første kjøringen, ikke etterpå.
- Bruk av KI: Jeg ville brukt norsk fra første dag, og jeg ville spredt byggingen av appen over flere uker i stedet for få dager. Da kunne jeg stilt flere spørsmål og forstått mer av det jeg godkjente.
- Samarbeid og organisering: Dette er egentlig ikke relevant, siden jeg var en enpersonsgruppe.

### 7.3 Anbefalinger
- Råd om effektiv bruk av KI: Start tidlig, og jobb i flere korte økter i stedet for ett langt skippertak. Skriv på det språket du tenker best på. Still spørsmål underveis, for eksempel med /btw, og be om en forklaring før du sier ja. Velg modell og innsatsnivå etter oppgaven. Enkle oppgaver trenger ikke det høyeste nivået.
- Fallgruver å unngå: Ikke stol på at appen virker fordi KI-en sier at testene er grønne. Ikke godta anbefalinger du ikke forstår. Følg med på tokenforbruket, og tenk deg om før du slår av tillatelsesspørsmålene.
- Beste praksis dere oppdaget: Avslutt hver økt med en logg over hva som ble gjort og hva som gjenstår. Legg store tillegg på en egen gren, og ta sikkerhetskopi før de flettes inn. Kjør en retrospektiv etter hver epic, og gjør tiltakene om til faste regler.

### 7.4 Personlig refleksjon (individuelt)

**Ole Christian Risa Bakke:**
Jeg gikk inn i kurset med lav kodeforståelse og stor usikkerhet. Jeg ville forstå alt før jeg satte i gang, og jeg var redd for å gjøre feil jeg ikke kunne rette opp. Det førte til at jeg utsatte arbeidet, og at nesten all bygging skjedde de siste dagene, med en baby i huset.

Det viktigste jeg har lært, er at jeg kan lede et utviklingsprosjekt uten å skrive koden selv. Jeg kan beskrive hva jeg vil ha, ta beslutninger underveis og kontrollere resultatet. Jeg har også lært hvor grensen min går. Jeg sa ja til ting jeg ikke forstod, og jeg stolte mer på KI-en enn jeg burde.

Neste gang vil jeg starte tidligere, spørre mer og godkjenne mindre på autopilot. Usikkerheten jeg startet med, er ikke borte. Men nå vet jeg at den håndteres best ved å begynne, ikke ved å vente. Jeg har allerede andre prosjekter i tankene, nå som jeg har et fundament og vet hvordan KI-drevet utvikling skal gjøres.


---

## 8. Vedlegg (valgfritt)

- Skjermbilder av applikasjonen
  - Ni skjermbilder fra appen på Railway ligger i mappen `skjermbilder/`: [logg inn](skjermbilder/01-logg-inn.png), [oversikt](skjermbilder/02-oversikt.png), [siste 7 dager](skjermbilder/02b-oversikt-uke.png), [søvn](skjermbilder/03-sovn.png), [mat](skjermbilder/04-mat.png), [bleie](skjermbilder/05-bleie.png), [dagsvisning](skjermbilder/06-dagsvisning.png), [setning](skjermbilder/07-setning.png) og [KI-utkast](skjermbilder/08-ki-utkast.png).
  - Appen kan også prøves direkte på https://frontend-production-b16ff4c0.up.railway.app med knappen «Prøv demo».
- Lenke til GitHub repository
  - https://github.com/IBE160-2026/G118-bakke
- Annen relevant dokumentasjon
  - `prompter.md`: promptene mine fra arbeidet med appen, ordrett, fra 3. desember.
  - `README.md` i repoet: veien for sensor fra klone til KI-utkast.
  - `.docs/planning-artifacts/`: produktbrief, kravdokument, arkitektur og epics.
  - `.docs/implementation-artifacts/`: en spesifikasjon per story og de to retrospektivene.
  - `.logs/ole-bakke/`: sesjonsloggene.

---

## 9. API

**Full funksjonalitet**

For full funksjonalitet kreves API-nøkkel mot OpenRouter, som beskrevet i README.
Uten dette, vil appen kjøre i Mock Mode, uten KI-funksjonalitet.

---

**Ordantall:** Ca. 4 900 ord

**Forventet lengde:** 3000-5000 ord (avhengig av gruppestørrelse og prosjektets kompleksitet)