# Desktop (Linux): 4K HDR10 remux looks too bright / washed out

**Date:** 2026-12-06
**Status:** analysis only, no code change yet.

## Symptom

"Interstellar" 4K REMUX (library "Films 4K") looks much brighter in Vela on a
Linux PC than in the Jellyfin web UI.

## Investigated

- Desktop (Electron) playback uses `target: 'web'`
  (`src/composables/player/usePlayerSession.ts:181`), so `negotiate.ts` sends the
  static `deviceProfile` from `src/backends/jellyfin/playback/profiles.ts`.
- That profile's HEVC CodecProfile declares
  `VideoRangeType EqualsAny SDR|HDR10|HLG|DOVIWithHDR10` unconditionally: no check
  of the display or of the platform's HDR support.
- jellyfin-web 12.4 (bundled `main.jellyfin.bundle.js`, function `supportsHdr10`)
  only adds `HDR10|HDR10Plus` for Chrome/Edge desktop, Safari, Tizen/webOS/Vidaa
  and Firefox **on macOS**. Firefox on Linux → `SDR` only.

## Reproduction (local Jellyfin 12.4 in Docker, synthetic 4K HEVC Main10 HDR10 + DTS 5.1 MKV)

| Profile sent to PlaybackInfo | Server decision |
|---|---|
| Vela desktop `deviceProfile` | DirectPlay = true → raw HDR10 (PQ/BT.2020) to the `<video>` |
| Same, HEVC range limited to `SDR` | Transcode, reasons `AudioCodecNotSupported,VideoRangeTypeNotSupported` → HDR→SDR on the server |

Fresh 12.4 server: `EnableTonemapping` defaults to **false** (no HW accel).

## Root cause (likely)

Vela desktop tells the server it can show HDR10, so the server sends the PQ
stream untouched. Chromium/Electron on Linux has no HDR output path; the PQ
signal ends up displayed without proper tone mapping → washed-out, too-bright
picture. The web UI (depending on browser) asks for SDR and gets a server-side
tone-mapped transcode. Not verified visually here (VM has no GPU / HDR display).

## Next steps

1. Confirm with the user: Linux player = Vela desktop? Web UI browser/OS? Dashboard
   play method for each session.
2. Fix: on desktop, only declare HDR range types when the platform can render them
   (`matchMedia('(dynamic-range: high)')`, and not on Linux); otherwise `SDR`
   with `IsRequired: true` for HEVC/AV1/VP9 → server tone maps.
3. Make sure the server has tone mapping enabled (Dashboard → Playback →
   Transcoding), otherwise the SDR transcode is washed out too.
4. Add a negotiate test with an HDR10 fixture.

## Update 2026-12-09: tested against the real server (Jellyfin 12.4, QSV)

The first hypothesis was **wrong for this case**. Evidence from the server logs and frames:

- File: HEVC Main 10 HDR10 (no DV), 3 x DTS-HD MA. Server: QSV, `EnableTonemapping=true`,
  bt2390, peak 100, desat 0 (defaults).
- Vela Desktop sessions (2026-12-06 17:23-17:26): `FFmpeg.Transcode` logs, HEVC -> h264_qsv
  with `tonemap_opencl ... tonemap=bt2390:peak=100` -> **SDR BT.709**. The desktop web player
  forces a transcode on resume / burn-in subtitle / audio switch / quality change
  (`useWebPlayer.ts` 350, 401, 503, 552), so the server tone maps.
- Jellyfin Web on "Chrome" (2026-12-06, 2026-12-08): `FFmpeg.DirectStream` logs, `-codec:v copy`
  -> **raw HDR10 PQ** sent to Chrome (jellyfin-web claims HDR10 for any desktop Chrome).
- Frame luma (YAVG, 4 timestamps) via jellyfin-ffmpeg: server pipeline (tonemapx bt2390) is
  within 1% of a BT.2408 reference conversion (203-nit reference white). PQ shown without
  tone mapping is 12-26% darker and greyer.

Conclusion: Vela shows a correct SDR conversion. The darker image is most likely Chrome
(on Linux) displaying the HDR10 stream without proper tone mapping. To confirm: force a
transcode in the web UI (quality 60 Mbps); if it then matches Vela, confirmed.

Latent Vela issue still valid: a fresh start (no resume, no subs) in Vela Desktop gets
DirectPlay of HDR10 and would hit the same Chromium limitation. Fix idea unchanged
(declare HDR ranges only when the platform renders them).

## Update 2026-12-11: user's side-by-side screenshot (Vela left, Jellyfin Web right)

- Scene located at 00:18:03-00:18:04. Live sessions at the time: Vela Desktop = Transcode h264
  (server tone map), Chrome = DirectStream with `-codec:v copy` from 00:18:01 (raw HDR10).
  Same client IP for both (behind a proxy, so the OS cannot be read from the server).
- Mean luma of the picture area (YAVG): Vela screenshot 99, server tone map render 91-95
  (match, also visually); Chrome screenshot 70; raw PQ shown as SDR 85-87.
- So Chrome applies its own HDR handling and lands ~25-30% darker than the server's
  standard conversion, and also darker than no conversion at all.

Conclusion: Vela's brightness is the server's standard (BT.2390/BT.2408) conversion, the same
one Jellyfin Web gets when it transcodes. The web UI in DirectStream is the outlier. Open
question: is HDR enabled on the user's desktop/monitor? If yes, Chrome may be outputting real
HDR (screenshots then look dim and are not comparable), and Vela would be losing HDR.

## Update 2026-12-11 (2): why Vela Desktop gets a transcode

Ran Vela's real `negotiate()` (vite-node) against the server and probed the first HLS segment:

