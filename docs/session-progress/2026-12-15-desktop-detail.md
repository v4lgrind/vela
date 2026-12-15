# 2026-12-15 — Desktop detail page (lot 4)

Branch `v4lgrind/desktop-appearance`, PR #57. Plan: `docs/specs/2026-12-15-desktop-detail.md`.

## Done
- **Hero (desktop):** full-bleed backdrop + cover on the left (`DetailHero`), blocks shared with phones via `createReusableTemplate`. No fan art → blurred cover as backdrop; episodes keep their still sharp and show no cover.
- **« Depuis le début »** on every size for a started movie/episode; `startMs=0` honored online and offline.
- **Series (desktop):** season tabs (next-up season first) + `EpisodeGrid` inline, « Télécharger la saison N »; the season page uses the same grid. Stale answers dropped (`latestOnly`, `useSeasonTabs`).
- **Album/playlist (desktop):** `SongTable` (album mode: track numbers, no cover, no Album column, no sorting; playlists keep covers, unsorted). « Autres albums de <artiste> » on every size (online only, 20 max).
- **Rails (desktop):** cast as round photos (10/8/6 per row, faces framed at 30 %), « Dans la même veine » like the home poster rails.
- **Extra requests:** sharp home and hero images (`homeImageSizes`, `detailHeroSizes`), sidebar libraries in alphabetical order, albums sortable by album artist (Jellyfin `AlbumArtist`, Plex `artist.titleSort`, offline).

## Review points kept as is
- Desktop series page: no season-level « marquer vu » / season link (mockup).
- Album table: no download spinner nor « ⋯ » button per row (right click keeps the menu, as in the library songs tab).
- Multi-disc albums: track numbers restart per disc without a separator (same as the phone list).
- « Depuis le début » overwrites the server resume point once playback runs (standard).

## Not verified
- Plex album-artist sort on a live Plex server.
- Native Android (tablet) rendering; touch-pointer (`pointer-coarse`) rendering of the episode cards.

## Next
- Final lot 4 review, then `/ship` (user).
- Lot 5 of `docs/superpowers/specs/2026-12-14-desktop-layout.md`.
