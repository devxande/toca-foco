---
name: Toca Foco
description: A Pomodoro timer that lives in a cozy pixel room; the site is the game's title screen.
colors:
  night: "#171529"
  panel: "#2b2238"
  panel-edge: "#4b3b5c"
  key-face: "#3a2f4a"
  key-face-hover: "#4a3d5c"
  cream: "#f6e9cf"
  cream-dim: "#d9cbb0"
  amber: "#ffd27a"
  select: "#ffb84d"
  select-ink: "#2a1600"
  wood: "#7a3d12"
  deep: "#110f1f"
  mood-rainy: "#1b2636"
  mood-morning: "#f4e4a9"
  mood-sunset: "#d9947e"
typography:
  display:
    fontFamily: "Pixelify Sans, Figtree, system-ui, sans-serif"
    fontSize: "clamp(4.5rem, 8.4vw, 7.4rem)"
    fontWeight: 700
    lineHeight: 0.88
    letterSpacing: "0em"
  headline:
    fontFamily: "Pixelify Sans, Figtree, system-ui, sans-serif"
    fontSize: "clamp(2.2rem, 4.4vw, 3.6rem)"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "Pixelify Sans, Figtree, system-ui, sans-serif"
    fontSize: "clamp(1.5rem, 2.2vw, 1.9rem)"
    fontWeight: 700
    lineHeight: 1.15
  menu:
    fontFamily: "Pixelify Sans, Figtree, system-ui, sans-serif"
    fontSize: "1.4rem"
    fontWeight: 400
    lineHeight: 1.1
  numeral:
    fontFamily: "Pixelify Sans, Figtree, system-ui, sans-serif"
    fontSize: "2.6rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  body:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  screen:
    fontFamily: "Pixelify Sans, Figtree, system-ui, sans-serif"
    fontSize: "clamp(2.8rem, 7vw, 5.6rem)"
    fontWeight: 700
    lineHeight: 0.88
  lead-lg:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.45
  lead:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Pixelify Sans, Figtree, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1
  hint:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.2
rounded:
  square: "0px"
spacing:
  px: "4px"
  gutter: "clamp(20px, 5vw, 72px)"
  band: "clamp(80px, 11vw, 140px)"
  scene-gap: "clamp(28px, 5vw, 72px)"
components:
  menu-item:
    backgroundColor: "transparent"
    textColor: "{colors.cream}"
    typography: "{typography.menu}"
    rounded: "{rounded.square}"
    padding: "8px 14px 8px 34px"
    height: "48px"
  menu-item-selected:
    backgroundColor: "{colors.select}"
    textColor: "{colors.select-ink}"
  menu-box:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.cream}"
    rounded: "{rounded.square}"
    padding: "12px"
  chip:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.cream}"
    typography: "{typography.label}"
    rounded: "{rounded.square}"
    padding: "6px 14px"
    height: "40px"
  key:
    backgroundColor: "{colors.key-face}"
    textColor: "{colors.cream}"
    rounded: "{rounded.square}"
    padding: "4px 10px"
    height: "36px"
  key-hover:
    backgroundColor: "{colors.key-face-hover}"
  key-on:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.panel}"
  key-go:
    backgroundColor: "{colors.select}"
    textColor: "{colors.select-ink}"
  key-go-hover:
    backgroundColor: "{colors.amber}"
  dialog:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.panel}"
    rounded: "{rounded.square}"
    padding: "22px 24px 20px"
  dialog-name:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.amber}"
    typography: "{typography.label}"
    padding: "3px 12px"
  slot:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.cream}"
    rounded: "{rounded.square}"
---

# Design System: Toca Foco

## Overview

**Creative North Star: "The Title Screen"**

The site behaves like a pixel game that is already running when you arrive. The room is the hero, the call to action is a game menu with a selection bar, controls are HUD keys, and explanations arrive in RPG dialog boxes. Everything sits on the scene's own night plum, so page and room read as one world rather than a website framing a screenshot.

The material is pixel UI: square corners, 3-4px solid borders, and hard zero-blur drop shadows that stack in steps. Depth comes from offset slabs, never from blur or glow. Motion follows the same grammar: stepped `steps()` animations for things the game would draw (title drop, menu box opening, dialog textbox reveal, blinking cursor), smooth ease-out only for photographic content like screenshot frames.

