# Desktop detail page (lot 4) — plan

> Execution: skill `plan-execution` — each task in TDD (skill `tdd`), one commit per task, then a
> sub-agent review (`review-loop`) of that task's diff; global `review-loop` on the lot at the end.
> Branch `v4lgrind/desktop-appearance` (worktree already in place), PR #57.

**Goal:** at ≥ 1280 px, the detail page gets a full-bleed ~72 vh hero with the cover on the left and
everything else on the right, episodes inline on series pages, a songs table on albums, and
full-width desktop rails.

**Architecture:** `ItemDetailsPage.vue` keeps one source for every block (title, actions, details) via
VueUse `createReusableTemplate`; on desktop they are laid out by a new `DetailHero` component, on
phones by today's markup (unchanged). New `EpisodeGrid` for series/season episodes; `SongTable` gains
an album mode. Pure choices go to `src/utils/detailView.ts`.

**Tech stack:** Vue 3 `<script setup>`, Tailwind v4 (`xl` = 1280), Reka UI, VueUse 14, vue-i18n, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-desktop-layout.md` (Lot 4 + Global rules), mockup
`design-mockups/desktop/4-detail.html` + `_desktop.css` (`.dhero`, `.ep-grid`, `.rail.people`).

## Global Constraints

- Below 1280 px nothing changes, **except** the user's choices: « Depuis le début » and « Autres albums
  de <artiste> » show everywhere.
- Page gutter `clamp(24px, 2.5vw, 48px)` (`px-gutter-desktop`); content full width; long text ≤ 70ch.
- All copy through i18n (fr + en). Lucide icons, stroke 1.8. Theme tokens only (day theme readable).
- Hit targets ≥ 44 px.

## User decisions (2026-12-15)

1. Hero: full bleed + cover on the left (as the mockup), not a bounded width.
2. Episode page: **no cover** on the left (info aligned on the gutter).
3. « Depuis le début »: **everywhere** (phones too), when a movie/episode has a resume position.
4. Season page kept (same hero, same episode grid, no tabs).
5. « Autres albums de <artiste> »: **everywhere**, without the current album.

## Review Focus

1. Series with no seasons / a season with no episodes: no empty tabs, no empty grid.
2. Series opened with a next-up episode: its season tab is selected; switching tabs fast must not show
   the previous season's episodes (stale response).
3. Album with several album artists / no artist id: the "other albums" rail uses the first artist with
   an id, or is absent.
4. Offline (downloaded-only) detail pages: no network fetch for other albums; tabs work on local seasons.
5. Day theme: hero text sits on the gradient, theme tokens only (no fixed white on the info block).

---

### Task 1: Desktop hero

**Files:** Create `src/components/detail/DetailHero.vue` (+ `.test.ts`), `src/utils/detailView.ts`
(+ `.test.ts`). Modify `src/pages/ItemDetailsPage.vue`, `src/pages/itemDetailsHero.test.ts`, locales.

**Interfaces — produces:**
- `heroCover(kind: MediaItem['kind']): 'poster' | 'square' | 'none'` — album/track/artist/playlist →
  square, episode → none, others → poster.
- `DetailHero` props `{ backdrop: string; cover?: string; coverShape: 'poster'|'square'|'none'; blurBackdrop?: boolean }`,
  slots `top`, default (info column).

- [ ] Test `detailView.test.ts`: `heroCover('episode') === 'none'`, `'album'`/`'artist'`/`'playlist'` → square, `'movie'`/`'series'`/`'season'` → poster.
- [ ] Test `DetailHero.test.ts`: section has `min-h-[clamp(520px,72vh,900px)]`; backdrop `<img>` src = prop;
  cover column absent when `coverShape: 'none'`; `aspect-square` for square, `aspect-[2/3]` for poster;
  `blurBackdrop` adds the blur class; both slots render.
- [ ] Run, see RED. Implement per `.dhero` CSS: backdrop absolute full bleed, fade to `background` at the
  bottom and from the left (tokens), top slot absolute at `top-6 inset-x-gutter-desktop`, inner grid
  `grid-cols-[clamp(220px,14vw,320px)_minmax(0,1fr)] gap-[clamp(32px,3vw,56px)] items-end pt-[120px] pb-10 px-gutter-desktop`,
  info `max-w-[1100px]`; cover `rounded-xl shadow-[0_30px_80px_-20px_rgba(0,0,0,.7)]`.
- [ ] Page: `createReusableTemplate` for `TopButtons`, `HeroTitle` (breadcrumb, h1, artists, facts),
  `HeroActions`, `HeroDetails` (progress, overview, genres, credits); phone markup uses them in place
  (DOM unchanged); `v-if="desktop"` renders `DetailHero` with them. Desktop h1
  `text-[clamp(40px,3.2vw,64px)] leading-[1.05]` still `line-clamp-2`; facts tags outlined
  (`.facts .tag`); actions: primary `h-[50px] rounded-full`, others 50 px round glass; overview `max-w-[70ch]`;
  genre chips 32 px pills; credits labels uppercase 11 px. Cover URL: poster 320×480, square 320×320.
  No backdrop + square art → blurred cover as backdrop (today's cover hero).
- [ ] Sections container: `xl:max-w-none xl:px-gutter-desktop`.
- [ ] Update `itemDetailsHero.test.ts` (title clamp + theme-token checks now cover the reusable `HeroTitle`).
- [ ] Check in the browser at 2134 and 1300 px (movie, series, episode, album, day theme); 1024 unchanged.
- [ ] Commit `feat(desktop): full-bleed detail hero`.

### Task 2: « Depuis le début »

**Files:** Modify `ItemDetailsPage.vue`, `src/utils/detailView.ts` (+ test), locales (`detail.fromStart`).

**Interfaces — produces:** `playerQuery(resumeMs: number, fromStart: boolean): { startMs?: string }` —
`fromStart` → `{ startMs: '0' }` (PlayerPage reads 0 as "no resume"), resume > 0 → rounded ms, else `{}`.

- [ ] Test `playerQuery` (3 cases). RED → implement → GREEN.
- [ ] Button `detail.fromStart` (secondary, next to the primary) only when `isPlayable && resumePositionLabel`
  and the item is video (movie/episode); `playMedia(fromStart = false)` uses `playerQuery`.
- [ ] Source test: the button exists, guarded by `resumePositionLabel`.
- [ ] Verify on the Android native player path that `startMs=0` starts at 0 (read `useNativePlayer`
  stored-position logic; if it resumes anyway, pass an explicit flag and note it in the task report).
- [ ] Commit `feat(detail): play from the start`.

### Task 3: Episodes inline on series and season pages (desktop)

**Files:** Create `src/components/detail/EpisodeGrid.vue` (+ test). Modify `ItemDetailsPage.vue`,
`src/utils/detailView.ts` (+ test), locales (`detail.seasonTab`, `detail.downloadSeason`).

**Interfaces — produces:**
- `initialSeasonId(seasons: Season[], nextUp: Episode | null): string | undefined` — next-up's season if
  listed, else the first season.
- `EpisodeGrid` props `{ episodes: Episode[] }`, emits `open: [Episode]`, `play: [Episode]`, `download: [Episode]`,
  `watched: [Episode]`.

- [ ] Test `initialSeasonId` (next-up season, missing → first, no seasons → undefined).
- [ ] Test `EpisodeGrid`: grid class `grid-cols-[repeat(auto-fill,minmax(min(100%,620px),1fr))]`; card shows
  `É{n}`, title, duration, 3-line synopsis (`line-clamp-3`), watched check when played, progress bar when
  partly played, downloaded icon; click → `open`, ▶ → `play` (not `open`); keyboard Enter → `open`.
- [ ] RED → implement (thumb `clamp(200px,12vw,280px)` 16:9, image 280×158) → GREEN.
- [ ] Page, desktop only: series → season tabs (`aria-pressed` toggles, hidden when one season) +
  « Télécharger la saison N » link (bulk dialog for that season) + `EpisodeGrid`; episodes loaded per tab
  with a request token so a late response for another tab is dropped; offline series use local seasons.
  Season page → `EpisodeGrid` instead of the list. Phones keep the seasons rail / episode list.
- [ ] Browser check on a real series (tabs, next-up season preselected, fast tab switching).
- [ ] Commit `feat(desktop): episodes inline on series pages`.

### Task 4: Album songs table and « Autres albums de <artiste> »

**Files:** Modify `src/components/library/SongTable.vue` (+ test), `ItemDetailsPage.vue`,
`src/utils/detailView.ts` (+ test), locales (`detail.moreFrom`).

**Interfaces — produces:**
- `SongTable` new prop `album?: boolean`: no cover, no Album column, no sort buttons (plain headers),
  `#` = `trackNumber` (fallback index + 1). Existing library use unchanged.
