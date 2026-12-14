# Desktop layout (≥ 1280 px) — spec

Decided with the user in a grilling session on 2026-12-12/14, then validated screen by screen on HTML
mockups: `design-mockups/desktop/1-shell.html`, `2-home.html`, `3-library.html`, `4-detail.html`
(shared `_desktop.css` / `_desktop.js`). The mockups are the visual reference; this file is the
contract. Mobile and portrait/landscape tablets below 1280 px keep today's layout.

## Scope and targets

- Width-based, not platform-based: the desktop layout turns on at a viewport width of **1280 px**
  (Electron desktop app and Android tablets in landscape alike).
- Below 1280 px nothing changes: floating bottom bar under 1024 px, 72 px rail + mini player from
  1024 to 1279 px.
- Design target: 2560×1440 at 100 % OS scaling; checked at 1920 and in a ~1280 px window.
- Night theme is the reference, day theme must stay readable (DESIGN.md rule).

## Lot 1 — Shell

- **Sidebar**, left, full height above the player bar:
  - Wide: **240 px**. Contents, top to bottom: brand (logo + "Vela") with a collapse button;
    a search field ("Rechercher", hint `Ctrl K`), which replaces the Search tab; nav items
    Accueil, Bibliothèque, Téléchargements, Réglages; a "Mes bibliothèques" group listing the
    account's libraries, each linking to its grid.
  - Collapsed: **72 px**, icons only with a tooltip (no labels), search becomes a round icon button.
  - Mode: `auto` (wide from 1440 px, collapsed below) unless the user forced `wide` or `icons`
    with the collapse button; the choice is remembered.
  - Active item: the nav item of the current section; inside a library grid, only that library
    is highlighted (not "Bibliothèque").
- **Player bar**, bottom, **88 px**, full window width (the sidebar stops above it), Night Surface
  fill, top hairline:
  - Left: cover 64 px (hover shows an expand icon; click opens the existing full-screen player),
    title, artist · album (links), heart (favorite).
  - Center (max 720 px or 40 vw): shuffle, previous, play/pause (44 px round, heading-color fill),
    next, repeat; below, a clickable progress bar with elapsed / total times.
  - Right: lyrics, queue, Cast/AirPlay, sleep timer, mute + volume slider.
  - Replaces the mini player at ≥ 1280 px.
- **Side panel**, right, **360 px**, opened by the lyrics / queue buttons (the active one is blue),
  pushes the page (does not overlay). Segmented control "File d'attente" / "Paroles" + close.
  Queue: "En cours" then "Suivant" rows (cover 44 px, title, artist, duration). Lyrics: large
  lines, the current one in heading color.

## Lot 2 — Home

- Hero at the top (~62 vh, 460–860 px), backdrop bleeding to the page edges and fading into the
  background: the latest "continue watching" item (eyebrow "Reprendre", title, episode line, meta,
  3-line overview, progress + time left, "Reprendre" + "Détails"). If nothing to resume: no hero,
  the page keeps its regular header (user decision 2026-12-14, replacing the "latest addition"
  fallback of the mockup). Cast and refresh as over-image buttons.
- The "Reprendre" rail no longer repeats the hero item and disappears when it is empty.
- Rails: arrows ‹ › on hover (hidden at either end, one click = one page), native horizontal scroll
  kept, a "Tout voir" link right of each section title.
- Card sizing: posters/squares **7 per row, min 180 px**; 16:9 cards **5 per row, min 280 px**;
  the count steps down so cards are always whole (container queries).
- Section titles 22 px on desktop.

## Lot 3 — Library

- Header: back, title, count; shuffle button on music libraries.
- Inline sticky toolbar instead of the bottom sheet: Téléchargés, Non vus (Favoris for music),
  Genres menu (checkboxes, label "Thriller +1"), Réinitialiser when a filter is on; right side:
  Trier menu, order toggle ↑↓, grid/list switch.
- Grid: same fluid rule (7 per row, min 180 px).
- No A–Z index on desktop.
- List view is a table: films (Titre, Genre, Année, Durée, Ajouté le), albums, playlists, artists.
- Music "Morceaux": Spotify-style table `# · Titre (cover, artist) · Album · ♥ · Durée`, sortable
  headers, row hover turns # into ▶, current track in blue, double-click plays, context menu kept.
  No sort menu nor grid/list switch on that tab. "Tops" keeps its existing screen.

## Lot 4 — Detail

- Hero ~72 vh: backdrop full bleed; poster (2:3, or square for albums) 220–320 px on the left;
  right: breadcrumb, title (40–64 px), facts line with tags (rating, 4K, HDR, audio), actions,
  progress, overview (≤ 70ch), genre chips, credits (Réalisation / Création, Studio).
  Over-image back, Cast and media-info buttons.
- Movie actions: "Reprendre à hh:mm:ss" (or "Lire") + **"Depuis le début"** (new) + download +
  watched.
- Series page: season tabs and the episode grid inline (cards: 16:9 thumb, É#, title, duration,
  3-line synopsis, watched/downloaded marks, progress), "Télécharger la saison N" link.
- Album: track table (#, Titre + artists, ♥, Durée), "Autres albums de <artist>" rail.
- Cast rail (round photos, 10 per row min 120 px) and "Dans la même veine" rail.

## Global rules

- Page gutter on desktop: `clamp(24px, 2.5vw, 48px)`; content is full width (no 1200 px cap),
  except long text (≤ 70ch). Settings and logs keep their narrow column.
- All copy through i18n (fr + en). Lucide icons, stroke 1.8. Theme tokens only.
- DESIGN.md must be updated: the "no arrows on rails" rule becomes phone/tablet-only, and the
  desktop shell, sizes and hero scale get documented.

## Deferred (out of this work)

- Mobile cover sizes (user: "un peu petites"), and the mobile A–Z index (user dislikes it).
- Full-screen music player redesign for desktop.
