# Desktop Home (lot 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At ≥ 1280 px the Home page opens on a full-bleed hero (latest "Reprendre" item, else the latest movie added), and its rails become fluid rows of whole cards with hover arrows and a "Tout voir" link.

**Architecture:** Pure logic (`pickHomeHero`, `resumeRailItems`) in `src/utils/homeHero.ts`; a presentational `HomeHero.vue` plus the extracted `HomeActions.vue` (Cast/AirPlay/refresh) under `src/components/home/`; `MediaRail` gains a `shape` prop, fluid columns through container queries and desktop arrows; `Section` gains a desktop-only "Tout voir" link and a 22 px title. Below 1280 px `MediaList` renders exactly what it renders today.

**Tech Stack:** Vue 3 `<script setup>`, Tailwind v4 (`xl` = 1280), lucide-vue-next, vue-i18n, Vitest + @vue/test-utils.

**Spec:** `docs/superpowers/specs/2026-12-14-desktop-layout.md` (Lot 2 — Home, Global rules). Visual reference: `design-mockups/desktop/2-home.html` + `_desktop.css` (`.hero`, `.rail`, `.rail-btn`, `.card`, `.section-head`).

## Global Constraints

- Desktop = viewport ≥ 1280 px (`useDesktopLayout().desktop`, Tailwind `xl:`). Below 1280 px: nothing changes (same DOM, same classes in effect).
- Hero: ~62 vh, `clamp(460px, 62vh, 860px)` tall, backdrop bleeding to the page edges and fading into the background; eyebrow, title `clamp(40px, 3.4vw, 68px)`, episode line, meta, 3-line overview (≤ 62ch), progress + time left, primary + "Détails" buttons (50 px tall, 16 px radius, primary min 200 px); Cast and refresh as over-image buttons (44 px, `bg-black/40` + blur, white icon).
- Hero source: the latest "continue watching" item; if nothing to resume, the latest addition ("Nouveau dans <library>", "Lire" + "Détails").
- The "Reprendre" rail no longer repeats the hero item and disappears when empty (desktop only).
- Rails: arrows ‹ › on hover, hidden at either end, one click = one page; native horizontal scroll kept; "Tout voir" right of each section title.
- Cards: posters/squares 7 per row min 180 px; 16:9 cards 5 per row min 280 px; the count steps down so cards are always whole (container queries); gap 24 px on desktop.
- Section titles 22 px on desktop.
- All copy through i18n (fr + en; `hardcodedText.test.ts` forbids literals). Lucide icons, stroke 1.8. Theme tokens only (day theme must read).

## Review Focus

- **Resize across 1280 px on Home:** hero and deduplicated "Reprendre" appear/disappear live; below 1280 the "Reprendre" rail lists every item again. → Task 3 test `keeps every resume item below desktop`.
- **Refresh while the hero's detail request is in flight:** a late detail for the previous item must not paint genres/duration on the new hero. → Task 4 test `ignores a detail answer for an item that is no longer the hero`.
- **Hero item without a backdrop (or a broken one):** plain themed background, no placeholder icon in the middle of the hero. → Task 4 test `renders no backdrop image when the item has none`.
- **Server with nothing to resume and only music / TV libraries:** no hero, the regular page header (title + actions) stays. → Task 3 test `has no hero without a movie or a resume item`.
- **Day theme over the backdrop:** text uses heading/body tokens and the fade goes to `--color-background`, never literal black; over-image buttons are the only white-on-black. → Task 5 visual check in both themes.

---

### Task 1: Fluid rails with desktop arrows (`MediaRail`)

**Files:**
- Modify: `src/components/layout/MediaRail.vue`, `src/components/layout/layout.test.ts`, `src/locales/fr.json`, `src/locales/en.json`

**Interfaces:**
- Produces: `MediaRail` props `{ shape?: 'poster' | 'square' | 'landscape' }` (default `'poster'`), root `data-shape` attribute; a child element carrying `data-art` sets the arrows' vertical center (its height / 2), else 40 %. i18n `common.previous` ("Précédent" / "Previous"), `common.next` ("Suivant" / "Next").

- [ ] **Step 1: Write the failing tests** in `layout.test.ts` (replace the lot 1 `desktop gutter` MediaRail assertions: at xl the rail no longer bleeds):

