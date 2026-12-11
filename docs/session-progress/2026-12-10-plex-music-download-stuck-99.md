# Plex music download stuck at 99 % — 2026-12-10

## Report
A friend downloading music from a Plex server: the download stays at 99 % forever.

## Investigation
- The JS progress is capped at 99 % (`downloadService.ts`, `Math.min(99, …)`) until
  `downloadForOffline` finishes. After the native file completes, it still waits for
  `cacheArtwork()` before the final 100 % callback.
- `cacheImage()` uses `Filesystem.downloadFile` with **no timeout**. Capacitor only sets
  timeouts when given (`HttpRequestHandler`: `if (connectTimeout != null)`), so
  HttpURLConnection waits forever on a dead connection.
- `cacheImage()` shares one promise per image path: every track of an album waits on the
  same album cover. One stuck cover request => the whole album stuck at 99 %.
- Plex connections are already known to stall after a network change
  (`src/backends/plex/http.ts` REQUEST_TIMEOUT_MS, `stalled.test.ts`); artwork was the
  one path left without a limit.
- Ruled out with a real PMS 1.43.6 in Docker (FLAC album): `?download=1` returns
  Content-Length, `/photo/:/transcode` answers in ~20 ms, the conversion path for audio
  returns decision 2000 so the original file is used. Native service retries with a 60 s
  read timeout, so a stall during the file itself fails instead of hanging.

## Change (not committed)
- `src/services/downloadService.ts`: `connectTimeout` / `readTimeout` of 15 s on
  `Filesystem.downloadFile` (artwork cache on Android).
- `src/services/downloadService.test.ts`: test that the timeouts are passed.

## Reproduced on the emulator (2026-12-11)
- Plex: unclaimed `plexinc/pms-docker` with `ALLOWED_NETWORKS=0.0.0.0/0` (no plex.tv account),
  FLAC album. A Python proxy on :32400 forwards to it and never answers `/photo/` requests
  (and echoes the CORS origin). `adb reverse tcp:32400`.
- Login bypassed through WebView devtools: `Preferences.set('vela_token:plex-test')` +
  `localStorage.session` with a `kind: 'plex'` connection on `http://localhost:32400`.
- Unfixed build: native log `Complete: Song`, Downloads screen "IN PROGRESS · Album 99%" forever.
- Fixed build, same setup: 99 % for ~15 s, then completed / 100 %.
- Fixed build, proxy not stalling: completes at once, covers cached (`Vela/Images/*_Primary.jpg`).

## Next
- Commit, push the branch, open the PR (not done yet: waiting for the user).

## Why the tests missed it, and the guards added (2026-12-11)
Unit tests mocked the download service (store) or only covered pure helpers;
the Maestro suite ran against a healthy local Jellyfin. The stall protection
existed only for Plex API calls (`plex/http.ts`), not for the artwork channel.

Branch `fix/download-stuck-99`:
- `src/architecture.test.ts`: every `Filesystem.downloadFile` call must set
  `connectTimeout` and `readTimeout` (red without the fix, green with it).
- Maestro `offline/06-stalled-artwork.yaml`, end of shard 3, between the new
  runner directives `!artwork-stall` / `!artwork-ok`: `scripts/e2e/stall-proxy.py`
  sits behind `adb reverse` and never answers `/Items/*/Images/`.
  The E2E album now has a `cover.jpg` (without one no image is requested).
- `music/album-player.yaml` and `_subflows/expand-player.yaml` found the
  mini-player as "the title below Third Track": with a cover the track list
  goes under the mini-player and that fails. The mini-player title now has
  `id="mini-player-title"` (MiniAudioPlayer.vue) and the flows target it.
  `music/queue.yaml` tapped the third track's "More" under the mini-player
  (opened the full player): it now scrolls the track list to mid-screen first.
- Local runs: unfixed APK fails flow 06 (tracks "Complete" natively, spinners
  forever); fixed APK passes the full shard 3 with the cover (9/9, 22 min, 7 image
  requests stalled), plus `music/lyrics` and `nav/search`.
