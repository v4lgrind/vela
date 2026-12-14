# Desktop Shell (Lot 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At ≥ 1280 px, replace the 72 px rail + mini player with the validated desktop shell: a 240/72 px sidebar, a full-width 88 px player bar and a 360 px queue/lyrics side panel.

**Architecture:** One composable (`useDesktopLayout`) owns the breakpoints and the remembered sidebar mode; `shellLayout.ts` turns that state into the page margins; three new components in `src/components/desktop/` render the chrome and `App.vue` picks desktop or today's chrome. Queue rows and lyrics loading move out of `ExpandedAudioPlayer.vue` so the side panel reuses them. Pages keep scrolling the document; the chrome is `position: fixed`.

**Tech Stack:** Vue 3 `<script setup>`, Pinia (+ persistedstate), Vue Router, Tailwind v4, Reka UI / shadcn-vue components in `src/components/ui/`, lucide-vue-next, vue-i18n, Vitest + @vue/test-utils (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-14-desktop-layout.md` (section "Lot 1 — Shell"); visual reference `design-mockups/desktop/1-shell.html` + `_desktop.css`.

## Global Constraints

- Desktop layout starts at viewport width **1280 px**; sidebar is wide from **1440 px** in `auto` mode.
- Sizes: sidebar **240 px** wide / **72 px** collapsed; player bar **88 px**; side panel **360 px**; page gutter on desktop `clamp(24px, 2.5vw, 48px)`.
- Below 1280 px the rendered output must be identical to today (bottom bar < 1024 px, rail + mini player 1024–1279 px).
- All user-visible text through vue-i18n, in both `src/locales/fr.json` and `src/locales/en.json` (`src/i18n/hardcodedText.test.ts` enforces it).
- Theme tokens only (`bg-surface`, `text-text-heading`, `border-border-default`, `accent-purple` = Star Blue…); Lucide icons at stroke 1.8; tap targets ≥ 44 px (40 px icon buttons get an expanded hit area).
- Follow `.wednesday/skills/wednesday-dev/SKILL.md` (import order, complexity ≤ 8) and `DESIGN.md`.
- Setup once: `npm ci` (the worktree has no `node_modules`).

## Review Focus

- **Window resized across 1280 / 1440 px while music plays:** chrome switches without losing playback, the panel state or the scroll position. → Task 1 test `switches desktop on and off when the media query changes`.
- **Queue panel open and playback stops (✕ or account switch):** panel must close with the bar, page margin returns to 0. → Task 4 test `closes the panel when the player goes away`.
- **Ctrl+K while focus is in another text field (e.g. the library search or a dialog input):** must still focus the sidebar search, and must not fire on the login page (sidebar not mounted). → Task 3 test `focuses the search field on Ctrl+K and Meta+K`.
- **Account with zero libraries or libraries not loaded yet (offline start):** sidebar shows the nav without an empty "Mes bibliothèques" header. → Task 3 test `hides the libraries group when there are none`.
- **Day theme:** sidebar, bar and panel must use tokens, no literal white/black text. → Task 5 visual check in both themes.

---

### Task 1: Desktop layout state

**Files:**
- Create: `src/composables/useDesktopLayout.ts`, `src/composables/useDesktopLayout.test.ts`
- Modify: `src/store/preferences-store.ts`, `src/utils/shellLayout.ts`, `src/utils/shellLayout.test.ts`

**Interfaces:**
- Produces:
  - preferences state `sidebarMode: 'auto' | 'wide' | 'icons'` (default `'auto'`, persisted with the store).
  - `useDesktopLayout(): { desktop: Ref<boolean>; sidebarWide: ComputedRef<boolean>; toggleSidebar(): void }` — `desktop` = `(min-width: 1280px)`; `sidebarWide` = `mode === 'wide' || (mode === 'auto' && (min-width: 1440px))`; `toggleSidebar()` sets the mode to `'icons'` when currently wide, else `'wide'`.
  - In `shellLayout.ts`: `export const SIDEBAR_WIDE = 240, SIDEBAR_ICONS = 72, PLAYER_BAR = 88, SIDE_PANEL = 360` and `desktopContentStyle({ sidebarWide, panelOpen, playerVisible }: { sidebarWide: boolean; panelOpen: boolean; playerVisible: boolean }): Record<string, string>`.

- [ ] **Step 1: Write the failing tests**

`useDesktopLayout.test.ts` (stub `window.matchMedia` with a fake keyed on the query string, as `AppNav.test.ts` does; `setActivePinia(createPinia())` in `beforeEach`; run inside `effectScope`):
```ts
it('is not desktop below 1280 px', () => { width(1279); expect(useDesktopLayout().desktop.value).toBe(false); });
it('auto mode: wide sidebar from 1440 px, icons from 1280 to 1439 px', () => {
  width(1440); expect(useDesktopLayout().sidebarWide.value).toBe(true);
  width(1300); expect(useDesktopLayout().sidebarWide.value).toBe(false);
});
it('toggleSidebar forces the opposite of what is shown and remembers it', () => {
  width(1300); const l = useDesktopLayout();
  l.toggleSidebar(); expect(usePreferencesStore().sidebarMode).toBe('wide'); expect(l.sidebarWide.value).toBe(true);
  l.toggleSidebar(); expect(usePreferencesStore().sidebarMode).toBe('icons'); expect(l.sidebarWide.value).toBe(false);
});
it('switches desktop on and off when the media query changes', () => { /* fire the stored change listener with { matches } and assert desktop follows */ });
```
`shellLayout.test.ts` additions:
```ts
describe('desktopContentStyle', () => {
  it('offsets the page by the sidebar, the panel and the player bar', () => {
    expect(desktopContentStyle({ sidebarWide: true, panelOpen: true, playerVisible: true }))
      .toEqual({ marginLeft: 'calc(240px + var(--sal, env(safe-area-inset-left, 0px)))', marginRight: '360px', paddingBottom: `calc(88px + ${SAB})` });
  });
  it('uses the icon rail width and no panel or bar space when they are hidden', () => {
    expect(desktopContentStyle({ sidebarWide: false, panelOpen: false, playerVisible: false }))
      .toEqual({ marginLeft: RAIL, marginRight: '0px', paddingBottom: SAB });
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/composables/useDesktopLayout.test.ts src/utils/shellLayout.test.ts`
Expected: FAIL (module / export not found).

- [ ] **Step 3: Implement** `sidebarMode` in the preferences state, `useDesktopLayout()` (two `matchMedia` queries, same listener/cleanup pattern as `useWideLayout.ts`), and `desktopContentStyle()` + the four constants (build strings from the existing `SAB` and a `SAL` constant extracted from `RAIL`).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/composables/useDesktopLayout.test.ts src/utils/shellLayout.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/composables/useDesktopLayout.ts src/composables/useDesktopLayout.test.ts src/store/preferences-store.ts src/utils/shellLayout.ts src/utils/shellLayout.test.ts
git commit -m "feat(desktop): layout state for the desktop shell"
```

---

### Task 2: Reusable queue list and lyrics loading

**Files:**
- Create: `src/composables/useTrackLyrics.ts`, `src/composables/useTrackLyrics.test.ts`, `src/components/music/AudioQueueList.vue`, `src/components/music/AudioQueueList.test.ts`
- Modify: `src/components/ExpandedAudioPlayer.vue`

**Interfaces:**
- Produces:
  - `useTrackLyrics(trackId: Ref<string | undefined>): Ref<Lyrics | null>` — the lyrics fetch now inline in `ExpandedAudioPlayer.vue` (≈ lines 224–235): reset to `null` on track change, fetch with `session.backend.music.lyrics(id)` only when `backend.capabilities.lyrics`, drop a response whose id is no longer current.
  - `<AudioQueueList variant="sheet" | "panel" />` (default `'sheet'`). `sheet` = today's queue markup and drag-to-reorder handlers moved verbatim from `ExpandedAudioPlayer.vue` (≈ lines 96–126 + `dragFrom`, `rowShift`, `onDragStart/Move/End`, `jumpToTrack`). `panel` = section labels `audio.nowPlaying` ("En cours") then `audio.upNext` ("Suivant"), only the current and upcoming tracks, each row with a 44 px cover (`useImageUrl`, 88×88), title, artist and `formatTime(duration)`; same click (jump), remove and drag behaviour.
- i18n (fr / en): `audio.nowPlaying` "En cours" / "Now playing", `audio.upNext` "Suivant" / "Up next".

- [ ] **Step 1: Write the failing tests**

`useTrackLyrics.test.ts` (mock `useSessionStore` backend):
```ts
it('stays null when the server has no lyrics capability', ...)        // expect(lyrics.value).toBeNull(); expect(lyricsFn).not.toHaveBeenCalled()
it('loads the lyrics of the current track', ...)                       // resolves → lyrics.value toEqual the fixture
it('ignores a late answer for a track that is no longer current', ...) // change id before the first promise resolves → stays the second track's lyrics
```
`AudioQueueList.test.ts` (Pinia store seeded with 4 tracks, `currentIndex = 1`):
```ts
it('panel: shows the current track under "En cours" and only the next ones under "Suivant"', ...) // 3 rows; first row title === queue[1].name
it('panel: clicking an upcoming row jumps to it', ...)                                          // spy store.jumpTo → called with 2
it('sheet: lists the whole queue like before', ...)                                             // 4 rows with [data-queue-row]
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/composables/useTrackLyrics.test.ts src/components/music/AudioQueueList.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement** both, then replace the inline code in `ExpandedAudioPlayer.vue` with `useTrackLyrics(computed(() => currentTrack.value?.id))` and `<AudioQueueList />`. Keep the `data-queue-scroll` attribute on the list's scroll container (the swipe-to-close guard in `ExpandedAudioPlayer.vue` looks it up).

- [ ] **Step 4: Run the whole suite**

Run: `npx vitest run`
Expected: PASS, including the existing audio/player tests.

- [ ] **Step 5: Commit**
```bash
git add src/composables/useTrackLyrics.* src/components/music/AudioQueueList.* src/components/ExpandedAudioPlayer.vue src/locales/fr.json src/locales/en.json
git commit -m "refactor(music): share the queue list and lyrics loading"
```

---

### Task 3: Desktop sidebar

**Files:**
- Create: `src/components/desktop/DesktopSidebar.vue`, `src/components/desktop/DesktopSidebar.test.ts`

**Interfaces:**
- Consumes: `useDesktopLayout()` (Task 1), `useNavSection()`, `useLibrariesStore().libraries` (`Library { id, title, kind: LibraryKind }`).
- Produces: `<DesktopSidebar />`, no props. Root `<nav>` is `fixed left-0 top-[var(--sat,…)]`, width `SIDEBAR_WIDE`/`SIDEBAR_ICONS` px, bottom given by a `--player-bar` CSS variable set by `App.vue` (Task 5; default `0px`).

Content and behaviour (mockup `1-shell.html`):
- Brand row: logo + "Vela" (wide only) and a collapse button (`PanelLeft` icon) calling `toggleSidebar()`; aria-label `desktop.collapseSidebar` / `desktop.expandSidebar`.
- Search: wide = an `<input type="search">` with placeholder `desktop.search` and a `<kbd>` `Ctrl K`; Enter pushes `{ name: 'search', query: { q } }` (empty → `{ name: 'search' }`). Collapsed = a 44 px round button to `{ name: 'search' }`.
- Nav: `libraries` (Home), `libraryList` (LibraryBig), `offline` (Download), `settings` (Settings), labels `nav.*`; active = `useNavSection()` value, except that on `libraryItem` no main item is active.
- Group "Mes bibliothèques" (`desktop.myLibraries`) with one link per library to `{ name: 'libraryItem', params: { name: lib.title, id: lib.id } }`; icon by kind: movies `Film`, shows `Tv`, music `Music`, mixed `Clapperboard`, other `Folder`; active when `route.name === 'libraryItem' && route.params.id === lib.id`. Hidden when the list is empty.
- Collapsed mode: icons only, `title` tooltip = label; active item = 56×36 pill `bg-accent-purple/12` behind the icon.
- `Ctrl+K` / `Meta+K` (window `keydown`, `preventDefault`): wide → focus the input; collapsed → push `{ name: 'search' }`.
- Styles: active `bg-accent-purple/12 text-accent-purple`, idle `text-text-muted hover:bg-surface-hover hover:text-text-heading`, rows 44 px, pill radius; right hairline `border-border-default`, background `bg-background`.
- i18n (fr / en): `desktop.search` "Rechercher" / "Search", `desktop.myLibraries` "Mes bibliothèques" / "My libraries", `desktop.collapseSidebar` "Réduire la barre" / "Collapse sidebar", `desktop.expandSidebar` "Agrandir la barre" / "Expand sidebar".

- [ ] **Step 1: Write the failing tests** (memory router with the route names above, Pinia with `librariesStore.byAccount` seeded for the active session key, i18n, `matchMedia` stub at 1600 px):
```ts
it('lists the four sections then one link per library', ...)            // 4 + 2 links; texts include 'Accueil', 'Films'
it('highlights only the open library inside a library grid', ...)       // at /libraryItem/Films/lib1: exactly one [aria-current="page"], text 'Films'
it('hides the libraries group when there are none', ...)                // no text 'Mes bibliothèques'
it('searches on Enter', ...)                                            // setValue('dune') + trigger('keydown.enter') → router.currentRoute q === 'dune'
it('focuses the search field on Ctrl+K and Meta+K', ...)                // dispatch keydown { key: 'k', ctrlKey: true } → document.activeElement === input; same with metaKey
it('collapse button switches to icons and back', ...)                   // click → no visible labels, input replaced by a button; click → labels back
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/components/desktop/DesktopSidebar.test.ts` — Expected: FAIL (component missing).

- [ ] **Step 3: Implement `DesktopSidebar.vue`** (keydown listener registered in `onMounted`, removed in `onUnmounted`).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/desktop/DesktopSidebar.test.ts src/i18n` — Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/components/desktop/DesktopSidebar.* src/locales/fr.json src/locales/en.json
git commit -m "feat(desktop): sidebar with search and library links"
```

---

### Task 4: Player bar and side panel

**Files:**
- Create: `src/composables/usePlayerPanel.ts`, `src/components/desktop/DesktopPlayerBar.vue`, `src/components/desktop/DesktopPlayerBar.test.ts`, `src/components/desktop/DesktopSidePanel.vue`, `src/components/desktop/DesktopSidePanel.test.ts`

**Interfaces:**
- Consumes: `useAudioPlayerStore()` (`currentTrack`, `isPlaying`, `currentTime`, `duration`, `volume`, `shuffle`, `repeatMode`, `togglePlayPause()`, `previous()`, `next()`, `toggleShuffle()`, `cycleRepeat()`, `seek()`, `setVolume()`, `isExpanded`, `castAvailable`, `castDevice`, `airplaySupported`, `airplayDevice`), `useTrackFavorite()`, `audioPlayerService.openCastDialog()`, `AirPlayDialog`, `SleepTimerSheet`, `Slider` (`@/components/ui/slider`), `AudioQueueList` + `useTrackLyrics` (Task 2), `AudioLyrics`.
- Produces:
  - `usePlayerPanel(): { panel: Ref<'none' | 'queue' | 'lyrics'>; toggle(p: 'queue' | 'lyrics'): void; close(): void }` — module-level state shared by every caller; `toggle` of the open panel closes it.
  - `<DesktopPlayerBar />` and `<DesktopSidePanel />`, no props.

Player bar (mockup footer `.bar`): fixed `bottom-0 inset-x-0`, height `PLAYER_BAR` + bottom inset, `bg-surface border-t border-border-default`, 3-column grid `minmax(0,1fr) minmax(0,min(720px,40vw)) minmax(0,1fr)`.
- Left: 64 px cover button (aria-label `audio.openPlayer`; hover overlay with `Maximize2`) → `audioStore.isExpanded = true`; title; artist and album as `RouterLink`s to `{ name: 'ItemDetails', params: { id } }` (artist = `track.artists?.[0]`, album = `track.albumId`; plain text when absent); heart toggling `useTrackFavorite`.
- Center: shuffle (blue when on), previous, play/pause (44 px round `bg-text-heading text-background`), next, repeat (blue when not `off`, `Repeat1` for `one`); progress `Slider` with elapsed / total via `formatTime`, seek committed on release (same pattern as `commitSeek` in `ExpandedAudioPlayer.vue`).
- Right: lyrics (`MicVocal`) and queue (`ListMusic`) buttons calling `toggle()`, `aria-pressed` + blue when their panel is open; Cast or AirPlay button (same visibility rules as the `MediaList.vue` header); sleep timer (`Moon`, opens `SleepTimerSheet`); mute toggle (`Volume2` / `VolumeX`, restores the previous volume) + volume `Slider` `clamp(80px,5vw,128px)` wide.
- i18n: reuse `audio.*` / `player.playPause` keys that exist; add `audio.openPlayer` "Ouvrir le lecteur" / "Open player", `audio.mute` "Couper le son" / "Mute", `audio.unmute` "Rétablir le son" / "Unmute", `audio.volume` "Volume" / "Volume" when missing.

Side panel (mockup `.panel`): fixed right, `top: var(--sat)`, bottom `PLAYER_BAR` + inset, width `SIDE_PANEL`, `border-l border-border-default bg-background`; header = two-segment pill (`audio.queue` / `audio.lyrics`, selected segment `bg-accent-purple text-accent-ink`) + close button (`common.close` or add `desktop.closePanel`); body = `<AudioQueueList variant="panel" />` or `<AudioLyrics>` fed by `useTrackLyrics`, or `EmptyState` (`MicVocal`, `audio.noLyrics` "Pas de paroles pour ce titre" / "No lyrics for this track") when null. A `watch` on `audioStore.isMiniPlayerVisible` calls `close()` when it turns false.

- [ ] **Step 1: Write the failing tests**
```ts
// DesktopPlayerBar.test.ts
it('play/pause calls the store', ...)                         // click [aria-label=Lecture/Pause] → togglePlayPause called
it('queue button opens the queue panel, a second click closes it', ...) // panel.value 'queue' + aria-pressed="true", then 'none'
it('cover opens the full-screen player', ...)                 // store.isExpanded === true
it('mute remembers the volume to restore', ...)               // volume 0.6 → mute → setVolume(0) → unmute → setVolume(0.6)
// DesktopSidePanel.test.ts
it('shows the queue list or the lyrics for the open panel', ...)
it('shows the empty state when the track has no lyrics', ...)
it('closes the panel when the player goes away', ...)         // store.isMiniPlayerVisible = false → panel.value === 'none'
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/components/desktop` — Expected: FAIL for the two new files.

- [ ] **Step 3: Implement** `usePlayerPanel.ts`, `DesktopPlayerBar.vue`, `DesktopSidePanel.vue`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/desktop src/i18n` — Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/composables/usePlayerPanel.ts src/components/desktop/DesktopPlayerBar.* src/components/desktop/DesktopSidePanel.* src/locales/fr.json src/locales/en.json
git commit -m "feat(desktop): full-width player bar with queue and lyrics panel"
```

---

### Task 5: Wire the shell, desktop gutter, docs and visual check

**Files:**
- Modify: `src/App.vue`, `src/assets/main.css`, `src/components/layout/AppPage.vue`, `src/components/layout/MediaRail.vue`, `src/components/layout/layout.test.ts`, `DESIGN.md`
- Create: `docs/session-progress/2026-12-14-desktop-shell.md`

**Interfaces:**
- Consumes: everything above.
- Produces: CSS theme token `--spacing-gutter-desktop: clamp(24px, 2.5vw, 48px)` (Tailwind utilities `px-gutter-desktop`, `-mx-gutter-desktop`, `scroll-px-gutter-desktop`), used at `xl:` by `AppPage` and `MediaRail`; `App.vue` sets `--player-bar` on the root wrapper.

- [ ] **Step 1: Write the failing test** in `layout.test.ts`:
```ts
it('AppPage and MediaRail use the desktop gutter from xl', () => {
  expect(mount(AppPage).classes()).toContain('xl:px-gutter-desktop');
  const rail = mount(MediaRail);
  expect(rail.classes()).toEqual(expect.arrayContaining(['xl:-mx-gutter-desktop', 'xl:scroll-px-gutter-desktop']));
});
```

- [ ] **Step 2: Run it to verify it fails** — `npx vitest run src/components/layout/layout.test.ts` → FAIL.

- [ ] **Step 3: Implement**
  - `main.css`: add the token next to `--spacing-gutter-wide`.
  - `AppPage.vue` / `MediaRail.vue`: add the `xl:` gutter classes (rail inner row too: `xl:px-gutter-desktop`).
  - `App.vue`: `const { desktop, sidebarWide } = useDesktopLayout(); const { panel } = usePlayerPanel();` `playerVisible = isAuthenticated && audioStore.isMiniPlayerVisible && !audioStore.isExpanded && route.name !== 'Player'`. When `desktop`: render `DesktopSidebar` (if `showBottomNav`), `DesktopPlayerBar` (if `playerVisible`), `DesktopSidePanel` (if `playerVisible && panel !== 'none'`) and neither `AppNav` nor `MiniAudioPlayer`; `shellStyle = desktopContentStyle({ sidebarWide, panelOpen: playerVisible && panel !== 'none', playerVisible })` with `marginLeft`/`marginRight` on the wrapper (sidebar margin only when `showBottomNav`), `paddingBottom` on the page and `--shell-bottom` as today. Otherwise keep the current code path untouched.
  - `DESIGN.md`: Layout → add the desktop shell (sizes above, breakpoints 1280 / 1440, gutter token); Navigation → sidebar + player bar + side panel; Media rails → "no arrow buttons" now reads "on phones and tablets; desktop rails get hover arrows (lot 2)".

- [ ] **Step 4: Run the checks**

Run: `npx vitest run && npm run build`
Expected: all tests PASS; `vue-tsc` and `vite build` succeed.

- [ ] **Step 5: Visual check in the real app**
  - Start a local Jellyfin in Docker with the newest stable tag (check Docker Hub first), `sg docker -c "docker run -d --name vela-jf -p 8096:8096 jellyfin/jellyfin:<tag>"`, finish its setup wizard, add a small music + movies library.
  - `npm run dev`, log in at http://localhost:5173 with `http://localhost:8096`, start an album.
  - Screenshot with Playwright's Chromium (script in the session scratchpad) at 2560×1440, 1920×1080, 1440×900, 1300×800, 1024×768 and 390×844, night and day themes, panel closed / queue / lyrics.
  - Expected: matches `design-mockups/desktop/1-shell.html` at ≥ 1280; at 1024 and 390 identical to `main` (compare with the same screenshots from a `main` checkout).

- [ ] **Step 6: Write the session progress file** `docs/session-progress/2026-12-14-desktop-shell.md` (done, verified, next: lot 2 plan).

- [ ] **Step 7: Commit**
```bash
git add src/App.vue src/assets/main.css src/components/layout DESIGN.md docs/session-progress/2026-12-14-desktop-shell.md
git commit -m "feat(desktop): desktop shell at 1280 px and wider"
```

---

## Next plans

Lots 2 (home), 3 (library) and 4 (detail) of the spec each get their own plan once this shell is merged; they depend on the gutter token and the content width it leaves.