```ts
describe('MediaRail on desktop', () => {
  it('stops bleeding at xl so whole cards fill the content width', () => {
    const rail = mount(MediaRail, { props: { shape: 'square' } });
    expect(rail.get('[data-shape]').attributes('data-shape')).toBe('square');
    expect(rail.get('[data-rail-scroll]').classes()).toEqual(expect.arrayContaining(['xl:mx-0', 'xl:px-0']));
  });

  it('hides the previous arrow at the start and pages forward by one width plus the gap', async () => {
    const rail = mount(MediaRail, { slots: { default: '<div data-art style="height:300px" />' }, attachTo: document.body });
    const scroller = rail.get('[data-rail-scroll]').element as HTMLElement;
    Object.defineProperties(scroller, { clientWidth: { value: 1000 }, scrollWidth: { value: 3000 }, scrollLeft: { value: 0, writable: true } });
    scroller.scrollBy = vi.fn();
    await scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(rail.find(`[aria-label="${i18n.global.t('common.previous')}"]`).exists()).toBe(false);
    await rail.get(`[aria-label="${i18n.global.t('common.next')}"]`).trigger('click');
    expect(scroller.scrollBy).toHaveBeenCalledWith({ left: 1024, behavior: 'smooth' });
  });

  it('hides the next arrow at the end', async () => {
    const rail = mount(MediaRail, { attachTo: document.body });
    const scroller = rail.get('[data-rail-scroll]').element as HTMLElement;
    Object.defineProperties(scroller, { clientWidth: { value: 1000 }, scrollWidth: { value: 3000 }, scrollLeft: { value: 2000 } });
    scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(rail.find(`[aria-label="${i18n.global.t('common.next')}"]`).exists()).toBe(false);
    expect(rail.find(`[aria-label="${i18n.global.t('common.previous')}"]`).exists()).toBe(true);
  });
});
```

- [ ] **Step 2: Run** `npx vitest run src/components/layout/layout.test.ts` → FAIL (no `data-shape`, no arrows).

- [ ] **Step 3: Implement**
  - Root: `<div class="group/rail relative @container" :data-shape="shape">` (the container is the content width).
  - Scroller (`data-rail-scroll`): today's classes, with lot 1's `xl:-mx-gutter-desktop xl:scroll-px-gutter-desktop` replaced by `xl:mx-0 xl:scroll-px-0`; inner row: `xl:px-0`, and from `xl` a grid instead of the fixed-width flex row: `grid-auto-flow: column; gap: 24px; grid-auto-columns: max(var(--min), calc((100% - (var(--n) - 1) * 24px) / var(--n)))`, children `width: auto` (`xl:[&>*]:w-auto`), `padding-top: 6px` (room for the hover lift).
  - Column rule in a scoped `<style>` under `@media (min-width: 1280px)`, values from the mockup: poster and square `--n: 7; --min: 180px`, then `@container (max-width: 1403px) --n: 6`, `(max-width: 1199px) --n: 5`, `(max-width: 995px) --n: 4`; landscape `--n: 5; --min: 280px`, `(max-width: 1495px) --n: 4`, `(max-width: 1191px) --n: 3`.
  - Arrows: two 44 px round buttons (`ChevronLeft` / `ChevronRight`, `bg-surface border border-border-strong text-text-heading` + floating shadow), `hidden xl:grid`, `opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100`, at `left: -22px` / `right: -22px`, `top` = the first `[data-art]` height / 2 + 6 px (else 40 %); rendered only when not at that end (`scrollLeft <= 2` / `scrollLeft + clientWidth >= scrollWidth - 2`), recomputed on `scroll` (passive) and by a `ResizeObserver` on the scroller (guard `typeof ResizeObserver !== 'undefined'` for jsdom). Click: `scrollBy({ left: ±(clientWidth + 24), behavior: 'smooth' })`.
  - Locales: `common.previous`, `common.next`.

- [ ] **Step 4: Run** `npx vitest run src/components/layout` → PASS.

- [ ] **Step 5: Commit** `feat(desktop): fluid media rails with hover arrows`.

### Task 2: Desktop section header (`Section`)

**Files:**
- Modify: `src/components/layout/Section.vue`, `src/components/layout/layout.test.ts`, `src/assets/main.css`

**Interfaces:**
- Produces: `Section` prop `seeAllDesktop?: RouteLocationRaw` → a "Tout voir" link with an `ArrowRight` (16 px) shown only from `xl` (`hidden xl:inline-flex`); title class `xl:text-section-desktop`; theme token `--text-section-desktop: 22px` (line-height 1.25).

- [ ] **Step 1: Write the failing test:**

```ts
it('Section: 22px title and a desktop-only "see all" link with an arrow', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] });
  const section = mount(Section, { props: { title: 'Films', seeAllDesktop: '/' }, global: { plugins: [router, i18n] } });
  expect(section.get('h2').classes()).toContain('xl:text-section-desktop');
  const link = section.get('a');
  expect(link.text()).toBe(i18n.global.t('common.seeAll'));
  expect(link.classes()).toEqual(expect.arrayContaining(['hidden', 'xl:inline-flex']));
  expect(link.find('svg').exists()).toBe(true);
});
```

