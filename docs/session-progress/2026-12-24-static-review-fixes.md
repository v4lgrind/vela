# Fixes from the two static reviews of 0e1e25a

Branch `v4lgrind/review`.

**Changed**
- Saved Plex Home profiles ask for their PIN on phone and desktop too (`LoginPage.vue`). Profiles saved before `needsPin` existed are checked with Plex once (`session.needsPin`), on television as well.
- Access tokens are masked in the debug logs (`utils/debugLog.ts`), whatever the server or the source.
- Offline database version 2 (`services/offlineDatabase.ts`): downloads are keyed by server + item, watch progress by account + server + item. The first schema is migrated in one transaction.
- Item ids are resolved for the signed-in server (`offlineStore.reachableDownloads`). Another server's downloads stay listed and can be deleted; online, they have no page.
- A download keeps the server it was started on, retries included (`download-store.ts`). An item deleted in the same session can be downloaded again.
- Two films with the same title and year get two files.
- Forced offline mode is cut in one place (`domain/reachability.ts`), for both backends, image addresses and reconnection.
- Progress saved during a sync stays to be sent. Late answers (libraries, home) are filed under the account that asked, or dropped.
- `AGENTS.md` and `CLAUDE.md`: platforms, Plex, paths, and how to read the React-oriented Wednesday skills.

**Decisions**
- Old progress goes to the account in use at the first start after the update. When its server is unknown it is kept aside, never sent.
- Progress on another server's download goes to its only saved account; with several, it stays on the device.
- An older version of the app cannot open the version 2 database: after a downgrade, downloads are not listed.

**Checked**: type check, unit tests, interaction tests on phone, tablet and TV, migration of a version 1 database in Chromium.

**Not checked**: a real Plex Home, a real Android device, the Electron window, music already playing when offline mode is forced.

**Left**
- Cached artwork (`Vela/Images/<itemId>_…`) and `metadata-cache-store` are still keyed by item id alone: two Plex servers can show each other's posters.
- A file transfer already running goes on when offline mode is forced.
- Large files (`NativePlayerActivity.kt`, `ItemDetailsPage.vue`…): split when a change touches them.
