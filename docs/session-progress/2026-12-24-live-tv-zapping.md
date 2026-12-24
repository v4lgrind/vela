# Live TV: lot 2 (channel change in the player)

Branch `v4lgrind/live-tv-zapping`. Decisions and plan: `docs/specs/2026-12-24-live-tv.md`.

**Changed**
- Next and previous channel in the order of the channels page, round at both ends (`useChannelZapping.ts`).
  Buttons on touch and desktop, Page Up and Page Down, channel keys, left and right on the remote while the controls are hidden.
  Up and down show the controls and OK pauses, as in a movie: the user tried up/down for channels and refused it.
- Each channel is a new player page. The next one waits until the previous has given its tuner back (`tunerBusy` in
  `usePlayerSession.ts`), and only the last of a quick series is opened (500 ms).
- The name and programme show during the whole wait, in the page and in the native TV player.
- Full screen (desktop) and landscape (phone) are kept from one channel to the next.
- After a playback error, changing channel still works.

**Found**
- The server frees the tuner with the stop report, but takes up to 5 s more to stop the conversion: Vela no longer waits for that.
- A stop sent while the native player is being created reaches nobody: each opening has a number (`wantedOpening`).
- The television navigation stops the arrows on `window`: the player listens there too.
- Tests that open a page by its address, without a touch, make Android's Back quit the app: use real touches.

**Checked** on a test Jellyfin 12.4 with three fake channels: phone and TV emulators, Chromium for the desktop path.
Never more than one live stream open on the server; none left after leaving.

**Not checked**: a real antenna, a real TV box, the Electron window, a tuner limited to one stream.

**Known limit**: after Back, the TV list selects the channel first opened, not the last one watched.

**Next**: the user tries it on the real server, then lot 3 (guide, mockup first).
