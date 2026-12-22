# AirPlay: in-app logs to diagnose a failed connection, 2026-12-22

Reported: the phone can't connect to AirPlay speakers away from home, with a VPN to home on.
Remote adb over that VPN did not work (the dev VM can't reach the phone).

## Found
1. The VPN captured the traffic to the speaker ("Route to <speaker>: via tun0"). Home and the visited
   network use the same subnet, so only single hosts (/32) can be allowed in the VPN, not the subnet.
2. With the VPN off, it still hung. cliairplay binds to the first IPv4 interface it finds unless given
   `--if`; if that is mobile data, the answers never come back and it waits without an error.
   Reproduced in Docker (two networks, shairport-sync): SYN_SENT from the wrong address without
   `--if`, connected in 10 ms with it.
3. Connected but silent: Vela asks Sonic for 44.1 kHz, then restarts the player, and Sonic forgets the
   rate on `reset()`. Every track not in 44.1 kHz reached the tee at its own rate and was dropped.
   Reproduced on the emulator with a stub sender (48 and 96 kHz, 16 and 24 bits), fixed there.

## Changed
- `ResamplingAudioProcessor.kt`: gives Sonic the output rate again on every configuration.
- AirPlay lines now reach Settings → Debug logs ("Copy all"): receivers found, sender output
  until connected, exit code, errors.
- `AirPlayDiagnostics.kt`: interface used to reach the speaker (Wi-Fi or VPN `tun0`), and a TCP
  probe when a connection fails.
- `AirPlayManager.kt`: passes `--if` with the address that faces the speaker; a connection attempt
  is killed after 15 s (cliairplay ignores SIGTERM while connecting).

## Checked
Type check, 711 web tests, 9 audio unit tests, signed release build (1.8.5-nightly.5,
versionCode 1080505). Confirmed by the user on the KEF speaker: connects and plays.

## Left
- AirPlay with the VPN on, limited to the home hosts (/32): not tried.
