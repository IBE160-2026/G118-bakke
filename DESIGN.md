---
name: Barneloggen
description: The baby's day as a barnehage rhythm board, with one magnet tile for each logged event.
colors:
  lilac-ground: "#f4f1fb"
  surface: "#ffffff"
  ink: "#221d3a"
  ink-sub: "#5d5778"
  line: "#e6e1f3"
  control-edge: "#7d7699"
  quiet-lilac: "#ebe6f7"
  navy: "#1f2a6b"
  danger: "#b42318"
  error-bg: "#fdecec"
  error-line: "#e08f8f"
  error-ink: "#8a1c1c"
  sleep-fill: "#cfd8ff"
  sleep-ink: "#1f2a6b"
  breast-fill: "#ffd6e1"
  breast-ink: "#6e1d3b"
  bottle-fill: "#cdeedc"
  bottle-ink: "#14532d"
  solids-fill: "#ffe1b6"
  solids-ink: "#6b3c08"
  diaper-fill: "#fff59d"
  diaper-ink: "#5b4700"
typography:
  display:
    fontFamily: "Lexend, sans-serif"
    fontSize: "44px"
    fontWeight: 600
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  wordmark:
    fontFamily: "Lexend, sans-serif"
    fontSize: "34px"
    fontWeight: 600
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Lexend, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  title-lg:
    fontFamily: "Lexend, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    fontFeature: "tnum"
  title:
    fontFamily: "Lexend, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    fontFeature: "tnum"
  tile-time:
    fontFamily: "Lexend, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    fontFeature: "tnum"
  body:
    fontFamily: "Lexend, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    fontFeature: "tnum"
  body-sm:
    fontFamily: "Lexend, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "19px"
    fontFeature: "tnum"
  label:
    fontFamily: "Lexend, sans-serif"
    fontSize: "13px"
    fontWeight: 500
  caption:
    fontFamily: "Lexend, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    fontFeature: "tnum"
  caption-sm:
    fontFamily: "Lexend, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  mini: "8px"
  amount: "10px"
  icon-square: "12px"
  field: "14px"
  tile: "16px"
  card: "18px"
  card-lg: "22px"
  pill: "9999px"
spacing:
  row-gap: "6px"
  tile-gap: "8px"
  stack: "12px"
  gutter: "16px"
  inset: "24px"
components:
  button-primary:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.surface}"
    typography: "{typography.title-lg}"
    rounded: "{rounded.pill}"
    height: "56px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    height: "52px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    height: "44px"
  button-back:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    size: "44px"
  button-delete-on-role:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    size: "44px"
  button-delete-on-surface:
    backgroundColor: "{colors.quiet-lilac}"
    textColor: "{colors.ink-sub}"
    rounded: "{rounded.pill}"
    size: "44px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    height: "52px"
    padding: "0 16px"
  chip-choice:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
  chip-choice-selected-sleep:
    backgroundColor: "{colors.sleep-fill}"
    textColor: "{colors.sleep-ink}"
    rounded: "{rounded.pill}"
    height: "44px"
  tile-sleep:
    backgroundColor: "{colors.sleep-fill}"
    textColor: "{colors.sleep-ink}"
    rounded: "{rounded.tile}"
    width: "94px"
    height: "104px"
    padding: "12px 14px"
  tile-breast:
    backgroundColor: "{colors.breast-fill}"
    textColor: "{colors.breast-ink}"
    rounded: "{rounded.tile}"
    width: "94px"
    height: "104px"
    padding: "12px 14px"
  tile-bottle:
    backgroundColor: "{colors.bottle-fill}"
    textColor: "{colors.bottle-ink}"
    rounded: "{rounded.tile}"
    width: "94px"
    height: "104px"
    padding: "12px 14px"
  tile-solids:
    backgroundColor: "{colors.solids-fill}"
    textColor: "{colors.solids-ink}"
    rounded: "{rounded.tile}"
    width: "94px"
    height: "104px"
    padding: "12px 14px"
  tile-diaper:
    backgroundColor: "{colors.diaper-fill}"
    textColor: "{colors.diaper-ink}"
    rounded: "{rounded.tile}"
    width: "94px"
    height: "104px"
    padding: "12px 14px"
  add-tile:
    rounded: "{rounded.card}"
    height: "76px"
    padding: "12px 14px"
  type-picker-tile:
    rounded: "{rounded.card}"
    height: "104px"
    padding: "14px"
  entry-row:
    rounded: "{rounded.tile}"
    height: "56px"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "14px"
  week-row:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.tile}"
    height: "56px"
    padding: "0 14px"
  banner-error:
    backgroundColor: "{colors.error-bg}"
    textColor: "{colors.error-ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  banner-info:
    backgroundColor: "{colors.quiet-lilac}"
    textColor: "{colors.navy}"
    rounded: "{rounded.card}"
    padding: "16px"
  tab-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-sub}"
    typography: "{typography.caption}"
    height: "70px"
  tab-item-active:
    backgroundColor: "{colors.quiet-lilac}"
    textColor: "{colors.navy}"
    rounded: "{rounded.pill}"
    width: "60px"
    height: "32px"
  avatar:
    backgroundColor: "{colors.quiet-lilac}"
    textColor: "{colors.navy}"
    rounded: "{rounded.field}"
    size: "44px"
