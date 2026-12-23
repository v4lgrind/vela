---
name: Vela
description: A Jellyfin client for Android where the user's own media are the stars on a deep black sky.
colors:
  star-blue: "#2f9bff"
  star-blue-soft: "#5bb0ff"
  star-blue-day: "#1f6fe0"
  harbor-ink: "#04121f"
  void-black: "#000000"
  night-surface: "#121417"
  night-raised: "#1a1e23"
  night-hover: "#16191e"
  night-line: "#20242b"
  night-line-strong: "#2a2f37"
  night-input-line: "#232830"
  starlight: "#ffffff"
  moon-text: "#c7ced6"
  haze-text: "#9aa3ad"
  dust-text: "#6b7280"
  foreground-dark: "#e6eaee"
  alert-coral: "#ff6b6b"
  destructive-dark: "#7f1d1d"
  day-background: "#eef1f5"
  day-surface: "#ffffff"
  day-hover: "#e7ebf1"
  day-muted: "#f4f6f9"
  day-line: "#e3e6ea"
  day-heading: "#0b1220"
  day-text: "#46505e"
  day-muted-text: "#5a6573"
typography:
  headline:
    fontFamily: "Outfit Variable, Outfit, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.15
  headline-wide:
    fontFamily: "Outfit Variable, Outfit, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1.15
  title:
    fontFamily: "Outfit Variable, Outfit, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "Outfit Variable, Outfit, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  control:
    fontFamily: "Outfit Variable, Outfit, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.43
  caption:
    fontFamily: "Outfit Variable, Outfit, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "Outfit Variable, Outfit, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.3
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  bar: "25px"
  full: "9999px"
spacing:
  rail-gap: "12px"
  gutter: "16px"
  gutter-wide: "24px"
  gutter-desktop: "clamp(24px, 2.5vw, 48px)"
  section: "32px"
  target: "44px"
components:
  button-primary:
    backgroundColor: "{colors.star-blue}"
    textColor: "{colors.harbor-ink}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.night-raised}"
    textColor: "{colors.starlight}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.foreground-dark}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-icon-round:
    backgroundColor: "{colors.night-raised}"
    textColor: "{colors.starlight}"
    rounded: "{rounded.full}"
    size: "44px"
  input:
    backgroundColor: "{colors.void-black}"
    textColor: "{colors.foreground-dark}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "44px"
  chip:
    backgroundColor: "{colors.night-hover}"
    textColor: "{colors.moon-text}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "36px"
  chip-selected:
    backgroundColor: "{colors.star-blue}"
    textColor: "{colors.harbor-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "36px"
  poster-card:
    backgroundColor: "{colors.night-raised}"
    rounded: "{rounded.xl}"
    width: "128px"
  nav-bar:
    textColor: "{colors.dust-text}"
    typography: "{typography.label}"
    rounded: "{rounded.bar}"
    height: "66px"
  nav-item-active:
    textColor: "{colors.star-blue}"
    typography: "{typography.label}"
  list-row:
    textColor: "{colors.starlight}"
    typography: "{typography.body}"
    padding: "8px 16px"
    height: "48px"
---

# Design System: Vela

## Overview

**Creative North Star: "The Night Sky"**

Vela's logo is a sail traced in stars on a deep night background, and the interface follows the same idea. The background is true black (#000000) so OLED screens switch off around the content. Surfaces are only a few steps lighter, like the darker parts of the sky. The bright things on screen are the user's own posters, backdrops and album covers. One blue, Star Blue, is the only colored light in the chrome. It marks where you are, what is selected and what is playing next.

The mood is **premium and cinematic, but calm**. Big blurred backdrops and full-bleed hero art give the detail and player screens a screening-room depth. Everything else stays quiet: two type weights doing most of the work, no ornament, no second accent. Density is comfortable rather than compact. Rails of posters swipe edge to edge, sections breathe 32px apart, and every control is at least 44px.

A day theme (`html.light`) mirrors the system on a cool grey-white field with a deeper Star Blue. It is fully supported, but the night theme is the reference: design there first, then confirm the day theme stays readable.

**Key Characteristics:**
- True-black canvas, tonal surfaces, media artwork as the only rich color.
- A single blue accent for state and action; text and icons on blue use Harbor Ink.
- One typeface (Outfit Variable): bold page titles, semibold section titles, regular body.
- Soft, rounded, touchable forms: pills for actions and chips, 12px corners for media.
- Content is flat; only the floating chrome (bottom bar, rail, mini player, sheets, dialogs) blurs and casts a shadow.

## Colors

A near-monochrome night palette with a single star-blue accent; the media artwork supplies all other color.