Two voices carry the type: Pixelify Sans for everything the game would render, Figtree for sentences a person reads. The page is dark and calm, warm in its accents (cream, amber, wood), and refuses the dark-SaaS split hero with rounded bento cards that the category ships.

**Key Characteristics:**
- Night plum ground taken from the room scene itself; the stage background follows the selected mood.
- Game menu with a single amber selection bar and a blinking triangle cursor as the primary action.
- Cream dialog boxes with an inset ink border and a doubled cream frame.
- Square corners and hard stepped drop shadows everywhere; no radius, no blur, no glow.
- Pixelify Sans for game chrome, Figtree for reading text.

## Colors

A night-room palette: deep plum grounds, warm cream paper, and two ambers that mean "title" and "selected".

### Primary
- **Selection Amber** (select): the menu selection bar, the Focar key, the skip link, and text selection. It always marks the one thing you are about to press; paired with Burnt Ink text.
- **Burnt Ink** (select-ink): the only text color allowed on Selection Amber.

### Secondary
- **Lamp Amber** (amber): pixel titles, timer and counter numerals, links, focus outlines, dialog nameplate text, chip hover borders, and the Focar key's hover face. Lighter and softer than Selection Amber; it is the color of light in the room.
- **Desk Wood** (wood): only the stepped drop under pixel titles (`text-shadow`), the floor the title stands on.

### Neutral
- **Night Plum** (night): page ground and default stage; the room scene's own night background.
- **Panel Plum** (panel): menu boxes, HUD chips, the timer panel, slot labels, bands (SmartScreen note, live counter), and the ink color inside dialogs and the active key.
- **Panel Edge** (panel-edge): 3px borders on chips, timer, slots, bands, footer rule; 4px border on screenshot frames.
- **Key Face / Key Face Hover** (key-face, key-face-hover): resting and hover face of HUD keys.
- **Paper Cream** (cream): body text on dark, the 4px border of menu and lock boxes, dialog paper, the active key face.
- **Dim Cream** (cream-dim): secondary text on dark: hints, band leads, requirements, footer.
- **Deep Night** (deep): the footer ground and the Mini screenshot frame; one step below Night Plum.

### Mood Grounds
- **Rain Slate / Morning Butter / Sunset Clay** (mood-rainy, mood-morning, mood-sunset): replace Night Plum as the stage background (title screen and screenshot frames) when the visitor switches mood. They belong to the room, never to page chrome.

### Named Rules
**The One Selection Rule.** Each menu shows exactly one Selection Amber row at a time. It sits on the primary action by default and moves only when another row takes pointer or keyboard focus.

**The Scene Ground Rule.** Page grounds come from the room's own palette. A new surface sits on Night Plum or Panel Plum, never on a neutral gray or a new hue.

## Typography

**Display Font:** Pixelify Sans (with Figtree, system-ui)
**Body Font:** Figtree (with system-ui, sans-serif)
**Mono:** ui-monospace, only for the release checksum.

**Character:** A chunky pixel face for the game's own voice against a friendly humanist sans for reading; the pairing says "game" without making prose hard to read.

### Hierarchy
- **Display** (700, clamp(4.5rem, 8.4vw, 7.4rem), 0.88): the "Toca Foco" logo title, in Lamp Amber with a stepped Desk Wood drop. Closing "Continuar?" and the mobile logo use the same treatment at the Screen step, clamp(2.8rem, 7vw, 5.6rem) (13vw for the mobile logo).
- **Headline** (700, clamp(2.2rem, 4.4vw, 3.6rem), 1): band titles, Lamp Amber. The "Continuar?" lock title uses it too; compact bands (the live counter strip) step down to Title.
- **Title** (700, clamp(1.5rem, 2.2vw, 1.9rem), 1.15): headings inside dialog boxes, in ink.
- **Menu** (400, 1.4rem, 1.1): game menu rows; FAQ questions, the hero tip and mobile menu rows use the Lead Large step (1.25rem).
- **Numeral** (700, 2.6rem, 1, tabular): timer readout and live counters, Lamp Amber.
- **Body** (400, 1.0625rem, 1.6): Figtree for all paragraphs; lead at clamp(1.1875rem, 1.4vw, 1.25rem)/1.5 max 30ch; band leads at Lead (1.1875rem) max 46ch; answers max 65ch; requirements, SmartScreen note, legal meta and footer at Small (0.9375rem).
- **Label** (400, 1.0625rem, 1): Pixelify on HUD chips, keys, slot names (1.1875rem), dialog nameplates; mood keys step down to 0.875rem.
- **Hint** (600, 0.875rem, 1.2): Figtree hint on the right of each menu row ("instalador", "40 segundos").