---

# Design System: Barneloggen

## Overview

**Creative North Star: "The Dagsrytme Board"**

Barneloggen shows a baby's day the way a Norwegian barnehage shows it on a rhythm board on the wall: as a row of coloured magnets in time order. Each logged event is a magnet tile with a pictogram, its time and one detail. The parent reads the day as a sequence. It is never laid out as a table, a stats hero or a dashboard. The week uses the same language at a smaller size: each day is a white row on a 06→06 clock axis, with sleep drawn as bands of real length and meals and diapers as small shaped magnets.

The ground is a pale lilac with white work surfaces and deep navy-violet ink. Colour belongs to five entry roles (Søvn, Amming, Flaske, Fast føde, Bleie). Each role has a soft fill and a dark ink of the same hue, and everything else stays neutral. The density suits one thumb: 44 px is the smallest target, the primary action is a full-width 56 px pill, and each screen has a single clear next step. The type is Lexend throughout, with tabular numerals, because the content is mostly times and durations.

The surfaces are flat. Depth comes from tone (lilac ground, then white surface, then role fill) and never from shadow. A dashed border has one meaning: provisional. It marks the live sleep, an unsaved AI draft, a missing value or an empty slot.

**Key Characteristics:**
- The role tile is the unit everywhere: the day band, add actions, the meal-type picker, day entry rows and the week marks.
- Five role colour pairs (fill and ink). Everything that is not a role is lilac, white or navy.
- There is exactly one navy primary action per screen, as a full-width pill.
- Dashed means provisional. Solid means committed or actionable.
- Flat tonal layering with no shadows.
- Lexend at weights 400–700, with tabular numerals on every number.
- Light mode only. Norwegian bokmål copy.

## Colors

A quiet lilac-and-navy neutral frame, with five soft role colours that carry all the meaning.

### Primary
- **Rhythm Navy** (navy): the one primary action per screen ("Emma våknet", "Start søvn", "Lagre måltid"), the text-link colour ("Logg ut"), the focus border of the active text input, and the ink of the active tab and avatar. It has the same value as sleep ink, so the primary action and the sleep role share one voice.

### Secondary: the five entry roles
Each role is a pair. The fill is the tile surface and the ink is used for the pictogram, text, edge and selected states on that fill.
- **Periwinkle Søvn** (sleep-fill / sleep-ink): sleep tiles, sleep bands on the week axis, the live sleep card, and quality chips on sleep screens.
- **Blush Amming** (breast-fill / breast-ink): breastfeeding tiles and the circle mark on the week axis.
- **Mint Flaske** (bottle-fill / bottle-ink): bottle tiles and the tall pill mark.
- **Apricot Fast føde** (solids-fill / solids-ink): solids tiles, the square mark, and the "Ny" badge for a food logged for the first time in the Food Catalog.
- **Lemon Bleie** (diaper-fill / diaper-ink): diaper tiles and the droplet mark on the week axis. The lemon sits greener than Apricot so the two warm fills stay apart side by side, and its ink reads at 8.0:1 on the fill (WCAG AA needs 4.5:1).