- [ ] **Step 2: Run** `npx vitest run src/components/layout/layout.test.ts` → FAIL.
- [ ] **Step 3: Implement** the prop, the class and the token (next to `--text-section`). The existing `to` link stays as it is (used elsewhere).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(desktop): section titles and "see all" links for desktop`.

### Task 3: Hero selection and the "Reprendre" rail (`homeHero.ts`)

**Files:**
- Create: `src/utils/homeHero.ts`, `src/utils/homeHero.test.ts`
- Modify: `src/backends/jellyfin/catalog.ts` (latest: add `'DateCreated'` to `fields`), `src/backends/jellyfin/catalog.test.ts` if it pins the fields

**Interfaces:**
- Produces:
  ```ts
  export type HomeHero =
    | { reason: 'resume'; item: MediaItem }
    | { reason: 'latest'; item: MediaItem; library: Library };
  export function pickHomeHero(resume: MediaItem[], libraries: Library[], latestByLibrary: Record<string, MediaItem[]>): HomeHero | null;
  export function resumeRailItems(resume: MediaItem[], hero: HomeHero | null, desktop: boolean): MediaItem[];
  ```

- [ ] **Step 1: Write the failing tests** (`homeHero.test.ts`, small item/library factories):
  - `picks the most recent resume item` — resume `[a, b]` → `{ reason: 'resume', item: a }`.
  - `falls back to the newest movie added across video libraries` — no resume; Films latest `[m1 (addedAt 2026-12-01)]`, Films4K latest `[m2 (addedAt 2026-12-10)]`, Musiques latest `[album (2026-12-12)]` → `{ reason: 'latest', item: m2, library: Films4K }`.
  - `keeps library order when dates are missing` — two movies without `addedAt` → the first library's.
  - `has no hero without a movie or a resume item` — only series / albums in latest → `null`.
  - `drops the hero item from the desktop resume rail` — `resumeRailItems([a, b], { reason: 'resume', item: a }, true)` → `[b]`; with `[a]` → `[]`.
  - `keeps every resume item below desktop` — same input, `desktop = false` → `[a, b]`.
- [ ] **Step 2: Run** `npx vitest run src/utils/homeHero.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement.** Fallback candidates: first item of kind `movie` in each library whose `kind` is `movies` or `mixed`; newest `addedAt` wins (string compare of ISO dates), missing dates lose to dated ones and otherwise keep library order. Add `'DateCreated'` to the Jellyfin `latest` fields so `addedAt` is filled (Plex already returns it).
- [ ] **Step 4: Run** `npx vitest run src/utils/homeHero.test.ts src/backends` → PASS.
- [ ] **Step 5: Commit** `feat(home): pick the desktop hero and dedupe the resume rail`.

### Task 4: `HomeHero` + `HomeActions` and the Home page wiring

**Files:**
- Create: `src/components/home/HomeHero.vue`, `src/components/home/HomeHero.test.ts`, `src/components/home/HomeActions.vue`
- Modify: `src/pages/MediaList.vue`, `src/locales/fr.json`, `src/locales/en.json`

**Interfaces:**
- Consumes: `HomeHero`, `pickHomeHero`, `resumeRailItems` (Task 3); `MediaRail` `shape` + `data-art` (Task 1); `Section` `seeAllDesktop` (Task 2); `useDesktopLayout().desktop`.
- Produces: `HomeHero.vue` props `{ hero: HomeHero }`, named slot `tools`; `HomeActions.vue` props `{ refreshing: boolean; overImage?: boolean }`, emits `refresh` (the Cast / AirPlay / refresh buttons moved out of `MediaList`, same rules as today; `overImage` = 44 px round `bg-black/40 backdrop-blur-md text-white`).
- i18n (fr / en): `home.hero.label` "À la une" / "Featured"; `home.hero.resume` "Reprendre" / "Resume"; `home.hero.newIn` "Nouveau dans {library}" / "New in {library}"; `home.hero.details` "Détails" / "Details"; `home.hero.episode` "S{season} · É{episode} — {title}" / "S{season} · E{episode} — {title}". "Lire" reuses `common.play`.

