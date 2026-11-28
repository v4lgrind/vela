# 2026-11-28 — Like a track from the full-screen player

## Done

- Heart button in the bottom row of `ExpandedAudioPlayer.vue` (between
  Lyrics and Cast/Queue). Filled + accent color when the track is a favorite;
  `aria-pressed`, labels `audio.favoriteAdd` / `audio.favoriteRemove`.
- `src/composables/useTrackFavorite.ts`: loads the playing track's favorite
  state (`catalog.item(id).user.favorite`) on every track change; toggle is
  shown at once and undone with a toast (`audio.favoriteFailed`) if the
  server refuses. Hidden while unknown (loading, offline) and on servers
  without `capabilities.favorites` (Plex).
- `UserDataPort.setFavorite?` (optional); Jellyfin implements it with
  `POST` / `DELETE /UserFavoriteItems/{id}`. These are the same favorites as
  the library's Favorites filter.
- Tests: `useTrackFavorite.test.ts` (4), Jellyfin backend test (1). Full
  suite 487/487, `vue-tsc` clean.

## Jellyfin bug found (10.11.3, still in 12.4.0) and workaround

A like on the track being played was undone 10–40 s later. Reproduced with
curl only (no app): after `POST /UserFavoriteItems/{id}` during a playback
session, the next `/Sessions/Playing/Progress` (and `/Stopped`) writes back
`IsFavorite` as it was when the track started. Restarting the session does
not help; re-sending the favorite after the stopped report sticks. Same on
Jellyfin 12.4.0 (latest stable, 2026-10-26), both ways: an unlike during
playback is undone too. No known upstream issue found. Not covered: a like
made elsewhere (Jellyfin web, another client) on the track the app is playing.

Workaround: `audioPlayerService.noteFavorite(id, favorite)` (called by
`useTrackFavorite` after a successful toggle on the reported track) makes the
service re-send the choice after each progress report and after the stopped
report of that track.

## Verified on the emulator

Real taps on the heart, during playback: liked Song 3.1 → still a favorite on
the server after 25 s (2 progress reports) → next track shows an empty heart
→ back to Song 3.1 shows a full heart, read again from Jellyfin.

Again on Jellyfin 12.4.0: unlike, like, unlike on the same playing track, each
state held on the server across progress reports, the stopped report and 12 s
after; back on the track, the heart shows the last choice.

## Next

- Test on the phone, then commit + push to `v4lgrind/plex-amp-rea` (PR #51).
- Plex: not supported (no favorites capability). Plexamp's equivalent is a
  rating of 10 (`PUT /:/rate`) if ever wanted.