### Primary
- **Star Blue** (#2f9bff): the brand accent, taken from the logo's blue stars. Used for the active nav tab, selected chips and toggles, primary buttons, progress and "See all" links, focus rings and download badges. In the day theme it becomes **Star Blue Day** (#1f6fe0) for contrast on white.
- **Star Blue Soft** (#5bb0ff): the lighter tint for hover or secondary emphasis on accent-colored text and icons.
- **Harbor Ink** (#04121f): the logo's background navy. Used for text and icons placed on a Star Blue fill. In the day theme, text on blue is white.

### Neutral
- **Void Black** (#000000): the page background in the night theme. It is pure black on purpose so OLED pixels switch off.
- **Night Surface** (#121417): cards, popovers, sheets and dialogs.
- **Night Raised** (#1a1e23): poster placeholders, secondary buttons, raised tiles.
- **Night Hover** (#16191e): pressed and hover states, and the unselected chip fill.
- **Night Line** (#20242b) / **Night Line Strong** (#2a2f37) / **Night Input Line** (#232830): hairline borders, from resting to hovered, plus the input stroke.
- **Starlight** (#ffffff): headings and the strongest labels.
- **Foreground** (#e6eaee): the default foreground on Void Black.
- **Moon Text** (#c7ced6): body copy.
- **Haze Text** (#9aa3ad): secondary text, metadata, captions.
- **Dust Text** (#6b7280): inactive nav labels, chevrons, tertiary hints.
- **Alert Coral** (#ff6b6b): errors and destructive list rows. **Destructive** (#7f1d1d) fills destructive buttons.
- **Day theme:** Day Background (#eef1f5), Day Surface (#ffffff), Day Hover (#e7ebf1), Day Muted (#f4f6f9), Day Line (#e3e6ea), Day Heading (#0b1220), Day Text (#46505e), Day Muted Text (#5a6573).

### Named Rules
**The One Star Rule.** Star Blue is the only chromatic color in the interface chrome. Don't add a second accent. Color beyond the blue comes from the artwork only.

**The Ink-on-Blue Rule.** Anything placed on a Star Blue fill uses Harbor Ink (#04121f) in the night theme and white in the day theme, never mid-grey.

**The Legacy Tokens Note.** `main.css` still defines `accent-orange`, `accent-teal`, `accent-green`, `rating`, and `--radius-card/button/input`. They are unused leftovers, not part of the system. Don't adopt them; remove them when convenient. `accent-purple` is a historical name that now holds Star Blue.

## Typography

**Display Font:** Outfit Variable (with Outfit, -apple-system, Segoe UI, Roboto, sans-serif)
**Body Font:** Outfit Variable (same stack)

**Character:** One geometric sans with soft, round letters across the whole app. Hierarchy comes from size and weight, never from a second family. The roundness matches the pill-shaped controls and the star-dot logo.

### Hierarchy
- **Headline** (700, 28px, 1.15; 34px at ≥ 1024px): page titles (`text-page` / `text-page-wide`). Clamped to two lines, or one line in compact headers (20px).
- **Title** (600, 17px, 1.3; 22px / 1.25 at ≥ 1280px): section headings above rails and lists (`text-section`, `text-section-desktop`), empty-state titles.
- **Body** (400, 15px, 1.45): list rows, descriptions, settings labels (`text-body`). Overviews keep to about 65ch.
- **Control** (500, 14px): button and input text.
- **Caption** (400–500, 13px, 1.35): metadata lines, subtitles under page titles, "See all" links, chips (`text-caption`).
- **Label** (500, 11px, 1.3): nav-bar and rail labels, small badges (`text-label`).

### Named Rules
**The Scale-Token Rule.** Use the named type tokens (`text-page`, `text-section`, `text-body`, `text-caption`, `text-label`), not ad-hoc Tailwind sizes. `cn()` / tailwind-merge has been taught these names; raw `text-xl`/`text-sm` on headings is drift.

**The Three-Weight Rule.** Weights are 700 for page titles, 600 for section titles and emphasis, 500 for controls and labels, and 400 for reading text. Nothing lighter than 400 and nothing heavier than 700.

## Layout

- **Page frame:** `AppPage` adds a 16px side gutter on phones, 24px at ≥ 768px and `clamp(24px, 2.5vw, 48px)` at ≥ 1280px (`gutter-desktop`), plus top padding of the status-bar inset + 12px. Content pages can cap at 1200px centered.
- **Sections:** `Section` stacks with a 32px gap (`spacing-section`); the header row has the title on the left and an optional action or "See all" link (44px tall) on the right.
- **Media rails:** `MediaRail` bleeds out to the screen edges (`-mx-gutter`), keeps a 12px gap between cards and snaps each card to the gutter (`snap-x`, `scroll-px-gutter`). On phones and tablets rails swipe and have no arrow buttons. At ≥ 1280px a rail given a `shape` stops bleeding and shows whole cards only: posters and squares 7 per row, at least 180px; 16:9 cards 5 per row, at least 280px; 24px gap; the count steps down with the content width (container queries). Every desktop rail gets 44px round arrows on hover (Night Surface, hairline, floating shadow), centered on the artwork, hidden at either end; one click scrolls one page. Section headers then carry a "See all" link with an arrow on the right.
- **Grids:** library grids use 2:3 poster cells (128px wide in rails, 144px at ≥ 640px). Library tiles on Home are 16:9.
- **Navigation chrome:** on phones and portrait tablets, a floating bottom bar inset 12px from each side and floating 4px above the gesture inset. At ≥ 1024px (landscape tablet) it becomes a 72px left rail that starts below the status bar.
- **Desktop shell (≥ 1280px):** a left sidebar (240px wide from 1440px, a 72px icon rail below; the user can force either, remembered), a full-width 88px player bar at the bottom in place of the mini player, and a 360px queue/lyrics panel on the right that pushes the page instead of covering it. The page keeps clear of all three (`desktopContentStyle`).
- **Safe areas:** always use `safe-pt / safe-pb / safe-pl / safe-pr` or `var(--sat|--sab|--sal|--sar)`. The native activity injects the measured insets; `env()` is only the fallback.
- **Edge-to-edge:** hero backdrops run under the status bar. Page content never does.

## Elevation & Depth

Depth comes from tone, not shadow. Content sits flat on Void Black, and cards and tiles separate by stepping up one surface tone (Night Surface → Night Raised). Detail and player screens add atmosphere with a blurred full-bleed backdrop that fades into the page background (`item-page-overlay`, `audio-player-bg`). Only the chrome that floats above content gets blur and a shadow.

### Shadow Vocabulary
- **Floating bar** (`box-shadow: 0 8px 30px -12px rgba(0,0,0,0.5)` + `backdrop-blur-xl` over `rgba(18,20,23,0.65)`): the bottom nav bar. The rail uses the same blur and fill, plus a right border instead of a shadow.
- **Sheet / mini player** (`box-shadow: 0 -8px 32px rgba(0,0,0,…)`): sheets and the mini audio player rising from the bottom.
- **Dialog** (`box-shadow: 0 20px 60px rgba(0,0,0,…)`): modal dialogs.
- **Over-image control** (`bg-black/40` + `backdrop-blur-md`, no shadow): back and action buttons placed on hero art.

### Named Rules
**The Floating Chrome Rule.** Only overlay chrome may cast a shadow or blur what's behind it: the nav bar, rail, mini player, sheets, dialogs, menus and controls over images. Cards, rows and sections stay flat and separate by tone.

**The Dark Screening Rule.** Backdrops are blurred and faded into the background; they never compete with the foreground title or controls.

## Shapes

Soft and rounded throughout, with pills for anything you tap and gentle 12px corners for media.

- **Pills (9999px):** icon buttons, chips, segmented controls, badges, the active-tab highlight in the rail, progress tracks.
- **Media corners (12px):** posters, episode thumbnails, library tiles and their skeletons.
- **Containers (16px):** sheets, dialogs, larger panels (`rounded-2xl`); bottom sheets round only their top corners.
- **The bar (25px):** the floating bottom nav, a one-off radius that sits between a card and a pill.
- **Controls (6px):** default text buttons and inputs (shadcn `rounded-md`). Use 8px only for the focus outline.
- Borders are 1px hairlines in Night Line. Images clip to their container radius (`overflow-hidden`).

## Components

### Buttons
Soft and touchable: comfortable to press, with quiet press feedback.
- **Shape:** gently rounded (6px); icon buttons are usually round pills.
- **Size:** 44px tall by default (`h-11`), with icon buttons 44×44. Small buttons are 40px, small icon buttons 36px, and those need an expanded hit area.
- **Primary:** Star Blue fill, Harbor Ink text (500, 14px), 16px side padding.
- **Secondary:** Night Raised fill with a faint white border (15% opacity), white text.
- **Ghost:** almost transparent with a Night Input Line stroke. This is the default for header back buttons (round).
- **Over image:** 40% black with a medium backdrop blur and white icon; no border.
- **Press:** scales to 0.95–0.97 and drops opacity to 0.75–0.9 over about 80–200ms. A global `button:active` opacity fallback covers unstyled buttons.
- **Focus:** a 2px Star Blue outline, 2px offset, 8px radius (D-pad and keyboard).

### Chips
- **Style:** filter chips are pill toggles, 36px tall (with an invisible 44px hit area), Night Hover fill, Night Line border, Moon Text caption.
- **Selected:** Star Blue fill and border, Harbor Ink text.
- **Segmented control:** a pill track (Night Hover with a 4px inset) holding 36px pill segments; the selected segment fills.

### Cards / Containers
- **Poster card:** a 2:3 image, 12px corners, Night Raised placeholder behind the lazy-loaded image (an item without artwork keeps that Night Raised tile with its kind's Lucide icon centered in Dust Text at 60%, stroke 1.5: no emoji, no "No Image" text), title below in caption size. Badges sit in the top corners: a Star Blue circle for "downloaded" or "watched", a spinner while downloading.
- **Library tile:** 16:9 artwork with 12px corners and the library name over a bottom fade.
- **"See all" tile:** the last cell of a rail, a translucent white fill at 5% with a 10% white border, an arrow and a caption label.
- **Shadow strategy:** flat (see the Floating Chrome Rule). Pressing scales to 0.97; hover lift is for desktop only.

### Inputs / Fields
- **Style:** 44px tall, 6px corners, 1px Night Input Line stroke, Void Black fill, 14px text, Haze Text placeholder.
- **Focus:** a 2px Star Blue ring with a 2px offset.
- **Disabled:** 50% opacity, not-allowed cursor.

### Navigation
- **Bottom bar (phones, portrait tablets):** a floating pill bar (66px, 25px radius) with frosted Night Surface at 65% opacity, an extra-large backdrop blur, a hairline border and the floating shadow. It has five equal tabs (Home, Library, Search, Downloads, Settings): a 22px Lucide icon (stroke 1.8) over an 11px label. Inactive tabs use Dust Text; the active tab uses Star Blue.
- **Rail (≥ 1024px):** 72px wide with the same frosted fill and a right hairline. The active tab gets a 56×32 Star Blue pill highlight at 12% opacity behind the icon only.
- **Desktop sidebar (≥ 1280px):** brand and collapse button, a search field (`Ctrl K`, replaces the Search tab), Home, Library, Downloads, Settings, then a "My libraries" group linking each library grid. Collapsed, it shows icons only with tooltips. Inside a library grid only that library is active.
- **Desktop player bar:** Night Surface fill and a top hairline, three zones: cover (opens the full-screen player), title, artist · album links and favorite; transport (44px play button) over a seekable progress bar; lyrics, queue, Cast/AirPlay, sleep timer and volume. Lyrics and queue toggle the side panel and turn Star Blue when open.
- **Active section:** the tab of the section you came from stays active on detail pages.
- **Page header:** a round ghost back button (44px), then the title and an optional caption subtitle, with actions on the right.

### List Rows
- **Style:** at least 48px tall with 16px side padding: an optional 20px icon (stroke 1.8), a body-size label, a caption-size value in Haze Text and a Dust Text chevron when the row is tappable. Destructive rows use Alert Coral and drop the chevron.

### Library (desktop, ≥ 1280px)
- **Toolbar:** sticky under the header, instead of the phone chips and sort/filter sheet. Left: Téléchargés, Non vus (Favoris in music), a Genres menu (checkbox items; the button reads "Thriller +1") and a Réinitialiser link while a filter is on (sort and view stay). Right: a "Trier : …" menu, the order toggle (↑/↓ icon) and a grid/list segmented switch. Chips and menu buttons share the outline toggle style; menu highlight uses `surface-hover` so it reads in both themes.
- **Grid:** 7 columns of at least 180px with a 24px gap (`repeat(auto-fill, minmax(max(180px, (100% - 144px) / 7), 1fr))`); titles 15px, years 13px. No A–Z index on desktop: it stays a phone/tablet control.
- **Tables (list view):** films and series `Titre · Genre · Année · Durée · Ajouté le`; albums `Album · Artiste · Année`; playlists and artists add their count column only when the server sends it. 40px thumbnails (2:3, square, round for artists), hairline rows, `surface-hover` on hover, the whole row opens the item.
- **Songs table:** `# · Titre (cover, artist) · Album · ♥ · Durée` (clock header). Titre, Album and Durée headers sort (second click flips the order). On hover or keyboard focus the number becomes ▶; double-click or Enter plays from that song; the playing song is Star Blue; ♥ shows on hover (always when liked) and is hidden offline; right click keeps the music menu. No sort menu nor view switch on that tab.

### Detail (desktop, ≥ 1280px)
- **Hero:** full-bleed backdrop, `min-height: clamp(520px, 72vh, 900px)`, faded into the background from the bottom and behind the info on the left (theme tokens). Without fan art the cover, blurred, is the backdrop; an episode keeps its still sharp. Cover on the left (`clamp(220px, 14vw, 320px)`: 2:3 poster, square for music, none for episodes), then breadcrumb, title `clamp(40px, 3.2vw, 64px)`, facts with outlined tags, actions (pill primary, 50px glass round buttons, accent when on), progress, overview ≤ 70ch, 32px genre pills, uppercase credit labels. The blocks are the phone ones (`createReusableTemplate`), laid out by `DetailHero`.
- **« Depuis le début »:** next to « Reprendre à … » for a started movie or episode, on every size; opens the player at 0 (offline too).
- **Series:** season tabs (the next-up season open first) and the episode grid inline, « Télécharger la saison N » on the section head. Cards: 16:9 still `clamp(200px, 12vw, 280px)`, É#, title, duration, 3-line synopsis, watched/downloaded marks, progress; ▶, download and watched show on hover with a mouse and stay visible on touch tablets. The season page uses the same grid.
- **Album / playlist:** the songs table, album mode for albums (`# · Titre · ♥ · Durée`, track numbers, no cover, no sorting), playlists keep covers in their own order. « Autres albums de <artiste> » is a square rail on every size.
- **Rails:** cast as round photos (10 per row of 120px+, then 8, 6, 5, 4 so every photo stays whole; faces framed at 30 % of the portrait), « Dans la même veine » shaped like the home poster rails.

### Television (Android TV, dark theme only)
- **Page:** 1280 x 720 CSS px whatever the screen's definition; Android's own 960 x 540 looked too big on a television. The player follows. Pages of their own (`Tv*.vue`), content 28px from the menu and 48px from the right. No blur, no shadow, no sticky bar.
- **Text:** seen from the sofa, so larger than on phones: 40px titles on sign-in pages, 36px page titles, 22px section titles, 20px list lines, 16px at least for the rest.
- **Focus:** always one element, obvious at a glance. Buttons, list lines and menu entries turn white with black text (`data-tv-button`); posters and avatars get a 4px white ring and grow by 5% (`data-tv-card`). Star Blue marks what is selected, never the focus.
- **Keys:** arrows, OK and Back reach everything. Filters and the menu follow the arrows without OK. Holding OK on a card opens its actions. Back returns to the same element.
- **Menu:** 72px of icons on the left, opens with its labels when the focus enters it.
- **Settings:** one 56px line per setting with its value on the right; OK opens the choices in a centred list; the help of the line sits on the right of the page.
- **Sign-in:** what the step is about on the left, what to do on the right. A code to approve from a phone comes before any typing.

### Empty State
- A centered 48px Lucide icon in Dust Text (stroke 1.5), a title-size heading, body text in Haze Text (max ~24rem) and an optional action.

### Hero (detail page)
- A full-bleed blurred backdrop under the status bar, faded into the background by `item-page-overlay`. Over-image controls float on it. Title and metadata use theme tokens, never hard-coded white, so the day theme stays readable.

## Do's and Don'ts

### Do:
- **Do** keep the night background pure black (#000000) and separate surfaces by tone (#121417 → #1a1e23).
- **Do** use Star Blue only for state, selection, progress and the primary action, with Harbor Ink on top of it.
- **Do** use the named type tokens (`text-page`, `text-section`, `text-body`, `text-caption`, `text-label`) and the spacing tokens (`gutter`, `gutter-wide`, `gutter-desktop`, `section`).
- **Do** give every tap target at least 44px, expanding the hit area with `after:` insets when the visual is smaller.
- **Do** use 12px corners for media and pills for buttons, chips and badges.
- **Do** check every change in both themes; use theme tokens rather than literal white or black for text.
- **Do** use Lucide icons at a stroke width of 1.8 (1.5 for large empty-state icons).
- **Do** route insets through `safe-*` utilities or `--sat/--sab/--sal/--sar`.

### Don't:
- **Don't** introduce a second accent color, or use the legacy orange/teal/green/rating tokens.
- **Don't** put shadows or blur on content cards, rows or sections; only floating chrome gets them.
- **Don't** add a second typeface or weights outside 400–700.
- **Don't** hard-code white text on hero art; the day theme fades to a light background.
- **Don't** add arrow buttons to media rails on phones and tablets; they swipe and snap (desktop rails get hover arrows).
- **Don't** write user-visible text in components; all copy goes through i18n.
