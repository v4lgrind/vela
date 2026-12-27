<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
    <img src="docs/assets/logo-light.svg" alt="Vela" height="96">
  </picture>
</p>

<p align="center">
  <b>A calm home for your films, series and music.</b><br>
  An offline-ready media player for your own <b>Jellyfin</b> or <b>Plex</b> server,
  on Android, Windows, Linux and in your browser.
</p>

<p align="center">
  <a href="https://github.com/v4lgrind/vela/releases/latest"><img src="https://img.shields.io/github/v/release/v4lgrind/vela?label=release&color=1f6fe0" alt="Latest release"></a>
  <a href="https://github.com/v4lgrind/vela/releases"><img src="https://img.shields.io/github/downloads/v4lgrind/vela/total?color=1f6fe0" alt="Downloads"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/v4lgrind/vela?color=1f6fe0" alt="MIT license"></a>
  <a href="https://v4lgrind.github.io/vela/"><img src="https://img.shields.io/badge/project%20page-v4lgrind.github.io-1f6fe0" alt="Project page"></a>
</p>

<p align="center">
  <img src="docs/screenshots/desktop-detail.webp" alt="Vela on a computer: the detail page of a film" width="900">
</p>

<table>
  <tr>
    <td><img src="docs/screenshots/phone-home.webp" alt="Home: continue watching, next up, recently added"></td>
    <td><img src="docs/screenshots/phone-detail.webp" alt="Film details"></td>
    <td><img src="docs/screenshots/phone-library.webp" alt="Film library grid"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/phone-player.webp" alt="Music player with the album cover"></td>
    <td><img src="docs/screenshots/phone-lyrics.webp" alt="Music player with synced lyrics"></td>
    <td><img src="docs/screenshots/phone-downloads.webp" alt="Downloads available offline"></td>
  </tr>
</table>

<table>
  <tr>
    <td><img src="docs/screenshots/tablet-detail.webp" alt="Film details on a tablet"></td>
    <td><img src="docs/screenshots/desktop-lyrics.webp" alt="Album page on a computer, with lyrics on the side"></td>
  </tr>
</table>

## Why Vela

- **Plays files as they are.** Vela checks what your device can decode and plays
  the original file whenever it can. The server only converts a video when the
  device really can't play it, or when you ask for a lower quality.
- **Works offline.** Download films, episodes and albums at the quality you choose,
  with their artwork, then watch or listen with no network.
- **Music is a first-class citizen.** Original quality (FLAC included), synced
  lyrics, background playback, playlists and Android Auto.
- **A quiet interface.** No clutter, a layout for phones, tablets and computers, light
  and dark themes.

## Features

- 🎬 Films and series, with resume, "up next", skip intro and seek-bar previews
- 🎵 Music in original quality, lyrics, playlists, radio, sleep timer, volume leveling,
  background playback
- 📻 Live TV from your Jellyfin server: channels, what is on now, programme guide, recordings
- ⬇️ Downloads to watch or listen offline
- 📡 On Android: Google Cast, AirPlay for music, 🚗 Android Auto
- 👥 Several servers and accounts side by side, Plex Home profiles
- 📺 Android TV (beta): movies and series with the remote only
- 🌍 English and French, following your device language or your choice

## Install

Download `Vela-<version>-android.apk` from the
[latest release](https://github.com/v4lgrind/vela/releases/latest), open it on your
phone or tablet and allow the install. Android 7.0 or newer is required.

Vela checks for new versions by itself and offers to install them
(*Settings → App*). Updates keep your accounts and downloads.

**Also available:** Windows (`Vela-<version>-windows-x64.exe`), Linux
(`Vela-<version>-linux-x86_64.AppImage`, make it executable then run it) and
Android TV (same APK, see below). Phones and tablets come first; Windows and Linux
have their own layout.

### In a browser

Host the web client next to your server, then open `http://<address>:8080` in Chrome,
Edge, Firefox or Safari, on a computer, a phone or an iPad:

```bash
docker run -d --name vela -p 8080:8080 --restart unless-stopped ghcr.io/v4lgrind/vela:latest
```

No downloads there, and the server converts the videos your browser cannot play.
A page in `https://` only reaches servers in `https://`:
[more about hosting](docs/web-client.md).

### Android TV (beta)

The same APK shows an interface made for the remote on a television or a box such as
a Chromecast with Google TV: movies and series, no music nor downloads yet. It has
only been tried on an emulator so far: tell us how it goes on
[your device](https://github.com/v4lgrind/vela/issues).

Vela finds the Jellyfin servers of your network, then shows a code to approve from
your phone (*Quick Connect*). You can also type the address, or use a password. With
several accounts, Vela asks who is watching when it starts.

## Connect to your server

**Jellyfin**: choose *Jellyfin*, enter the server address (for example
`http://192.168.1.10:8096`), then your username and password. *Quick Connect*
also works if it is enabled on your server. With an `http://` address, your password
and videos are not encrypted: keep it for your home network.

**Plex**: choose *Plex*, tap *Get a code*, open [plex.tv/link](https://plex.tv/link)
on any device and enter the code. Pick your profile (and its PIN if it has one),
then your server. At home Vela uses your local network; elsewhere it switches to
the internet address by itself.

To add another server or account: *Settings → Switch server* (on a television,
the first line of *Settings*). Plex users can
change profile from *Settings → Switch Plex profile*.

## Good to know

- **Offline:** downloaded items appear in *Downloads* and play without network,
  with their artwork. *Settings → Force offline mode* simulates having no network.
- **Quality:** music plays in original quality unless you set a limit in
  *Settings*; video is converted by the server only when your device cannot play
  the file or when you pick a lower quality in the player.
- **Seek-bar previews on Plex** require the server option *Generate video preview
  thumbnails*.

## Bugs and ideas

Open an [issue](https://github.com/v4lgrind/vela/issues). For a bug, please include:

- your Vela version (*Settings → App*) and your device;
- your server (Jellyfin or Plex) and its version;
- what you did, what you expected, and what happened;
- for playback problems, the logs from *Settings → Debug logs* (they can be exported).

## For developers

Build instructions, server compatibility notes and the architecture are in
[docs/development.md](docs/development.md).

## License and credits

Vela is released under the [MIT license](LICENSE).

Vela is an independent project. It is not affiliated with or endorsed by the
Jellyfin project or Plex, Inc. Jellyfin and Plex are trademarks of their
respective owners.

The screenshots show freely licensed works: Blender Studio open movies and
Creative Commons music. See [docs/screenshots/CREDITS.md](docs/screenshots/CREDITS.md).
