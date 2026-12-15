# Desktop Library (lot 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From 1280 px, the library page gets an inline sticky toolbar, a fluid 7-column grid, no A–Z index, table list views and a Spotify-style songs table.

**Architecture:** `LibraryItemsPage.vue` (774 lines) keeps its data and state; the new desktop pieces are
presentational components fed by props and emitting events: `LibraryToolbar`, `LibraryTable`, `SongTable`
(all in `src/components/library/`). Pure rules live in `src/utils/libraryView.ts`. The page picks
desktop or mobile pieces with `useDesktopLayout().desktop`; below 1280 px nothing changes.

**Tech Stack:** Vue 3 `<script setup>`, Tailwind v4, Reka UI (`@/components/ui/dropdown-menu`), vue-i18n, Vitest + test-utils.

**Spec:** `docs/superpowers/specs/2026-12-14-desktop-layout.md` (Lot 3 + Global rules). Mockup: `design-mockups/desktop/3-library.html`.

## Global Constraints

- Desktop = `useDesktopLayout().desktop` (≥ 1280 px, Tailwind `xl`). Below it the page is unchanged.
- All copy through i18n (fr + en); `hardcodedText.test.ts` must stay green. Lucide icons, stroke 1.8. Theme tokens only.
- Toolbar: Téléchargés, Non vus (Favoris for music), Genres menu (checkboxes, label "Thriller +1"), Réinitialiser when a filter is on; right side: Trier menu, order toggle ↑↓, grid/list switch.
- Grid: 7 per row, min 180 px, gap 24 px. No A–Z index on desktop.
- Songs table: `# · Titre (cover, artist) · Album · ♥ · Durée`, sortable headers, row hover turns # into ▶, current track in blue, double-click plays, context menu kept; no sort menu nor grid/list switch on that tab. "Tops" keeps its screen.

## Review Focus

- Resize across 1280 px on a library: toolbar ↔ chips + sheet, A–Z index, songs table ↔ song list swap live and keep the filters, sort and loaded items.
- State saved on a phone (Favoris on a film library, a song-only sort) then opened on desktop: visible and clearable; a song-only sort never reaches a tab that cannot use it.
- Offline: Téléchargés locked on, Playlists/Tops hidden, no ♥ column (no server to write to).
- Plex: the new track sorts (`album.titleSort`, `duration`) are accepted by the server.
- Long titles, many genres, missing year/duration/date: cells truncate, empty cells stay empty, no "undefined".

---

### Task 1: Sort songs by album and duration

**Files:**
- Modify: `src/domain/query.ts`, `src/backends/jellyfin/catalog.ts`, `src/backends/plex/catalog.ts`, `src/utils/offlineLibrary.ts`
- Create: `src/utils/libraryView.ts`
- Test: `src/backends/jellyfin/backend.test.ts`, `src/backends/plex/catalog.test.ts`, `src/utils/offlineLibrary.test.ts`, `src/utils/libraryView.test.ts`

**Interfaces:**
- Produces: `SortField` gains `'album' | 'duration'`; `SONG_SORTS: SortField[] = ['title', 'album', 'duration']`;
  `sortForView(songs: boolean, by: SortField): SortField` (song-only field outside songs → `'title'`).

- [ ] **Step 1: Failing tests**
  - Jellyfin: browse with `view: 'tracks', sort: { by: 'album', order: 'asc' }` → params `sortBy: 'Album'`; `duration` → `'Runtime'`.
  - Plex: `album` → `sort: 'album.titleSort:asc'`; `duration` desc → `'duration:desc'`.
  - Local: tracks sorted by `albumTitle` (missing sorts first, ties by name) and by `durationMs`.
  - `sortForView(false, 'album')` → `'title'`; `sortForView(true, 'album')` → `'album'`; `sortForView(false, 'dateAdded')` → `'dateAdded'`.
- [ ] **Step 2: Run** `npx vitest run src/backends src/utils/offlineLibrary.test.ts src/utils/libraryView.test.ts` — Expected: FAIL (type errors / missing module).
- [ ] **Step 3: Implement** the maps (Jellyfin `Album`, `Runtime`; Plex `album.titleSort`, `duration`; local `albumTitle ?? ''` lowercased, `durationMs ?? 0`) and `libraryView.ts`. In the page, `restoreLibraryState` also accepts `SONG_SORTS`, and `selectMusicTab` applies `sortForView`.
- [ ] **Step 4: Run** the same command — Expected: PASS. `npx vue-tsc --noEmit` clean.
- [ ] **Step 5: Commit** `feat(library): sort songs by album and duration`