- [ ] **Step 1: Write the failing tests** (`HomeHero.test.ts`; mock `useBackend` so `catalog.item` resolves a detailed copy with `genres`, `durationMs`; router with `Player` and `ItemDetails` routes):
  - `resume hero: eyebrow, series title, episode line, progress and time left` — episode `seriesTitle 'Severance'`, S2E5 `'Une triste fête'`, 38 % played → texts `home.hero.resume`, `Severance`, `home.hero.episode` formatted, a progress bar `style width: 38%`, `formatRemaining(...)`.
  - `latest hero: "Nouveau dans Films", play button, no progress`.
  - `shows the genres and duration from the detailed item` — after `flushPromises()`, meta contains `2024 · Science-fiction · Aventure · 2 h 46` (year · first two genres · `formatDuration`).
  - `ignores a detail answer for an item that is no longer the hero` — detail for item A resolves after `setProps` to item B → B's meta shows no A genres.
  - `resume button opens the player at the saved position; Détails opens the item` — router pushes `{ name: 'Player', params: { id }, query: { startMs } }` and `{ name: 'ItemDetails', params: { id } }`.
  - `renders no backdrop image when the item has none` — no `<img>` in the hero.
- [ ] **Step 2: Run** `npx vitest run src/components/home` → FAIL.
- [ ] **Step 3: Implement `HomeHero.vue`:** `<section :aria-label="t('home.hero.label')">`, height `clamp(460px, 62vh, 860px)`, bleeding `-mx-gutter-desktop` and up to the top edge (`-mt-[calc(var(--sat,env(safe-area-inset-top,0px))+12px)]`), `flex items-end`; backdrop `<img>` (`object-cover`, `images.backdrop` at 1920×1080 through `useImageUrl`, only when present and not errored) under the mockup's two fades to `var(--color-background)` (bottom: 0 % → 55 % at 28 % → transparent 60 %; left: 0 % → 75 % at 30 % → transparent 62 %); content `px-gutter-desktop pb-10 max-w-[820px]`; tools slot `absolute top-6 right-gutter-desktop flex gap-2`; texts and sizes from Global Constraints; primary `Play` (filled) button → Player (`startMs` from `user.resumePositionMs` for resume), secondary `Info` → ItemDetails. Detail fetch: `watch(() => hero.item.id, …, { immediate: true })`, keep the answer only if its id is still the hero's.
- [ ] **Step 4: Wire `MediaList.vue`:**
  - `const { desktop } = useDesktopLayout()`; `hero = computed(() => desktop.value ? pickHomeHero(resumeItems, libraries, latestByLibrary) : null)`; `resumeRail = computed(() => resumeRailItems(resumeItems, hero, desktop))`.
  - Hero shown (`v-if="hero && !isOffline"`) above the sections, with `<HomeActions over-image>` in its `tools` slot; `PageHeader` hidden when the hero is shown (`v-if="!hero"`), its actions now `<HomeActions>`.
  - "Reprendre" iterates `resumeRail`; rails: Reprendre and À suivre `shape="landscape"`, recently added `shape="square"` when the library kind is `music`, else `poster` (album art `aspect-square` in that rail).
  - Each card's art box gets `data-art`; the end "Tout voir" tile gets `xl:hidden`; recently-added sections pass `:see-all-desktop="{ name: 'libraryItem', params: { id: lib.id, name: lib.title } }"`.
  - Recently-added cards at `xl`: title `xl:text-body`, meta `xl:text-caption` (mockup 15 / 13 px).
- [ ] **Step 5: Run** `npx vitest run && npx vue-tsc --noEmit` → PASS, clean.
- [ ] **Step 6: Commit** `feat(desktop): home hero and whole-card rails`.

### Task 5: Docs, visual check, session progress

**Files:**
- Modify: `DESIGN.md`
- Create: `docs/session-progress/2026-12-14-desktop-home.md`

- [ ] **Step 1: `DESIGN.md`:** Typography → section title 22 px at ≥ 1280 (`text-section-desktop`); Layout → media rails at ≥ 1280 (whole cards 7 × ≥ 180 px / 5 × ≥ 280 px, gap 24, no bleed, hover arrows); Components → "Home hero (desktop)" (sizes, fades, buttons, over-image tools).
- [ ] **Step 2: Checks** — `npx vitest run && npm run build` → all PASS.
- [ ] **Step 3: Visual check** on the dev server (`npm run dev -- --host`), real server and `vela-e2e-jf`: Home at 2560, 1920, 1440, 1300, 1024, 390; night and day; with and without a resume item (mark it played to see the "latest" hero). Expected: matches `design-mockups/desktop/2-home.html` from 1280; at 1024 and 390 same layout as before this lot.
- [ ] **Step 4: Session progress file**, then commit `docs(desktop): home lot docs and progress`.

---

## Next plans
- Lot 3 — Library (inline toolbar, tables, no A–Z on desktop).
- Lot 4 — Detail (poster-left hero, inline seasons, album table, "Depuis le début").
