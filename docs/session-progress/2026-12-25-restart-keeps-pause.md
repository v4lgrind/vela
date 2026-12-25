# A restart of the native player keeps the pause

## Found
- Paused film, then another audio track (server conversion), quality or burned-in subtitle: playback started again. The
  native player closes and opens again for these, and always opened playing.

## Changed
- `useNativePlayer.ts` passes `startPaused` to the native player on a restart.
- `NativePlayerActivity` starts, then pauses in its first `onResume`, before any picture or sound. Opened directly on
  pause, Android sent the headset's play key to Vela's music player instead.
- E2E: `video/restart-paused.yaml` (shard 2).

## Checked
- The new E2E flow fails on 1.9.1 and passes with the fix on Android 17.0 (homelab), in direct play and with a film the
  server converts (MPEG-2 copy of the test film).
- Not checked by hand on the TV player, which shares this code.