- `otherAlbums(albums: Album[], currentId: string): Album[]` — drops the current album.

- [ ] Tests: SongTable album mode (headers `# · Titre · ♥ · Durée`, no `[aria-sort]`, track number shown,
  no `img`); `otherAlbums`.
- [ ] RED → implement → GREEN.
- [ ] Page desktop: album/playlist tracks → `SongTable` (`album` for albums; playlists keep covers),
  play via existing `playTrack(i)`, ♥ via `useSongFavorite`. Phones keep today's list.
- [ ] All sizes: on album pages load `music.artistAlbums(firstArtistWithId)` (online only), rail
  `Section :title="t('detail.moreFrom', { artist })"` + `MediaRail shape="square"`, cards as the artist
  albums grid (cover 300×300 desktop / 144 phones).
- [ ] Commit `feat(detail): album songs table and more from the artist`.

### Task 5: Desktop cast and similar rails

**Files:** Modify `src/components/layout/MediaRail.vue` (+ test), `ItemDetailsPage.vue`.

**Interfaces — produces:** `MediaRail` shape `'person'`: `--n: 10; --min: 120px`, 8 under 1404 px, 6 under 1020 px.

- [ ] MediaRail test: `data-shape="person"` renders the fluid rail.
- [ ] Desktop cast: round photos (`xl:rounded-full xl:aspect-square object-top`), name 14 px, role 13 px;
  image 240×360 (Jellyfin fits maxWidth × maxHeight: a 2:3 portrait needs it to come back 240 px wide). Similar: `shape="poster"`, cards `xl:w-auto`, posters 300×450 (reuse `homeImageSizes`).
  Phones unchanged.
- [ ] Commit `feat(desktop): detail cast and similar rails`.

### Task 6: Docs

- [ ] `DESIGN.md`: "Detail (desktop, ≥ 1280px)" section (hero, episode grid, album table, rails).
- [ ] `docs/session-progress/2026-12-15-desktop-detail.md`; PR #57 body (Lot 4 section, tests count).
- [ ] Commit `docs(desktop): detail lot docs and progress`.

## Final

- `npx vitest run` + `npm run build` green; global `review-loop` on lot 4's diff; fix Critical/Important.
- Push to PR #57 (`/ship` stays the user's command).
