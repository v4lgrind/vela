# Vela for Android TV: decisions and lot 1 plan

> Status: scope approved by the user on 2026-12-22. Lots 1 (#71), 2 (#72) and 3 (#73) are merged. Lot 4 plan approved on 2026-12-23, `http://` servers allowed on phones and televisions.
> Mockup: `design-mockups/tv/1-screens.html` (arrow keys, Enter, Escape). Home **A** is the chosen one; B and C are kept for reference.
> Lot 4 mockup: `design-mockups/tv/2-signin.html`.

**Goal:** browse and play movies and series from the sofa, using only a remote.

## User decisions

| Topic | Decision |
|---|---|
| UI technology | Vue in the existing WebView, with screens made for TV. Same APK, TV interface picked on a television. |
| Target device | Chromecast with Google TV 4K (2 GB). The user owns no Android TV device: tests run on the homelab emulator. |
| V1 scope | Movies and series. Music comes later; no downloads or offline mode on TV. |
| Status | Official target, labelled **beta** until someone has tried it on a real box. |
| Menu | Left, icons only, opens with labels when focus enters it. The page follows the arrows after 300 ms, without OK; right enters it. One visit of the menu is one step for Back. |
| Home | A: the top shows the focused title (image, title, facts, summary) after a short pause; rows scroll below. |
| Filters | Search and log filters apply as soon as the arrows reach them; the grid or list switch after 300 ms, to go past it freely. |
| OK | Plays directly in Continue watching and Next up, on an episode of a series page and on an episode found by the search; opens the detail page elsewhere. |
| Long OK | Actions: details, play from start, mark watched, favorite. |
| Player | Same native player, separate TV controls. Hidden controls: left/right skips 10 s, held = fast scrub with preview, OK pauses, up/down shows the controls. Tracks open in a right-hand panel. |
| End of episode | Next episode after a 10 s countdown. OK starts it now, Back cancels. TV only, can be turned off. |
| Sign-in | Jellyfin servers found on the local network, typed address as fallback, then Quick Connect. Plex: existing link code. |
| Launch | "Who's watching?" only with two or more saved accounts. A lone account opens straight away even when it has a PIN: removing the others avoids that PIN, accepted on 2026-12-23. |
| Search | System keyboard. |
| Settings | Accounts, app language, audio and subtitle languages, subtitle size, max resolution, next episode, update, logs. Dark theme only. |
| Tests | Unit tests for focus moves, plus one short remote-only journey on a TV emulator in CI. |

**After V1:** music, Google TV home "Continue watching" row, setup from the phone.

## Lots (one PR each, tested by the user after each)

1. Focus, menu, home.
2. TV player.
3. Libraries, detail pages, search. Hide tracks in search: nothing on TV can stop them. Detail pages opened from a library need their menu entry marked as current.
4. Sign-in, accounts, settings, README / PRODUCT.md / DESIGN.md.

Until lot 4, screens not redesigned yet keep the tablet layout, with today's nearest-element focus.

## TV rules

- Size: 1280 x 720 CSS px on every TV (set by Vela since 2026-12-23; Android gives 960 x 540, too big). Keep content 48 px from the sides and 27 px from the top and bottom.
- Text: 14 px minimum. Focus: white ring and slight growth on cards, white fill on buttons (it was blue at first, not visible enough). The up-to-date rules are in DESIGN.md, "Television".
- Weight: no `backdrop-blur`, no blurred images, no shadows. Animate only transform and opacity. Request images at their displayed size.
- Remote: every action is reachable with arrows, OK and Back. Focus is never lost, and returns to the same card after Back.
- Copy in English and French through i18n.

# Lot 1 plan: focus, menu, home

Run with `plan-execution`: TDD and one commit per task. Phones, tablets and desktop must not change.

1. **Check the platform on the TV emulator. Done 2026-12-22** (API 36, 4 GB, Vela 1.8.5 and a small key-logging app).
   - WebView 143, 960 x 540 CSS px, density 2. Vela starts; the system keyboard opens with a microphone key.
   - OK arrives as `Enter`. While held, it sends more `keydown` events, **always with `repeat=false`**: a held key is a second `keydown` with no `keyup` in between.
   - A button is clicked on the first `keydown`: cards must cancel it and act on `keyup`.
   - Play/Pause arrives as `MediaPlayPause`. Back sends no key event to the page: keep using Capacitor's `backButton`.
2. **Detect a television and show up properly in its launcher.**
   - Small Capacitor plugin (`UiModeManager`), read in `main.ts` before mount; `usePlatform().isTv`; `?tv=1` in the dev browser only.
   - Manifest: `android:banner`, touchscreen not required.
   - Check: unit test for `isTv`; Vela and its banner in the emulator launcher.
3. **Move focus by rows.** Extend `useDpadNavigation.ts`; its current behaviour stays the fallback on pages without rows.
   - Rows remember their position; left from the first card opens the menu; an open dialog keeps the focus; focus is restored after Back.
   - Scroll jumps instead of animating while a key is held. Track held keys ourselves, `event.repeat` is unreliable (task 1).
   - Check: unit tests for each rule.
4. **Share the home data.** Move loading, cache and "mark watched" from `MediaList.vue` to `useHomeData.ts`, unchanged. Ask Jellyfin for `Overview` in `upNext`, missing today.
   - Check: existing tests, new composable tests, same home on a phone-sized browser.
5. **TV shell and menu.** `TvSidebar.vue`: Search, Home, one entry per video library, Settings. In `App.vue`: TV shell, dark theme forced, music players and music libraries hidden.
   - Back: closes the dialog, else goes to the previous page, else opens the menu, else quits.
   - Check: component tests; Back order on the emulator.
6. **TV home.** `TvHomePage.vue` on the existing route: preview, Continue watching, Next up, recently added per video library. The preview changes 220 ms after the last move.
   - Loading, empty and error states each keep something focusable.
   - Check: component tests; emulator captures in English and French compared with the mockup.
7. **Long-press actions.** Existing dialog component. The menu opens on the second `keydown`; the short press runs on `keyup`, never both.
   - Hide Favorite when the server has no favorites.
   - Check: unit test short vs held; each action on the emulator.
8. **Measure, then add the CI journey.**
   - Hold right, then down, on a full home with the CPU slowed 4x. Proposed stop rule: more than 5% of frames above 50 ms after fixes means we discuss native UI before lot 2.
   - **Measured 2026-12-22**, TV emulator, 21 cards, empty image cache, held right: 1.3 to 1.4% of frames above 50 ms with the CPU slowed 4x, 3.9 to 4.0% at full speed; held down: 0%. Within the rule. Other runs went from 0 to 7.7% at either speed, and blocking the images changes little: the peaks come mostly from the emulator. A real box remains to be tried.
   - Add a TV job to `android-e2e.yml`: open the app, move, open a title, Back, focus on the same card. Playback joins it in lot 2.

# Lot 2 plan: TV player

`NativePlayerActivity` stays the only player. On a television it loads its own layout and reads the remote; phones and tablets do not change.

1. **Logic, no Android view.** `TvPlayerLogic.kt`: step of a held arrow, next episode countdown. Check: JUnit.
2. **Remote and TV controls.**
   - Hidden controls: left/right skips 10 s at once; held, the target moves faster and faster with its thumbnail, and playback jumps on release. OK pauses. Up/down shows the controls. Back leaves.
   - Shown: focus starts on the seek bar, down reaches Pause, Audio, Subtitles, Quality, Stream info, Next episode. Back or up hides them; they leave alone after 5 s while playing.
   - Check: emulator captures, in English and French.
3. **Right-hand panels** for audio, subtitles (with their size), quality, stream info. Focus starts on the current choice; Back or left closes.
4. **Skip intro and next episode.** Each takes OK while the controls are hidden. Next episode counts down 10 s from the credits marker, else over the last 10 s; it waits during a pause or an open panel, Back cancels. "Play the next episode" setting, TV only, on by default.
   - Left aside: title and picture of the next episode on the card.
5. **CI journey.** `.maestro/tv/player.yaml`, remote only.

# Lot 3 plan: libraries, detail pages, search

Mockup: `design-mockups/tv/1-screens.html`, screens Bibliothèque, Fiche film, Fiche série, Recherche. Cards, rows, preview image and the long-OK menu come from lot 1. Phones, tablets and desktop must not change.

1. **Menu entry of a detail page.** Remember the library on the history entry, next to `navSection`: a page opened from Movies keeps Movies current, and the menu opens on it.
   - Check: unit test; Back and the menu from a movie, a season and a person.
2. **Library.** Same page and same loading code, TV layout only: seven posters per row whatever the window's size, title below, Sort, Genres, Unwatched, Favorites and the grid or list switch on one row above.
   - Sort and Genres open a centred list, like the long-OK menu, instead of the tablet drawer. The A-Z index stays when sorted by name.
   - Holding OK on a poster opens the actions. No more play and watched buttons over posters.
   - Check: component tests; focus on the same poster after Back, also past the first page of results.
3. **Movie and episode page.** New `TvDetailPage.vue` on the same route, chosen like the TV home. Focus arrives on Resume or Play.
   - Play from start, Favorite, Watched; one line for resolution, HDR, audio and subtitles. A cut summary opens in full with OK.
   - Rows: cast, similar titles. No cast-to-TV, download or media info button.
   - Loading, error and offline states each keep something focusable.
   - Check: component tests; emulator captures in English and French.
4. **Series page.** Three levels: actions, seasons, episodes. Opens on the season of the next episode. The season follows the arrows after 300 ms, without OK, like the other filters. The summary of the episode under the focus shows below the row, with "Hold OK for more options" (held OK leads to its page).
   - Season links (home, search, history) open the series page on that season.
   - Check: component tests; a season left while loading never shows its episodes under another one.
5. **Search and person page.** One row per type (movies, series, episodes), filters following the arrows. Music is neither shown nor requested. Person page: photo, biography, titles as posters.
   - Check: component tests; focus stays in the field while typing, returns to the same card after Back.
6. **CI journey.** `.maestro/tv/library.yaml`, remote only: library, sort, series, season, episode, Back to the same poster, search.

Left aside: trailers, collections as their own screen, voice search beyond the system keyboard's microphone.

# Lot 4 plan: sign-in, accounts, settings

Mockup: `design-mockups/tv/2-signin.html`. The session store, Quick Connect, the Plex link code and the choice list (`TvChoices.vue`) already exist and are reused.

1. **Reach a server in plain `http://`.** The page runs on `https://localhost`, so the WebView blocks `http://` servers, on phones too. Discovery mostly returns such addresses.
   - Set `android.allowMixedContent` in `capacitor.config.ts`. The sign-in calls give up after 15 s instead of waiting forever.
   - **Measured 2026-12-23**, WebView 143: with that setting, data goes through but images from an IP address stay blocked. They go through Capacitor's native relay (`httpImages.ts`).
   - Check: on the emulator, sign in to `http://10.0.2.2:8096` without `adb reverse`, then load images and play a title. Done first: if it fails, the plan changes.
2. **Find Jellyfin servers.** Small Capacitor plugin: ask on UDP port 7359, collect answers for 3 s, one entry per server id.
   - Check: JUnit against a local UDP socket (valid, duplicate and broken answers, nobody answers).
3. **Sign-in pages.** New `TvLoginPage.vue` on the login route, chosen like the other TV pages.
   - Servers found, typed address, Plex. A typed address without `http://` or port tries `https://`, then `http://` with port 8096.
   - Quick Connect code; password form as a way out, since a server can turn Quick Connect off. Plex: link code, then Home profile, PIN and server.
   - An expired code offers a new one. Back returns to the previous step, on the same element.
   - Check: component tests; whole journey on the emulator, in English and French.
4. **"Who's watching?"** At a cold start with two or more accounts, focus on the last one used. Also opened from Settings. Holding OK removes an account, after a confirmation.
   - A Plex profile protected by a PIN shows a lock and asks for it each time, checked by Plex (needs the internet).
   - An account whose access was revoked goes to the code page of its server.
   - Check: router and component tests; one account goes straight to the home page.
5. **App language.** "Same as TV", English or French, through Android's per-app language, so that the native player follows. TV only for now.
   - Check: page and player both change on the emulator, and stay changed after a restart. Done, on Android 16 only: before Android 13 another code path stores the choice.
6. **Settings page.** New `TvSettingsPage.vue`: one line per setting, OK opens the choices, help and subtitle preview on the right. The log page is made usable with the remote.
   - Check: component tests; each choice is kept after a restart.
7. **Clean up and document.** Remove the television branches from the phone sign-in and settings pages. "Beta" next to the version. README, PRODUCT.md and DESIGN.md.
8. **CI journey.** `.maestro/tv/signin.yaml`, remote only: typed address, Quick Connect approved through the server's API, settings, second account, "Who's watching?".

Left aside: finding Plex servers on the network (the Plex account already lists them), QR code, avatars of Jellyfin accounts.

## Risks

- **Speed is not proven.** The emulator, even slowed down, does not reproduce a Chromecast. HDR, 4K and surround cannot be checked either.
- **Main ships nightly builds.** Between lots, TVs get the new home with tablet-style inner pages.
- **Discovery is only partly testable.** The emulator is isolated from the network's broadcasts. A Jellyfin server in a Docker bridge network does not answer them either: the typed address covers it.
- **`http://` sends the sign-in and video in clear** on the network, like a browser does.