### Tertiary: error
- **Warning Red** (danger): the confirm-delete button and the border of a field in error.
- **Error Blush** (error-bg), **Error Rose Edge** (error-line), **Error Wine** (error-ink): the error banner surface, its edge (also the edge of the inline delete-confirm row) and its text, plus inline error help under a field.

### Neutral
- **Lilac Ground** (lilac-ground): the app background behind all surfaces.
- **Paper White** (surface): cards, the day band, week rows, inputs, secondary buttons and the tab bar.
- **Night Violet Ink** (ink): all primary text and pictograms outside roles.
- **Dusk Violet** (ink-sub): supporting text, placeholders, inactive tabs, chevrons and trash icons on white surfaces.
- **Quiet Lilac** (quiet-lilac): neutral selection and info surfaces: the active-tab pill, the avatar, the "Du skrev" quote block, the info banner, the "Demo" badge, the delete control on white cards, and the empty sleep track of the week axis.
- **Control Edge** (control-edge): the boundary of every interactive control (inputs, secondary buttons, unselected chips) and empty-slot dashes. It gives at least 3:1 contrast on both white and the lilac ground.
- **Hairline Lilac** (line): decorative dividers only, such as the top edge of the tab bar. It never marks a control.

### Named Rules
**The Roles Only Rule.** A role colour means its role and nothing else. Navigation selection, the avatar, badges, and info surfaces use Quiet Lilac with navy, never a role fill.

**The One Navy Rule.** Each screen has one navy filled action. Every other action is a white pill with a Control Edge outline. A navy underlined text link is reserved for leaving the session ("Logg ut").

**The Control Edge Rule.** A control boundary uses Control Edge (3:1 or more). Hairline Lilac is decorative and never marks something the user can tap.

## Typography

**Display Font:** Lexend (with sans-serif fallback), weights 300–700, latin subset
**Body Font:** Lexend
**Label/Mono Font:** Lexend with tabular numerals (`tnum`). There is no separate mono face.

**Character:** One rounded, highly legible sans for everything. Lexend is wide and open, which helps a tired reader. Hierarchy comes from weight (400 / 500 / 600 / 700) and a small size ladder, not from a second family.

### Hierarchy
- **Display** (600, 44px, -0.02em): the running duration on the live sleep card ("1 t 25 min"). Only that one place.
- **Wordmark** (600, 34px, -0.02em): "Barneloggen" on the sign-in screen only.
- **Headline** (600, 24px, -0.02em): the screen title, which is the status line itself on Oversikt ("Emma sover nå").
- **Title Large** (600, 17px): primary button labels, the Matkatalog heading, and the sentence typed into the input.
- **Title** (600, 15px): section headings ("I dag", "Legg til", "Siste 7 dager"), secondary button labels, catalog names and sleep ranges.
- **Tile Time** (700, 16px): the start time on a day tile. It is the heaviest weight in the system because time is what a tile is read by.
- **Body** (400, 16px): field values and placeholders.
- **Label** (500, 13px): field labels and questions above chips ("Hvordan var søvnen?").
- **Body Small** (400, 13px, 19px line pitch): supporting text in Dusk Violet.
- **Caption** (400, 12px): tab labels, week-row totals and meta lines. Active tab labels use 600.
- **Caption Small** (400, 11px): the detail line on a day tile.

### Named Rules
**The Tabular Time Rule.** Every number is set with tabular numerals, so times and durations line up down a column and across tiles.

**The Sentence Case Rule.** All text is sentence case in bokmål. There is no uppercase and no tracking-out. Section headings are plain titles, never eyebrows.

## Layout

The layout is a single mobile column, designed at 390×844 and verified at 360×844 with no horizontal scrolling of the page. Blocks sit 16px from the screen edge (gutter). Text inside full-bleed bands and the screen header starts at 24px (inset). The screen header puts the title on a baseline at 88px with the subline below it. A back button (a 44px white circle) moves the title right to 68px.

