# Android TV interface: scoping

**Found**
- The app already declares a Leanback launcher entry, without a banner.
- `useDpadNavigation.ts` picks the nearest element: no row memory, no focus trap in dialogs.
- `NativePlayerActivity.kt` handles touch only, no remote keys.
- Jellyfin `upNext` does not request `Overview`, which the TV home preview needs.

- TV emulator check (task 1) done: WebView 143, 960 x 540 CSS px. A held OK sends repeated `keydown` events with `repeat=false`.

**Changed**
- Decisions and lot 1 plan: `docs/specs/2026-12-22-android-tv.md`.
- Navigable mockup: `design-mockups/tv/1-screens.html`.
- No app code.

**Next**
1. User approves the lot 1 plan.
2. Start task 2 of the plan (television detection, launcher banner).
