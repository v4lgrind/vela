# Video player crash on open (Pixel 10, Vela 1.9.0)

## Found
- Every video crashed the app: `NullPointerException` in `UiModeManager.getDisplayId`, from `isTelevision()` called by
  `NativePlayerActivity.attachBaseContext` (added with the TV player, #72).
- Recent Android versions need an attached activity context there. Android 16 (API 36, our emulators and CI) does not,
  so neither reproduces it. The crash log came from the phone.

## Changed
- `DeviceKindPlugin.kt`: `isTelevision()` reads the UI mode from `resources.configuration` instead of `UiModeManager`.
- `ItemDetailsPage.vue`: on a season page (phone, tablet), the play button and its dark veil hid the 100 x 56 px episode
  still. It is now a small button in the corner, with a 44 px tap area.

## Checked
- Interface tests on phone (53) and tablet (42) pass.
- 50 Android unit tests pass.
- Homelab emulators (API 36), direct play of a film: TV detected with the TV player, phone detected with the touch player.
- Confirmed fixed by the user on the Pixel 10 (local build 1090006).

## Then
- Released in 1.9.1 (2026-12-25).
- Reproduced on Android 17 emulators (API 37.0 and 37.2): 1.9.0 crashes, the fix plays. API 36 and 36.1 never crash.
- Android E2E in CI: phone (shards 1, 2, 3) and tablet now run on both API 36 and 37.0 (the 37.2 image has no hardware video
  decoder, so no direct play). No `android-tv` image exists for
  API 37, so the TV shard stays on API 36.
