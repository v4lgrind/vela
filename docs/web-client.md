# Web client

Vela in a browser: static files served by nginx, published as
`ghcr.io/v4lgrind/vela` at each release (`Dockerfile.web`, `docker/web/nginx.conf`).
The container keeps nothing: the browser keeps the account and talks to the
Jellyfin or Plex server directly.

Settings (theme, audio and subtitle languages, subtitle size, library order and
view, next episode, loudness) are saved in the user's Jellyfin account, so they
follow them on the web, Android and desktop. Quality, offline mode and sidebar
depend on the device and stay on it. With Plex, all settings stay on the device.

## Host it

```yaml
services:
  vela:
    image: ghcr.io/v4lgrind/vela:latest
    restart: unless-stopped
    ports: ["8080:8080"]
```

- **Page in `https://`: the server must be in `https://` too.** Browsers block the
  rest. A page in `http://` reaches both, without encryption.
- **Login gate in front (Authelia, TinyAuth…)**: put it on Vela, not on the
  Jellyfin address the browser calls.
- **Jellyfin** answers any web page by default. If you filled in *Dashboard →
  Networking → CORS hosts*, add the address of Vela.
- **Under a sub-path** (`/vela/`): works, the proxy must remove the prefix.

## What differs from the apps

| | Browser |
|---|---|
| Downloads, offline mode, Cast, AirPlay | No |
| Video | The browser is asked which codecs it plays (`src/utils/browserSupport.ts`); the server converts the rest. MKV files are repackaged, not converted, when the video itself plays |
| A file the browser refuses anyway | Asked again, converted, from the same position |
| Sign out | Forgets the account; the apps keep it in the list |
| Interface language | Browser language, or *Settings → Language of Vela* |

## Security

- The token is kept in the browser (`localStorage`), never in the container. *Sign out*
  erases the account from the browser; Jellyfin also drops the token. For Plex, remove the
  device in the Plex account settings.
- Only scripts of the image run (Content-Security-Policy), and no site can embed the page.
  The page may call any address, since the user types the one of the server.
- nginx runs without root and also works with `read_only: true` (plus `tmpfs: [/tmp]`),
  `cap_drop: [ALL]` and `security_opt: ["no-new-privileges:true"]`.

## Check a change

```bash
docker build -f Dockerfile.web -t vela-web . && docker run --rm -p 8080:8080 vela-web
```

Playwright's Chromium has no H.264: play videos in a real browser.
