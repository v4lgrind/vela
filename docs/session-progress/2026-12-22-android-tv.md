# Android TV interface: lot 1

Branch `v4lgrind/android-tv`, not pushed. Decisions, plan and measurements: `docs/specs/2026-12-22-android-tv.md`.

**Found**
- A held OK arrives as repeated `keydown` events with `repeat=false`, on the TV emulator (WebView 143, 960 x 540 CSS px).
- WebView 143 ignores `scroll-margin` on a card inside a nested scroller; `scroll-padding` on the page works everywhere.
- `vaul-vue` drawers do not focus anything when they open: on TV, `useDpadNavigation` does it.

**Changed** (lot 1, tasks 1 to 8)
- TV detection, launcher banner, focus by rows, side menu, Back order, home with preview, held OK for actions.
- `useHomeData.ts` now feeds both homes (phone and TV).
- Maestro shard `tv`, played on a TV emulator in CI. The workflow change itself has not run on GitHub yet.

**Checked**
- Unit tests, type check, Playwright, Maestro `tv` shard on the TV emulator (82 s), home in English and French.
- Not checked: a real TV box.

**Next**
1. User tries lot 1, then push and PR.
2. Lot 2: the player with the remote.
