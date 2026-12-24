# Live TV: lot 3 (programme guide)

Branch `v4lgrind/live-tv-guide`. Decisions and plan: `docs/specs/2026-12-24-live-tv.md`.
Mockup B chosen by the user: the same time grid on every device.

**Changed**
- Channels | Guide switch on the live TV page. On a television it follows the arrows (`useTvFollow.ts`, shared with the library).
- `LiveGuide.vue`: channels in lines, 24 hours from the current half-hour, a line at the present time.
  A programme on air plays its channel, a later one opens its summary. TV, tablet and desktop also show the summary above the grid.
- A channel with nothing on air keeps a "No programme listed" block, so that it can still be played.
- `data-tv-grid` (`tvFocus.ts`): the remote enters the grid at the first programme shown on the line.
- Interaction tests: the test server gets one live TV channel (`e2e/support/global-setup.ts`).
- Phones and tablets: Android's Back closes the open window first, in the whole app (`closePopup` in `tvBack.ts`). It used to leave the page.

**Found**
- A block's `data-focus-key` is its channel, not its programme: the programme can end while the player is open.
- Only what is around the screen is drawn, plus one programme on each side: without it, a night-long block stopped the remote.
- When the guide moves on by half an hour, it scrolls back by as much, or the hours would slide under the viewer.
- Behind the player the page is kept but out of the document: its scroll reads as 0, and the screen may have turned.

**Checked** on a test Jellyfin 12.4: remote journey on the TV emulator (tab, play, Back, summary), touches on the phone emulator
(play, rotation, Back to the same place), Chromium with 25 made-up channels on TV, desktop and phone, upright and on its side.

**Not checked**: a real antenna and its guide, a real TV box, the Electron window, hundreds of channels.

**Known limits**
- On a phone, a five-minute programme is 13 px wide: too narrow for a finger, as on any time grid.
- The interaction tests check the guide's focus, not its layout: `expectTidy` refuses blocks cut by the edge, which a time grid always has.

**Next**: the user tries it on the real server, then PR 3.
