# 2026-12-14 — Desktop home (lot 2)

Plan: `docs/superpowers/plans/2026-12-14-desktop-home.md`. Branch `v4lgrind/desktop-appearance`, PR #57.

## Done
- `MediaRail` `shape` prop: from 1280 px, whole cards only (posters/squares 7 × ≥ 180 px,
  16:9 5 × ≥ 280 px, gap 24, container queries), no bleed; hover arrows on every desktop rail.
- `Section`: 22 px titles and a desktop-only "Tout voir" link.
- Home hero: built (latest item in progress, Reprendre / Détails / mark as played), then
  **dropped by the user** after seeing it (too generic for its trade-offs). Home keeps its header
  and opens on "Reprendre"; `HomeActions.vue` stays as the header's Cast/refresh buttons.
- Review fixes: rail arrows follow content changes, `role="list"` lands on the scroller,
  arrows only for a fine pointer (touch tablets at ≥ 1280 keep their taps).
- Also this session: web preview shows library images (`downloadService.getCachedImageUrl`),
  quiet themed placeholder instead of "No Image" (`LazyImg`).

## Verified
- `npx vitest run` 595/595, `npm run build` OK.
- User's real server in Orca: 2134, 1300, 1024 px, night and day.

## Next
1. Final review of lot 2, then lot 3 (library) and lot 4 (detail, opts its rails into `shape`).
2. Deferred: mobile cover sizes, mobile A–Z index, desktop full-screen music player.
