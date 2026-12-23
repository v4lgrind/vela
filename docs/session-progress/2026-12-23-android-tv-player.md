# Android TV interface: lot 2, the player

Branch `v4lgrind/android-tv-player`. Decisions and plan: `docs/specs/2026-12-22-android-tv.md`, "Lot 2 plan".

**Changed**
- `NativePlayerActivity` has a television mode (`activity_native_player_tv.xml`, `TvPlayerLogic.kt`): left and right skip 10 s, held they
  scrub, OK pauses, up and down show the controls, audio, subtitles and quality open in a panel on the right.
- Next episode: card with a 10 s countdown at the credits, cancelled with Back. TV-only setting "Play the next episode".
- Intro and credits markers are sent before the player starts (`streamMarkers.ts`). Phones get this too: "Next episode" now follows the credits marker.
- Back from the player, the menu no longer takes the focus: the WebView selects its first element by itself when the window gets the focus
  back and nothing is selected (`onWindowFocus` in `useDpadNavigation.ts`).

**Found**
- The emulator's Google keyboard can swallow the arrows before the page gets them. Stopping the keyboard fixes it; the trigger is unknown.
- `Alpha Test` in the E2E library lasts 5 s: use `E2E Movie` (90 s) to try the player.

**Checked**
- 855 unit tests, type check, Kotlin tests, Maestro `tv` shard on the TV emulator (home and player, 295 s).
- By hand on the TV emulator, in English and French: every key, panels, held arrows, Skip intro, countdown, setting off.
- Not checked: a real TV box, Android 11 and older, seek thumbnails, transcoded streams, quality change on TV, Plex on TV.

**Next**
1. The user tries it, then merges the PR.
2. Lot 3: libraries, detail pages, search. Plan to approve before coding.
