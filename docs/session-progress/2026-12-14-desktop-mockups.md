# 2026-12-14 — Desktop layout: decisions, mockups, plan (lot 1)

## Done
- Grilling session on the desktop look (≥ 1280 px). All decisions are in
  `docs/superpowers/specs/2026-12-14-desktop-layout.md`.
- Four HTML mockups, validated one by one by the user, in `design-mockups/desktop/`:
  `1-shell.html`, `2-home.html`, `3-library.html`, `4-detail.html`, sharing `_desktop.css` and
  `_desktop.js` (shell, icon sprite with `i-` ids, mockup toolbar; H shows the toolbar again).
  Linked from `design-mockups/index.html`.
- Implementation plan for lot 1 (shell: sidebar, player bar, queue/lyrics panel):
  `docs/superpowers/plans/2026-12-14-desktop-shell.md`.

## Not done yet
- No app code changed. Nothing committed yet (mockups, spec, plan are uncommitted on
  `v4lgrind/desktop-appearance`).

## Next
1. User reviews the lot 1 plan and picks an execution mode, then execute it.
2. Plans for lot 2 (home), lot 3 (library), lot 4 (detail).
3. Deferred: mobile cover sizes, mobile A–Z index (user dislikes it), desktop full-screen music player.

## Gotchas found
- In the mockups, an element id equal to an icon `<symbol>` id breaks `getElementById` (the sprite
  is inserted first). Icons are now `i-*`.
- `DESIGN.md` still says "no arrows on rails": to update with lot 1/2.
