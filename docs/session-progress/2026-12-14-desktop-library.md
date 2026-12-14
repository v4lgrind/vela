# 2026-12-14 — Desktop library (lot 3)

Plan: `docs/superpowers/plans/2026-12-14-desktop-library.md`. Branch `v4lgrind/desktop-appearance`, PR #57.

## Done (≥ 1280 px only)
- Sticky toolbar (`LibraryToolbar.vue`) instead of the chips + sheet: Téléchargés, Non vus / Favoris,
  Genres menu ("Thriller +1"), Réinitialiser (filters only), Trier menu, ↑↓, grid/list.
- Grid: 7 columns ≥ 180 px, gap 24; no A–Z index on desktop (`showAlphaIndex`).
- List view = `LibraryTable.vue` (films/series, albums, playlists, artists; count columns only when sent).
  Jellyfin browse now asks for Genres, DateCreated, ChildCount.
- Songs tab = `SongTable.vue`: sortable Titre/Album/Durée (new sorts `album`, `duration` on Jellyfin, Plex, offline),
  ▶ on hover, current in blue, double-click / Enter plays, ♥ (hidden offline), music context menu.

## Verified
- `npx vitest run` 623/623, `npm run build` OK.
- User's server in Orca: 2134 / 1300 / 1024 px, night and day, films grid + table, genre menu,
  music albums / artists / playlists / songs, duration and album sorts.

## Next
1. Final review of lot 3, then lot 4 (detail page).
2. Plex track sorts (`album.titleSort`, `duration`) not checked on a live PMS.