### Named Rules
**The Two Voices Rule.** If the game would draw it (title, menu, key, chip, nameplate, question, numeral), it is Pixelify Sans. If a person reads it as a sentence, it is Figtree. The hero tip dialog is the one place sentences speak in Pixelify, because it is the game talking.

## Layout

The first viewport is a full-bleed stage: the room canvas over its poster screenshot, anchored right and bleeding off the right on wide screens (above 1100px the stage is min(112vw, 180svh) wide, shifted right by 14% of its width, vertically centered, and its bottom fades out through a mask from 82% to 98%), with a left Night Plum shade (0.95 opacity at the edge, 0.9 at 42%, clear by 60%) holding the title copy in a 520px column. HUD chips sit across the top; the timer panel (268px) pins top-right and the tip dialog bottom-right.

Below the title screen, content lives in a centered `wrap` of min(1200px, 100% minus two gutters) with a fluid gutter of clamp(20px, 5vw, 72px). Bands pad clamp(80px, 11vw, 140px) vertically. Feature scenes are two-column grids (1.25fr screenshot / 1fr dialog) that alternate sides, separated by clamp(64px, 9vw, 120px). Moods are a 4-up grid of save slots (2-up under 900px). The FAQ narrows to 820px; the closing menu to 460px, centered.

Under 900px the title screen becomes a single column: chips, title copy and menu, then the room at 116% width, then the timer and dialog as stacked blocks; once the demo runs, the room and its controls move above the copy. Under 420px menu hints hide.

## Elevation & Depth

Depth is pixel slabs: solid borders plus hard, zero-blur, downward offset shadows in translucent night-black (rgba(8, 6, 16, …)). Boxes that frame the primary game UI (menu, lock box, dialog) get a two-layer frame: a 4px spread ring in the surrounding color, then an offset slab below it. Chips, keys, and panels get a single 3-4px drop. Keys sink on press (translateY 2px, drop shrinks to 1px).

### Shadow Vocabulary
- **Game Frame** (`0 0 0 4px var(--panel), 0 10px 0 4px rgba(8,6,16,0.45)`): menu and lock boxes.
- **Dialog Frame** (`0 0 0 4px var(--cream), 0 12px 0 4px rgba(8,6,16,0.45)`): dialog boxes and FAQ items.
- **Chip Drop** (`0 3px 0 rgba(8,6,16,0.6)`): HUD chips; the timer panel uses 4px.
- **Key Drop** (`0 3px 0 #120d1a`, pressed `0 1px 0`): HUD keys.
- **Frame Drop** (`0 12px 0 rgba(8,6,16,0.35)`): screenshot frames.
- **Title Drop** (`text-shadow: 0 6px 0 var(--wood), 0 11px 0 rgba(8,6,16,0.45)`): pixel display titles.

### Named Rules
**The Hard Drop Rule.** Every shadow has zero blur and a vertical offset only. No blurred ambient shadows, no glows, no halos.

## Shapes

Every corner is square (0px). Borders are solid and thick: 3px on chips, timer, slots, bands; 4px on menu boxes, dialogs, screenshot frames. Pointers are drawn as pixel triangles with CSS borders (the menu cursor points right, the FAQ disclosure points down and flips when open), never as icon glyphs. Screenshots and the brand icon render with `image-rendering: pixelated`.

## Components

### Game Menu (signature)
The primary call to action. A Panel Plum box with a 4px Paper Cream border and the Game Frame, holding 48px-tall Pixelify rows with a Figtree hint on the right.
- **Selected:** Selection Amber bar, Burnt Ink text and hint, and a blinking triangle cursor (steps(2), 1.1s) at the left.
- **Hover / Focus:** the bar moves to the hovered or focused row; the default row gives it up. Focus uses the bar itself instead of an outline.
- **Entry:** box opens with a stepped scaleY, rows fade in 70ms apart.

