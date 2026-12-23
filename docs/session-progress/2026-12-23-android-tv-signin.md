# Android TV interface: lot 4 (sign-in, accounts, settings)

PR 74, branch `v4lgrind/android-tv-signin`. Decisions and plan: `docs/specs/2026-12-22-android-tv.md`, "Lot 4 plan".
Lots 1 to 3 (PR 71, 72, 73) are on `main`.

**Changed**
- `http://` servers work on Android, phones included: `allowMixedContent`, plus a native relay for images (`src/utils/httpImages.ts`).
- Jellyfin servers are found on the network (`ServerDiscovery.kt`, UDP 7359).
- Television sign-in, one step per history entry: `TvLoginPage.vue` and `src/components/tv/login/`.
- "Who's watching?" at a cold start with two or more accounts (`src/router/index.ts`).
- A Plex profile protected by a PIN shows a lock and asks for it each time (`TvPinDialog.vue`, `unlock` in the session store).
  A profile saved before this build asks for it only after its next sign-in.
- The TV interface is 25 % smaller, chosen by the user on a 4K emulator: 1280 x 720 page (`usePlatform.ts`) and player (`withTvSize`).
- Television settings with the language of the app: `TvSettingsPage.vue`, `AppLocalePlugin.kt`.
- Remote-only journey `.maestro/tv/signin.yaml`; the other television journeys sign in with the remote too.

**Found**
- WebView 143 blocks `<img>` from `http://<IP>` even with mixed content allowed; `fetch` is allowed.
- Changing the app language recreated the activity until `layoutDirection` was added to `configChanges`.
- An answer that comes after Back must be ignored at every sign-in step: the review found four places that did not.

- A WebView ignores a density set on the activity's context: only its viewport tag changes the page width, with `useWideViewPort`.
- Maestro waits for a still image after a key: 6 s with the player's timeline moving, longer than the controls stay. Pause first.

**Not checked**: a real TV box, Plex on TV (profiles and PIN only in unit tests), discovery against a real server
(the emulator had a fake one), the language choice before Android 13.