The Oversikt order is fixed by the world: status headline, then a full-bleed white day band with today's tiles in time order (newest on the right, earlier tiles clipped off the left edge to show it scrolls), then the navy primary action, then "Legg til" with four equal add tiles (Amming, Flaske, Fast føde, Bleie; 8px gaps), in one row from a 480px viewport and as a 2×2 grid below that so no role name truncates at 360px, and a full-width secondary button "Skriv en setning", then "Siste 7 dager" with the legend on its own line beneath the heading (five items, each mark in a slot as wide as the mark and 10px between items, 8px below a 400px viewport, so it stays on one line from 360px with room to spare), then the week rows. The tab bar (70px, white, five items) is fixed at the bottom.

Rhythm: entry rows step at their height plus 6px (row-gap), and week rows step at 60px (56 + 4). Day tiles are 94px wide at a 104px stride. Form blocks stack about 12px apart, and a field with its label takes up about 84px.

### Named Rules
**The 06→06 Rule.** The week is read on a clock axis from 06:00 to 06:00 the next day. A sleep is a band whose length is its real duration (with a 20px minimum so short naps stay visible), and a night sleep is shown under the day it started.

## Elevation & Depth

The system is fully flat. There are no shadows. Depth is tonal, in three steps: Lilac Ground, then Paper White surfaces, then a role fill or Quiet Lilac on top. Emphasis comes from outline weight (2px role ink for selected, 2.5px on the selected type-picker tile) and from the dashed provisional edge, never from lift.

### Named Rules
**The Flat Board Rule.** Magnets lie flat on the board. If a surface needs to stand out, change its tone or its edge and never add a shadow.

**The Dashed Means Provisional Rule.** A dashed border marks only the live sleep, an unsaved AI draft, a value missing from a draft, or an empty slot. Add actions and committed entries are always solid.

## Shapes

Soft, generous corners that scale with the size of the object: 8px on the small brand squares on sign-in, 10px on the amount chip, 12px on 44px role icon squares, 14px on fields and catalog rows, 16px on day tiles, entry rows and week rows, 18px on cards, add tiles and banners, and 22px on large cards (the live sleep card, the draft card, the empty states). All buttons, chips and the active-tab indicator are full pills.

Pictograms are drawn line icons on a 24px grid with a 2px stroke and round caps and joins, never filled. Week marks encode role by shape as well as colour: amming is a circle (10px), flaske a tall pill (7×14), fast føde a square (10px), bleie a droplet (10px, point up), and søvn a 10px band. Each has a 1.2–1.5px edge in its role ink.

## Components

### Buttons
- **Shape:** full pill (9999px).
- **Primary:** Rhythm Navy fill, white 17px/600 label, 56px tall, full width (16px gutters). It often leads with a 24px white pictogram. Disabled is the same button at 45% opacity, and a helper line below explains why.
- **Secondary:** white fill, 1.5px Control Edge outline, ink 15px/600 label, 52px tall (48px for "Skriv en setning" in the add row and for "Skriv en setning i stedet" under the manual meal forms, 44px in compact empty states), with an optional 22px pictogram.
- **Danger:** Warning Red fill, white label, 44px. Used only inside the inline delete confirmation, next to a secondary "Avbryt".
- **Text link:** navy 15px/600, underlined. Used only for "Logg ut" on Profil. An alternative path inside a flow is a secondary button, not a link.
- **Back:** a 44px white circle with a 24px back chevron.
- **Delete:** a visible 44px round target holding a 22px trash pictogram (1.8px stroke). On a role-coloured row it is white at 55% with the trash in role ink. On a white card it is Quiet Lilac with the trash in Dusk Violet. It sits 6px in from the row's right edge.

### Chips
- **Style:** 44px pill choice chips that share one row and fill its width with 8px gaps. Unselected chips are white with a 1.5px Control Edge outline and ink 13.5px/500 text.
- **Selected:** the role fill of the form's role, a 2px role-ink edge, a leading check mark, and 600 text in role ink. Used for sleep quality, breastfeeding side and bottle content.

### Cards / Containers
- **Corner Style:** 18px (cards), 22px (large feature cards).
- **Background:** Paper White on the lilac ground. Quiet Lilac for quoted input ("Du skrev").
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** none at rest. Dashed role ink for a provisional card, dashed Control Edge for an empty state.
- **Internal Padding:** 14–16px.

