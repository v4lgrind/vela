# Settings saved in the Jellyfin account (2026-12-27)

Asked: a user's settings should not stay in one browser.

## Changes

- `MediaBackend.preferences` (optional port); Jellyfin stores one JSON value in `/DisplayPreferences/vela`
  (client `vela`: per user, unseen by other clients). Plex has none: settings stay on the device.
- `src/store/account-preferences-store.ts`: compares the device, the server and the last known values.
  A setting changed here wins, any other takes the server's value.
- `src/composables/useAccountPreferences.ts`: when it syncs (sign-in, change, back online, app back on screen).
- On the device only: video and music quality, offline mode, sidebar, language of Vela.
- `.maestro/scripts/resetUserData.js` clears them, or a flow would start with the theme of the previous one.

## Known limit

A setting changed offline is lost if another account signs in on the device before it is sent.