### Task 2: Desktop toolbar

**Files:**
- Create: `src/components/library/LibraryToolbar.vue`, `src/components/library/LibraryToolbar.test.ts`
- Modify: `src/utils/libraryView.ts` (+ test), `src/pages/LibraryItemsPage.vue`, `src/locales/{fr,en}.json`

**Interfaces:**
- Consumes: `SortField`.
- Produces: `SORT_OPTIONS` moved from the page to `libraryView.ts` (same values/labels);
  `genresLabel(selected: string[]): { first: string; more: number } | null`;
  `LibraryToolbar` props `{ music: boolean; songs: boolean; offline: boolean; downloaded: boolean; unplayed: boolean;
  favorites: boolean; genres: string[]; selectedGenres: string[]; sortBy: SortField; sortOrder: 'asc' | 'desc'; viewMode: 'grid' | 'list' }`,
  emits `toggleDownloaded`, `toggleUnplayed`, `toggleFavorites`, `toggleGenre: [string]`, `reset`, `sort: [SortField]`, `order: ['asc' | 'desc']`, `view: ['grid' | 'list']`.
- i18n: `library.sortLabel` ("Trier :" / "Sort:"), `library.order` ("Ordre : {order}" / "Order: {order}"),
  `library.view.label|grid|list` ("Affichage", "Grille", "Liste" / "View", "Grid", "List"), `library.genresMore` ("+{n}").

- [ ] **Step 1: Failing tests** (`LibraryToolbar.test.ts`, menus opened with `keydown Enter` on the trigger, `attachTo: document.body`, items queried in `document.body`):
  - video: Téléchargés + Non vus shown, no Favoris; music: Favoris, no Non vus.
  - Genres button text: none → `t('library.genres')`; `['Thriller']` → "Thriller"; `['Thriller','Drame']` → "Thriller +1".
  - Réinitialiser absent with nothing on; present when any of downloaded / unplayed / favorites / genres is on; click emits `reset`.
  - Genres menu: checkbox item "Drame" emits `toggleGenre('Drame')`; sort menu radio "Date d'ajout" emits `sort('dateAdded')`; trigger reads "Trier : Nom".
  - Order toggle with `asc` emits `order('desc')`, aria-label `t('library.order', { order: t('library.ascending') })`.
  - View switch: current has `aria-pressed="true"`; List emits `view('list')`.
  - `songs: true`: no sort menu, no order toggle, no view switch. `offline: true`: Téléchargés disabled and pressed.
  - `genresLabel` unit tests in `libraryView.test.ts`.
- [ ] **Step 2: Run** `npx vitest run src/components/library src/utils/libraryView.test.ts` — Expected: FAIL (missing module).
- [ ] **Step 3: Implement.** Toolbar row: `sticky top-[var(--sat,env(safe-area-inset-top,0px))] z-10 bg-background py-3`, pressed chips use the existing `Toggle variant="outline"`; menus with `DropdownMenu` (checkbox items for genres, radio group for sort); order toggle shows `ArrowUpNarrowWide` / `ArrowDownWideNarrow`; view switch is a two-button segmented control. Page: `<LibraryToolbar v-if="desktop && !showCharts">` replaces the chips section on desktop (the sheet stays for phones). Desktop reset = `resetQuickFilters()`: clears downloaded (not when offline), unplayed, favorites, genres; sort and view stay.
- [ ] **Step 4: Run** the same command — Expected: PASS; then `npx vitest run src/i18n` PASS.
- [ ] **Step 5: Commit** `feat(desktop): inline library toolbar`

### Task 3: Fluid grid, no A–Z on desktop

**Files:**
- Modify: `src/utils/libraryView.ts` (+ test), `src/pages/LibraryItemsPage.vue`, `src/pages/libraryItemsCard.test.ts`

