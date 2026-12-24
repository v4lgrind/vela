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

**Found**
- A block's `data-focus-key` is its channel, not its programme: the programme can end while the player is open.
- Only what is around the screen is drawn, plus one programme on each side: without it, a night-long block stopped the remote.
- When the guide moves on by half an hour, it scrolls back by as much, or the hours would slide under the viewer.

**Known limits**
- On a phone, a five-minute programme is 13 px wide: too narrow for a finger, as on any time grid.
- The interaction tests check the guide's focus, not its layout: `expectTidy` refuses blocks cut by the edge, which a time grid always has.
