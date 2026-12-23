# Android TV interface: lot 3 (libraries, detail pages, search)

Branch `v4lgrind/android-tv-library`, PR 73 (merged). Decisions and plan: `docs/specs/2026-12-22-android-tv.md`, "Lot 3 plan".
Lots 1 (PR 71) and 2 (PR 72) are on `main` too.

**Changed**
- The menu keeps the library a detail page was opened from (`useNavSection.ts`), collections included.
- Library: seven posters per row, sort and genre lists, held OK for the actions, marks up to date after Back.
- Television pages of their own, chosen in `src/router/index.ts`: `TvDetailPage.vue` (movie, episode, series),
  `TvSearchPage.vue`, `TvPersonPage.vue`. The phone and computer pages have no television code left.
- Series: the episodes follow the season under the focus; OK plays the episode, held OK opens its menu.
- Search: one row per kind, filters follow the arrows, Back finds the same result again.
- Loading failures: message with "Try again" that keeps the focus, plus an automatic retry.
- Maestro journey `.maestro/tv/library.yaml` in the `tv` shard.

**Found**
- A season retried must stay "failed" until its episodes are on screen: an empty row for one frame sends the focus to Play.
- Google TV keyboard: the word stays in composition until the keyboard closes, so `v-model` sees nothing; its search key sends Enter,
  OK on the field sends no key at all. The phone search page still uses `v-model`.
- A television page is 960 CSS px wide: zoom the browser until the window is about that wide to judge text sizes.
- Maestro reads `aria-label`, not the placeholder, of a WebView field.

**Not checked**: a real TV box, Android 11 and older, Plex on TV.

**Next**
1. Lot 4 on branch `v4lgrind/android-tv-signin`: plan written ("Lot 4 plan" in the spec, mockup `design-mockups/tv/2-signin.html`),
   to be approved by the user before coding. First commit: the menu now fits the screen with many libraries.
