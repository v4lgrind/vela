# Desktop (Linux) codec behaviour, live test on the user's laptop

**Date:** 2026-12-16 — branch `codec-compatibility`, no code change yet.

## Setup

- Laptop: Zenbook 15 UM3504DA, Ryzen 7 7735U, Radeon 680M (VCN 3.1: HW decode H.264,
  HEVC 10-bit, VP9, AV1), OLED 2880x1620, CachyOS, **niri** (Wayland, no GNOME), fish shell.
- Vela 1.8.0 AppImage, real server (Jellyfin), quality "Auto".
- Driven from the VM through `orca serve --grant-desktop-control` on the laptop + `orca computer
  --environment asus`. Accessibility had to be turned on by hand under niri:
  `busctl --user set-property org.a11y.Bus /org/a11y/bus org.a11y.Status IsEnabled b true`,
  then Vela relaunched with `ACCESSIBILITY_ENABLED=1 ... --force-renderer-accessibility`.
- Probes (laptop, read-only): `pactl list sink-inputs` (does Vela output audio?) and amdgpu
  `/proc/<pid>/fdinfo` `drm-engine-dec` (is the GPU decoding video?).

## Results (15 s per title, unstarted films only)

| Title | Source | Vela decision | Audio out | GPU dec | Verdict |
|---|---|---|---|---|---|
| 1917 | H.264 + AC3 5.1, mkv | DirectPlay | **none** | yes | bug: silent |
| Alien : Romulus | H.264 + E-AC3 5.1 | DirectPlay | **none** | yes | bug: silent |
| Abigail | HEVC SDR + E-AC3 5.1 | DirectPlay | **none** | yes (HEVC HW OK) | bug: silent |
| Anora | H.264 + DTS | video copy, audio -> AAC | yes | yes | OK |
| Frieren S1E2 | HEVC 1080p + AAC 2.0 | DirectPlay | yes | yes | OK |
| Dunkirk | HEVC HDR10 4K + lossless | H.264 4K re-encode 67 Mbps + AAC | yes | yes | by design (SDR screen) |
| Dune | HEVC DV P7/HDR10 4K + TrueHD 7.1 | H.264 4K re-encode 71 Mbps + AAC | yes | yes | by design (SDR screen) |

## Findings

1. **AC3 / E-AC3 direct play is silent on desktop Linux.** The web `deviceProfile`
   (`src/backends/jellyfin/playback/profiles.ts`, mkv/mp4 DirectPlay ~l.313-332) declares
   `ac3,eac3`; Electron/Chromium on Linux cannot decode them, so Vela opens no audio stream.
   Fix idea: filter the web profile's audio codecs by `MediaSource.isTypeSupported` /
   `canPlayType` (like `withDeviceAudioCodecs` does for native), so the server copies the video
   and converts only the audio to AAC (the Anora path). Not yet confirmed by ear.
2. HDR on an SDR screen: hls.js keeps Jellyfin's SDR H.264 variant (see
   `2026-12-06-desktop-hdr-washed-out.md`), so 4K HDR is fully re-encoded and tone mapped by the
   server. Intended, but the stream info only shows `AudioCodecNotSupported` (first reason;
   the real cause of the video re-encode is the variant choice), which is misleading.
3. "Infos du média" lists no audio or subtitle tracks (video + source only).
4. Settings > Thème hint says "« Auto » suit le mode d'affichage d'Android" on desktop.

## Not tested

Subtitles (ASS external / PGS burn-in), AV1, VP9, Opus/FLAC, resume and quality-preset paths.

## User confirmation

1917 (Films, AC3): no sound at start; switching audio track (forces a server stream) gave sound,
but very quiet -> AAC 5.1 downmixed by Chromium to the laptop's stereo speakers.

## Fix (uncommitted, branch `codec-compatibility`)

- Web `deviceProfile`: DirectPlay audio lists drop `ac3,eac3,mp2` (same list as
  `src/utils/desktopCodec.ts` for downloads); HLS transcoding `MaxAudioChannels` 6 -> 2;
  new `VideoAudio` CodecProfile `AudioChannels <= 2` so the server downmixes 5.1 (with its boost),
  like jellyfin-web on desktop.
- Tests: `profiles.test.ts` (2 new), golden `web-default.json` updated. 707/707 green, vue-tsc OK.
- AppImage built: `release/Vela-0.1.0-linux-x86_64.AppImage` (version 0.1.0 = local build).

## Next

Live check on the laptop with that AppImage: 1917 / Alien : Romulus should become "video copy +
AAC 2.0" with sound at normal level, Frieren (AAC 2.0) still DirectPlay. Then commit + PR.
