# AirPlay speakers: dropouts and failed connections, 2026-12-21

Reported: dropouts and unreliable connection on new AirPlay speakers ("Crystal Punch Waves").
They were not visible on the LAN during the session, so nothing was tested on them.

## Found (measured against shairport-sync 5.9 in Docker, with a script feeding cliairplay like Vela)
- `TeeAudioProcessor` calls its sink's `flush` at the end of every track, not only on seeks:
  Vela flushed cliairplay there, and on every pause. The buffer lead was lost and never came
  back (the feed is real time), so later 400 ms stalls were audible (600 ms of music lost, 0 now).
- cliairplay v0.5.8 failed to connect to the AirPlay 1 receiver (4/4); v0.5.31 connected (4/4).
- An AirPlay 2 receiver that requires PTP refuses the native flow (SETUP 400), because Android
  can't bind the PTP ports. `airplay2-compat` works.
- `[ERROR]` lines of non-fatal commands showed the app as disconnected while music kept playing.

## Changed
- cliairplay v0.5.8 → v0.5.31 (`native/airplay/Dockerfile`, now needs `patch`; `libcliairplay.so` rebuilt).
- `AirPlayManager.kt`: flush only on real player flushes and wait for the ack before writing;
  PAUSE/PLAY instead of flush; release the receiver after 2 min not playing; compat flow first
  for non-Apple AirPlay 2 receivers, then `auto`; up to 3 reconnects after a drop; one command
  pipe per process; WARN/ERROR/starved lines go to logcat (tag `AirPlay`).
- `MusicService.kt`: `ForwardingAudioSink` reports real flushes.

## Left
- Test on the speakers and on the Apple TV (pause, seek, next, 2 min pause, Wi-Fi drop):
  the Kotlin side was only compiled and unit-tested, never run on a device.
- If it still cuts: `adb logcat -s AirPlay AirPlayPlugin` (route, starved, reconnecting).
- AirPlay 1 speakers that only advertise `_raop._tcp` are not discovered.
