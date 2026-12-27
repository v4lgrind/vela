# Web client in production

Decided with the user: public Docker image + homelab behind the family gate; Chrome, Edge,
Firefox and Safari, computer and mobile.

## Found and fixed

- The browser profile promised HEVC, AV1 and MKV everywhere: now asked to the browser (`browserSupport.ts`).
- `<video>` had no error handler: a refused file loaded forever. Now converted, once, then an error is shown. Desktop too.
- Plex direct play sent the address without the token. Desktop too.
- Music converted to HLS cannot play in Firefox's `<audio>`: MP3 there.
- iPhone before iOS 17.1 (native HLS) lost the resume position and the subtitles.
- Downloads and offline mode hidden in the hosted build; the dev browser keeps them for UI work and e2e.
- Language choice in Settings (web and desktop); the server sees "Vela Web".

## Security review

- *Sign out* kept the token in the browser: the hosted build now erases the account and Jellyfin drops the token.
- Base image: nginx had critical CVEs in `nginx-unprivileged`; the official image is used, without root. Trivy: 0.
- `vue-i18n` updated. No HTML injection sink in the code; injected scripts and embedding are blocked (checked in Chrome).
- Capacitor updated to 8.7.2 (critical advisory GHSA-rvm3-566m-v7fv in the Android app; checked on the Android 16 emulator).
  Its new system bar margins shrank the app between two white bars on a WebView before 140: turned off
  (`capacitor.config.ts`), `MainActivity` keeps the margins and makes room for the keyboard.

## Checked

- Production image, Jellyfin 12.4, Chrome 159 and Firefox 162: sign-in, French, H.264/HEVC/AV1 in MP4 and MKV, music.
- All unit tests and the 182 journeys.

## Not checked

- Safari, iPhone, iPad: no such device here.
- Plex in a browser (unit tests only).

## Next

1. PR, merge, release (publishes the image; the first time, make the package public on GitHub).
2. Homelab: app `vela`, `tinyauth-famille`, DNS, dashboard link.