### Inputs / Fields
- **Style:** label above (13px/500), then a 52px white field with a 14px radius, a 1.5px Control Edge outline and a 16px value inset.
- **Focus / active:** the sentence input uses a 2px navy outline and a navy caret.
- **Error:** a 2px Warning Red outline, with help text below in Error Wine 12px/500.
- **Missing (AI draft):** a 2px dashed outline in the role ink, with a role-ink note saying the value was not in the sentence. The AI never fills it in.

### Navigation
- **Tab bar:** white, 70px, a hairline top edge, five equal items (Oversikt, Søvn, Mat, Bleie, Profil), each with a 24px line pictogram above a 12px label. At 360px each item is 72px wide, so the 60px active pill and the longest label ("Oversikt") fit on one line. Inactive items are Dusk Violet. The active item is navy with a 600 label on a 60×32 Quiet Lilac pill.

### Day Tile (signature)
The magnet: 94×104 px with a 16px radius in a role fill. Inside are a 26px role pictogram, the start time (16px/700), the role name (12px/500) and one detail (11px/400), all in role ink. The live sleep tile adds a 2px dashed role-ink edge. Tiles sit in the white day band at a 104px stride.

### Add Tile and Type Picker
The same magnet used as an action. An add tile is 76px tall with an 18px radius, a solid role fill, a pictogram at top left, a "+" at top right and the role name at the bottom. The Oversikt add row has four: the three meal types (to the manual meal form) and Bleie (to the diaper form). In the meal form, the type picker uses three 104px (or 84px) tiles. The selected tile gets a 2.5px role-ink edge and a filled role-ink check disc.

### Entry Row
In the day view, each entry is a full-width 56px row in its role fill with a 16px radius: pictogram, time (14px/700), role and value (14px/600), a detail line, and a trailing delete control (see Buttons). Delete turns the row into an inline white confirmation with an Error Rose Edge, offering "Avbryt" or "Slett".

### Week Row
A white 56px row with a 16px radius. The top line holds the day label (13px/600), totals in Caption on the right, and a chevron. Below it are two lanes on the same 06→06 axis. The meal lane is centred 33px from the top of the row and holds meals and diaper droplets together in time order; the marks in it are pushed right so their centres stay at least 13px apart. The totals read "{t} søvn · {n} mål · {m} bleier". The sleep lane sits 42px from the top on an 8px Quiet Lilac track, with 10px periwinkle bands that have a 1.2px sleep-ink edge and are at least 20px wide. Meals and sleep never overlap.

### Banners
An 18px radius with a 1.5px edge, a 24px alert or info pictogram, a 15px/600 title and 13px lines. Error uses Error Blush, Error Rose Edge and Error Wine. Info (for example "Fikk ikke laget utkast nå") uses Quiet Lilac, Control Edge and navy. The copy always says what is kept and what to do next. When a save fails on the draft screen, a compact one-line error banner sits at the top, above the "Du skrev" sentence, and the primary action becomes "Prøv igjen".

## Do's and Don'ts

### Do:
- **Do** give every logged event a role tile: role fill, role-ink pictogram and text, with the time as the heaviest line.
- **Do** keep one full-width navy pill (56px) as the single primary action on a screen.
- **Do** draw control boundaries in Control Edge and keep Hairline Lilac for decoration.
- **Do** use a dashed edge for provisional states only: the live sleep, an unsaved draft, a missing draft value, an empty slot.
- **Do** mark week meals and diapers by shape as well as colour: circle, tall pill, square, droplet, each with a role-ink edge.
- **Do** set every number in tabular Lexend and keep all copy in sentence-case bokmål.
- **Do** keep every tap target at 44×44 px or larger, and draw it: a delete control is a visible 44px circle, never a bare icon.

### Don't:
- **Don't** use a role colour for navigation, badges, avatars or decoration. Use Quiet Lilac with navy.
- **Don't** add shadows. Depth is tonal.
- **Don't** dash an add action or a saved entry.
- **Don't** turn the day into a table, a stats hero or a pastel card feed with icon lists. The day is a sequence of tiles.
- **Don't** add uppercase eyebrows or kickers above section titles.
- **Don't** use a dark background. Tier 1 is light only.