| Request | Video received |
|---|---|
| start at 0, quality Auto | HEVC HDR10 copied (only AudioCodecNotSupported: DTS) |
| resume, quality Auto | HEVC HDR10 copied |
| start at 0, quality 4K (80 Mbps) | **H.264 SDR re-encode, -b:v 66634055** |
| resume, quality 4K | HEVC HDR10 copied |

The real Vela jobs (00:43:56, 00:46:10) are H.264 from t=0 with exactly `-b:v 66634055`
(= 1.05 x source video bitrate; a 60 Mbps cap gives 59360000, 80/120 Mbps give 66634055).
So the user most likely has Settings > Quality = "4K" (80 Mbps, `preferredBitrate`).

Cause in code: `requestFor()` in `src/backends/jellyfin/playback/negotiate.ts` sets
`shouldForce = ... || selectedBitrate > 0` and `AllowVideoStreamCopy: false` when there is no
StartTimeTicks. A cap ABOVE the source bitrate (80 > 74.7 Mbps) still forces a full re-encode:
HEVC 4K -> H.264, HDR -> SDR tone mapped by the server. The TS vs fMP4 container is not a factor.

Fix idea: only force a re-encode when the cap is below the source bitrate (MediaSource.Bitrate),
otherwise send the cap without AllowVideoStreamCopy=false / without stripping DirectPlay.

## Update 2026-12-11 (3): REAL cause of the Vela transcode (supersedes "(2)")

The quality-cap theory was wrong: Vela set to Auto still gets H.264 + server tone map.
Vela's actual plan URL (from Settings > Logs) has no AllowVideoStreamCopy=false and allows
HEVC HDR10. Replaying that exact URL (same DeviceId, Electron UA) gives HEVC copy, because
Jellyfin's **master.m3u8 lists two variants**:

1. `hvc1.2.4.L153.B0`, VIDEO-RANGE=PQ -> video stream copy (HDR10)
2. `avc1.640033`, VIDEO-RANGE=SDR, `AllowVideoStreamCopy=false` -> H.264 re-encode + tone map

hls.js 1.6.15 drops variants whose CODECS fail `MediaSource.isTypeSupported`. In Electron 43.1.1
on Linux (tested here under xvfb): hvc1 -> false, avc1 -> true. So hls.js picks the SDR H.264
variant and the server re-encodes. Chrome (jellyfin-web, fMP4) on the same PC supports HEVC
and picks variant 1 (HDR10 copy). Quality setting is irrelevant (the 4K cap issue still exists
separately for start-at-0).

To confirm on the user's PC: Vela devtools (Ctrl+Shift+I) ->
`MediaSource.isTypeSupported('video/mp4; codecs="hvc1.2.4.L153.B0"')`.
Options: enable VAAPI/HEVC platform decoding in Electron on Linux (then Vela would render HDR10
like Chrome, i.e. darker), or keep the SDR variant on purpose (server tone map).

## Update 2026-12-11 (4): correction, the real selector is hls.js VIDEO-RANGE preference

On the user's PC `MediaSource.isTypeSupported('video/mp4; codecs="hvc1.2.4.L153.B0"')` is
**true** in Vela, so "(3)" (Electron can't decode HEVC) was wrong.

Ran hls.js 1.6.15 in Electron 43 (xvfb) on the real master playlist, HEVC support simulated:
- levels seen: `avc1.640033/SDR`, `hvc1.2.4.L153.B0/PQ`; firstLevel = HEVC, but the level
  actually loaded is **avc1/SDR**.
- same with an HDR display simulated (`dynamic-range: high` = true).
- with `videoPreference: { preferHDR: true }` -> **hvc1/PQ** is loaded (HDR10 copy).

Root cause: `new Hls({...})` in `src/composables/player/useWebPlayer.ts` (initHls) sets no
`videoPreference`, so hls.js keeps to the SDR variant Jellyfin adds to the master playlist
(H.264, AllowVideoStreamCopy=false) -> server re-encode + tone map. Quality setting irrelevant.

Fix idea: pass `videoPreference: { preferHDR: isHdrDisplay }` with
`matchMedia('(dynamic-range: high)').matches`: HDR screen -> HDR10 copy; SDR screen -> keep the
server tone-mapped SDR (which matches the reference conversion). Not applied yet.

## Fixes applied 2026-12-11 (branch `fix/desktop-hdr-variant-and-quality-cap`, not committed)

1. Quality cap above the source no longer forces a re-encode:
   `src/domain/quality.ts` `effectiveBitrateCap(cap, sourceBitrate)` (+ `quality.test.ts`),
   exported from `@/domain`; `usePlayerSession` exposes `effectiveBitrate` (cap dropped when the
   version's bitrate fits under it) and sends it as `maxBitrate`; `useWebPlayer.switchQuality`
   forces the server stream only when `effectiveBitrate > 0` (or burn-in).
2. hls.js prefers the HDR variant on an HDR screen:
   `src/utils/hdr.ts` `isHdrDisplay()` + `hlsVideoPreference()` (+ `hdr.test.ts`), spread into
   `new Hls({...})` in `useWebPlayer.initHls`. SDR screen: unchanged (server tone-mapped SDR).

Verified: full vitest suite 82 files / 516 tests green; `npm run build:skip-types` OK.
hls.js behaviour itself was checked in Electron 43 + hls.js 1.6.15 against the real playlist
(preferHDR:true -> hvc1/PQ loaded).

Next: user tests on an HDR screen with a build that contains the fix (check
`matchMedia('(dynamic-range: high)')` is true there, i.e. HDR enabled in the desktop).
Not done: committing/PR (other unrelated WIP is in the working tree: downloads/Maestro files,
must stay out of this commit). Separate open point: on an SDR screen the desktop profile still
declares HDR10 for DirectPlay (raw HDR in Chromium = dark picture, like Jellyfin Web).