**Interfaces:**
- Produces: `showAlphaIndex(o: { desktop: boolean; charts: boolean; sortBy: SortField; count: number; hasMore: boolean; letter: string }): boolean` (today's rule, plus `false` on desktop).

- [ ] **Step 1: Failing tests:** `showAlphaIndex` → false on desktop, today's cases unchanged below; source test in `libraryItemsCard.test.ts`: the grid `<ul>` carries `xl:grid-cols-[repeat(auto-fill,minmax(max(180px,calc((100%-144px)/7)),1fr))]` and `xl:gap-6`.
- [ ] **Step 2: Run** `npx vitest run src/utils/libraryView.test.ts src/pages/libraryItemsCard.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; card title `xl:text-body`, year `xl:text-caption` (same as Home); posters at desktop request `{ width: 300, height: 450 }` / `{ width: 300, height: 300 }`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): fluid library grid without the A–Z index`

### Task 4: Table list view

**Files:**
- Create: `src/components/library/LibraryTable.vue`, `src/components/library/LibraryTable.test.ts`
- Modify: `src/pages/LibraryItemsPage.vue`, locales

**Interfaces:**
- Props `{ items: MediaItem[]; variant: 'video' | 'albums' | 'playlists' | 'artists' }`; rows link with the page's `itemRoute` rule (moved to `libraryView.ts` as `itemRoute(item)`).
- Columns: video `Titre · Genre · Année · Durée · Ajouté le`; albums `Album · Artiste · Année`; playlists `Playlist · Contenu`; artists `Artiste · Albums`. **Optional columns (Contenu, Albums) appear only when a row has the value** (servers don't always send counts).
- i18n `library.table.{title,genre,year,duration,added,album,artist,playlist,content,albums}`.

- [ ] **Step 1: Failing tests:** headers per variant; a movie row shows its first genre, year, `formatDuration`, and `addedAt` as `Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })`; missing values render empty cells; the title cell links to `itemRoute`; Contenu/Albums hidden when no row has a count; played and downloaded marks show in the title cell.
- [ ] **Step 2: Run** `npx vitest run src/components/library/LibraryTable.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** (`table-fixed`, cells `truncate`, 40 px thumbs 2:3 or square, round for artists, whole row clickable, albums rows wrapped in `MusicContextMenu` like the grid). Page: desktop list view uses it; phones keep today's list.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(desktop): library list as a table`

### Task 5: Songs table

**Files:**
- Create: `src/components/library/SongTable.vue`, `src/components/library/SongTable.test.ts`
- Modify: `src/pages/LibraryItemsPage.vue`, locales

**Interfaces:**
- Consumes: `SONG_SORTS`, `SortField`.
- Props `{ songs: Track[]; currentId?: string; sortBy: SortField; sortOrder: 'asc' | 'desc'; canFavorite: boolean }`;
  emits `play: [number]`, `sort: [{ by: SortField; order: 'asc' | 'desc' }]`, `favorite: [Track]`.
- i18n `library.table.{number,like}`, reuse `common.play`.

- [ ] **Step 1: Failing tests:**
  - headers `# · Titre · Album · ♥ · Durée`; Durée header is a clock icon with an aria-label; `aria-sort` on the sorted column.
  - clicking the sorted header flips the order; another header emits `{ by, order: 'asc' }`.
  - double-click on row 3 emits `play(2)`; Enter on a focused row too; the ▶ button in the # cell emits `play`.
  - the row of `currentId` has its title in `text-accent-purple`.
  - ♥ toggles emit `favorite(song)`; `canFavorite: false` hides the ♥ column.
- [ ] **Step 2: Run** `npx vitest run src/components/library/SongTable.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; rows `select-none`, wrapped in `MusicContextMenu :target="trackTarget(song)" :track="song"`. Page: on desktop the songs tab uses it; `favorite` sets `song.user.favorite` at once and undoes it with a toast if `userData.setFavorite` fails; `canFavorite` = online and `capabilities.favorites`.
- [ ] **Step 4: Run** — Expected: PASS; full suite `npx vitest run` and `npx vue-tsc --noEmit` clean.
- [ ] **Step 5: Commit** `feat(desktop): Spotify-style songs table`

### Task 6: Docs and visual check

- [ ] DESIGN.md: library toolbar, fluid grid, tables, songs table; A–Z index phones/tablets only.
- [ ] Real server in Orca at 2134 / 1300 / 1024 px, night and day: films grid + table, genre menu, sort menu, music albums / artists / songs / playlists, offline toggle.
- [ ] `npm run build` OK; `docs/session-progress/2026-12-14-desktop-library.md`.
- [ ] Commit `docs(desktop): library lot docs and progress`
