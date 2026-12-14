# 2026-12-14 — Desktop shell (lot 1)

Plan: `docs/superpowers/plans/2026-12-14-desktop-shell.md`. Spec: `docs/superpowers/specs/2026-12-14-desktop-layout.md`.
Branch `v4lgrind/desktop-appearance`, one commit per task, not pushed.

## Done
- Layout state: `useDesktopLayout` (desktop ≥ 1280, sidebar wide ≥ 1440 unless forced), persisted
  `preferences.sidebarMode`, `desktopContentStyle` in `src/utils/shellLayout.ts`.
- Shared queue list (`AudioQueueList`, `variant="panel"`) and lyrics loading (`useTrackLyrics`).
- `DesktopSidebar` (search + Ctrl/⌘ K, sections, "Mes bibliothèques", icon rail mode).
- `DesktopPlayerBar` (3 zones) and `DesktopSidePanel` (queue / lyrics, pushes the page).
- `App.vue` wires them at ≥ 1280 instead of the nav + mini player; below 1280 the old path is
  unchanged. Desktop gutter token `gutter-desktop` = `clamp(24px, 2.5vw, 48px)` on `AppPage`
  and `MediaRail`. `DESIGN.md` updated (desktop shell, sidebar, player bar, rail arrows rule).

## Verified
- `npx vitest run`: 582/582 after the review fixes. `npm run build`: OK.
- Real app on Jellyfin 12.4.0 (container `vela-e2e-jf`, user vela/vela), Playwright screenshots
  at 2560/1920/1440/1300/1024/390, both themes, queue and lyrics panel, forced icon rail.
  At 1024 and 390 the layout is identical to `main` (only glyph anti-aliasing differs).

## Final review (fresh reviewer)
- 0 Critical, 2 Important, both fixed in `3d4c1fc` with tests:
  - the queue panel never auto-closed in the app (its watcher died with the panel's `v-if`):
    the shell now owns it (`useDesktopShell`);
  - opening the full-screen player unmounted the sidebar and panel, so the page behind reflowed
    by up to 600 px: they now stay mounted and inert behind it. Ctrl+K ignores an open modal.
- Deferred minors (for later lots or polish): queue hovers `bg-white/5` invisible in day theme;
  no `loading="lazy"` on queue covers; queue rows not keyboard-operable; lyrics tab flashes
  "no lyrics" while loading; no way to stop music on desktop (no ✕, spec silent); A–Z index
  under the open panel (lot 3 removes it); sidebar search keeps the last query; toasts over the
  bar's volume.

## Gotchas
- `App.vue` renders the sidebar and panel as siblings of the page wrapper: `--player-bar` is
  passed to them through `:style`, not set on the wrapper.
- SFCs with a root comment are fragments in test-utils: query the root element with a selector
  (`wrapper.get('.snap-x')`), `wrapper.classes()` returns `[]`.

## Next
1. Lot 1 reviewed and fixed. User decides: push + PR, or keep going on the branch with lot 2.
2. Plans for lot 2 (home), lot 3 (library), lot 4 (detail).
3. Deferred: mobile cover sizes, mobile A–Z index, desktop full-screen music player.
