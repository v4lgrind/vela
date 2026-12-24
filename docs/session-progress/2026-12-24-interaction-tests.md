# Interaction tests: phone, tablet, television

## Found
- Playwright and the 125 unit test files never ran in CI; nothing tested the tablet.
- Phones 360 px wide: the library toolbar overflowed and pushed the sort button, the A–Z index and the nav bar off the screen.
- Tablets: hover-only buttons (Play, Mark as watched) were invisible but reacted to a tap.
- French, 360 px: "Bibliothèque" was cut in the nav bar.
- Many buttons were smaller than the project's 44 px touch area.
- Jellyfin 12 crashes when a playback ends for a deleted user: the tests never delete theirs.

## Done
- `e2e/`: journeys for the three interfaces, layout rules, remote focus rules (`docs/testing-interactions.md`).
- `.github/workflows/tests.yml` (unit + interactions) blocks the Android nightly and the releases.
- Maestro shard `tablet`: native video player on an emulated tablet (played on the homelab emulator, 6 min).
- The defects above are fixed in `src/`.

## Left
- See the new CI jobs run once on a PR.
- To try on a real tablet: music queue, move a track, then tap another one within a second. In Chromium,
  tablet format only, that one tap is ignored. Cause unknown (row keys were tried and ruled out).
- Not covered: video in the browser (Chromium of Playwright has no H.264), Plex, desktop with a mouse.
- `ExpandedAudioPlayer.vue`: the title `Repeat: off` is not translated.

## After the first look at the before/after

- Library pages, phones and upright tablets: the view and sort buttons moved next to the title, so the
  quick filters are no longer cut; the five music tabs fit on a 360 px phone.
- New rule in `tidy.ts`: a button cut by the edge of its row (a row that runs to the edge of the screen,
  like the search filters, is allowed).
