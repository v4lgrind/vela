# Android TV interface: lot 1

Branch `v4lgrind/android-tv`, PR 71, merged on 2026-12-23. Decisions, plan and measurements: `docs/specs/2026-12-22-android-tv.md`.

**Found**
- A held OK arrives as repeated `keydown` events with `repeat=false`, on the TV emulator (WebView 143, 960 x 540 CSS px).
- WebView 143 ignores `scroll-margin` on a card inside a nested scroller; `scroll-padding` on the page works everywhere.
- `vaul-vue` drawers do not focus anything when they open: on TV, `useDpadNavigation` does it.

**Changed** (lot 1, tasks 1 to 8)
- TV detection, launcher banner, focus by rows, side menu, Back order, home with preview, held OK for actions.
- `useHomeData.ts` now feeds both homes (phone and TV).
- Maestro shard `tv`, played on a TV emulator in CI.
- After the user's trials: every page opens on its main content, the menu only opens with left, Back returns to the same card,
  the highlighted line of the sort and genre menus is visible, up and down go line by line in the sort sheet.
- One layout rule for the arrows (`nearest` in `src/utils/tvFocus.ts`) on every page without rows and in dialogs: left and right
  stay on the line, up and down go line by line, the list first; the A-Z index is entered with right and left with left.
  Found with a script that plays the four arrows on every element of 16 pages, at 960 x 540 and 1600 x 900.
- The arrows are enough: the page follows the side menu (`useTvMenuFollow.ts`), filters apply on focus.
- The selection is never lost: button disabled during a request, content replaced, dialog, cancelled install, slow page
  (`useTvFocusRestore.ts` watches the page and finds the element again).
- Selected media: white ring apart from the picture, picture grown by 4 % (`data-tv-frame`, `data-tv-line` in `main.css`).
- The grid and list buttons follow the arrows without OK (`ViewSwitch.vue`), at the television's size too.
- Hidden on TV: back arrow of the pages, Cancel in search, everything about downloads and offline mode, the two music settings.

**Checked**
- Unit tests, type check, Playwright, Maestro `tv` shard on the TV emulator (82 s), home in English and French.
- Two scripts on 17 pages at 960 x 540 and 1600 x 900: the four arrows on every element, then OK, held OK, every dialog and Back.
- Not checked: a real TV box, Plex on TV, the system keyboard, offline inner pages.
- Known limit: three libraries stay in memory; past that, Back to a long list only finds a card of its first page.

**Next**
1. Lot 2: the player with the remote. Plan to approve before coding.
2. The nightly built from `main` has the TV home, but its player has no remote controls until lot 2.