### Buttons: HUD Keys
Tactile keyboard keys. Square, 36px tall, Key Face with a Key Drop, Pixelify 1rem.
- **Hover:** Key Face Hover. **Active:** sinks 2px.
- **On (toggle pressed):** Paper Cream face, ink text.
- **Go (Focar):** Selection Amber face, Burnt Ink text; hover lifts to Lamp Amber.

### Chips (HUD)
Panel Plum, 3px Panel Edge border, Chip Drop, Pixelify label, 40px min height. Link chips turn border and text Lamp Amber on hover. The language switch is a chip holding two inner buttons; the active one is Paper Cream with ink text.

### Dialog Boxes (signature)
Cream paper with a 4px ink border inside a 4px cream ring and a dropped slab. Dialog titles in Pixelify 700; body text in Figtree with a slightly lifted ink (#3d3249). The hero tip dialog alone carries a nameplate ("Dica": Panel Plum tab, Lamp Amber Pixelify, top-left, overlapping the border) naming who is speaking; feature dialogs have none. On scroll, scene dialogs open like a game textbox (clip-path reveal in 6 steps). FAQ items are dialogs as `<details>`, with the question in Pixelify and a pixel triangle disclosure.

### Cards / Containers
- **Save Slot:** screenshot plus Pixelify name under it, Panel Plum, 3px Panel Edge border, square. Hover lifts 4px and turns the border Lamp Amber.
- **Screenshot Frame:** 4px Panel Edge border, Frame Drop, mood stage color behind.
- **Player Frame:** the screenshot frame's border and drop around a Panel Plum panel (padding clamp(28px, 4vw, 48px), 14px gap) instead of an image: the track title in Pixelify 700 at the Title step Lamp Amber, a Dim Cream meta line (max 34ch), and a Go key (48px tall, 1.1875rem) that toggles play. Pressed (`aria-pressed="true"`), the key turns Paper Cream with ink text, like an On key.
- **Timer Panel:** Panel Plum, 3px Panel Edge border, 4px Chip Drop, 12px padding, Lamp Amber tabular numerals.
- **Lock Box ("Continuar?"):** Panel Plum with the Game Frame over a 78% night scrim; holds a game menu.

### Navigation
HUD chips across the top: brand chip (pixelated icon, name, Dim Cream version) left; section chips, GitHub, and language switch right. Under 1100px only the FAQ chip and language switch remain; under 420px only the language switch.

### Legal pages
Privacy and terms share `styles.css`: the same HUD chips (Início, Privacidade, Termos; the current page carries `aria-current` and a Lamp Amber border; chips never hide here and wrap under the brand on phones), a 72ch reading column, Headline title with the Desk Wood drop, Title-step section headings in Lamp Amber, Figtree body, the summary in a dialog box, and the shared footer.

### Share card
`site/og-card.png` (1200x630) is the title screen in miniature: logo, lead, one selected menu row, the URL, the night room bleeding right and a "Dica" dialog. Its source is `.impeccable/og/og-card.html`; copy it into `site/` to capture it, then remove it.

## Do's and Don'ts

### Do:
- **Do** put the primary action in a game menu row with the Selection Amber bar and blinking cursor; keep exactly one selected row per menu.
- **Do** frame new boxes with solid 3-4px borders and a zero-blur offset drop from the shadow vocabulary.
- **Do** set game chrome in Pixelify Sans and readable sentences in Figtree.
- **Do** use stepped `steps()` motion for UI the game would draw, and gate all motion behind `prefers-reduced-motion: no-preference`.
- **Do** render screenshots and pixel art with `image-rendering: pixelated` and sit them on the current mood's stage color.

### Don't:
- **Don't** round corners; every box, chip, key, and frame is square.
- **Don't** use blurred shadows, glow halos, or gradients on UI boxes (the stage shade and the stage's bottom mask fade are the only gradients, and they belong to the room).
- **Don't** fill large surfaces with Selection Amber or Lamp Amber; amber is for the selected row, titles, numerals, and links.
- **Don't** use the dialog nameplate as a section label above a heading; it names a speaker inside a dialog.
- **Don't** draw cursors or disclosure arrows with icon fonts or text glyphs; use CSS pixel triangles.
