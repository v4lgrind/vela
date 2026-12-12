# Mise à jour intégrée desktop — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** l'app desktop (Windows NSIS, Linux AppImage) propose et installe elle-même les nouvelles releases stables. Le parcours est celui d'Android : fenêtre au démarrage, bouton dans Réglages, téléchargement avec progression, redémarrage silencieux.

**Architecture:**
- Un contrôleur `electron/update.cjs` dans le processus principal pilote `electron-updater` (rien d'automatique). Il est exposé en IPC par le preload sous `window.desktopRuntime.update`.
- Côté Vue, le store `app-update-store` passe par un adaptateur `Updater` : une implémentation Android (le code actuel) et une implémentation desktop. Les composants `update/*` restent ceux d'Android.
- Le processus principal est empaqueté avec esbuild, pour embarquer `electron-updater` sans livrer `node_modules`.

**Tech Stack:**
- Electron 43, electron-builder 26, `electron-updater` 6.x, esbuild ;
- Vue 3 + Pinia ;
- vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-desktop-auto-update-design.md`

## Global Constraints

- Vérification au démarrage limitée à une fois toutes les 6 h (`CHECK_INTERVAL_MS` existant). Réglages > « Vérifier » force la vérification.
- Échec en arrière-plan silencieux. Erreur `check_failed` affichée seulement pour une vérification forcée.
- `autoDownload = false`, `autoInstallOnAppQuit = false`. L'installation ne part que sur un clic « Installer », via `quitAndInstall(true, true)`.
- Releases stables uniquement. Un build fait avec la case `prerelease` de `release.yml` a `allowPrerelease = true`.
- Repli quand la mise à jour automatique est impossible (Linux sans `process.env.APPIMAGE`) :
  - le bouton devient « Télécharger » ;
  - il ouvre `https://github.com/v4lgrind/vela/releases/latest`, URL fixe côté processus principal.
- Mise à jour désactivée si `!app.isPackaged`.
- Codes d'erreur IPC : `check_failed`, `download_failed`, `cancelled`, `unsupported`.
- Aucune signature Windows. Aucune modification du comportement Android.
- Textes : `en` + `fr`. Nouvelles clés `update.download` et `update.restarting`.
- Commentaires de code en anglais, scripts et docs CI en français (usage du dépôt). Complexité max 8 par fonction (wednesday-dev).
- Commits terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **App empaquetée qui ne démarre pas** parce qu'un module manque dans l'asar : `electron-updater`, ou `media.cjs` mal résolu après empaquetage. Il faut un `desktop:package` qui démarre (Task 2, étape de vérification).
2. **« Installer » cliqué deux fois, ou « Vérifier » pendant un téléchargement.** Un seul téléchargement doit tourner (Task 1 : `download` déjà en cours → même promesse ; le store ignore déjà `checkForUpdate` pendant `downloading`).
3. **Téléchargement annulé puis relancé.** Il repart proprement, avec un nouveau jeton (Task 1).
4. **Pas de réseau au démarrage.** Pas de fenêtre, pas d'erreur visible. Et sur Linux hors AppImage, aucune barre de progression (Task 3).
5. **Release dont il manque `latest.yml`.** Le téléchargement échoue avec `download_failed`, sans plantage, et le bouton « Réessayer » est proposé (Task 1, test `check` rejeté).

---

### Task 1 : contrôleur de mise à jour du processus principal

**Files:**
- Create: `electron/update.cjs`
- Create: `electron/update.test.ts`
- Modify: `vite.config.ts` (`test.include` : ajouter `"electron/**/*.test.ts"`)
- Modify: `package.json` (`dependencies` : `electron-updater` ^6, installé par `npm install electron-updater`)

**Interfaces:**
- Produces (CommonJS) :
  ```js
  // deps: { autoUpdater, app, shell, env, platform, channel, createCancellationToken }
  createUpdateController(deps) → {
    info(): { enabled: boolean, version: string, canAutoUpdate: boolean },
    check(): Promise<Result<{ version: string, size: number } | null>>,
    download(onProgress: (p: { transferred: number, total: number }) => void): Promise<Result<null>>,
    cancel(): void,
    install(): void,
    openRelease(): Promise<void>,
  }
  // Result<T> = { ok: true, value: T } | { ok: false, code: 'check_failed'|'download_failed'|'cancelled'|'unsupported' }
  RELEASES_URL = 'https://github.com/v4lgrind/vela/releases/latest'
  ```
  Les méthodes ne lèvent jamais d'exception : les erreurs perdent leurs propriétés en traversant l'IPC, d'où le `Result`.

- [ ] **Step 1 : écrire les tests qui échouent** (`electron/update.test.ts`, faux `autoUpdater` = `EventEmitter` avec `checkForUpdates` / `downloadUpdate` / `quitAndInstall` en `vi.fn`)
  - `configures electron-updater to do nothing on its own` → après création : `autoDownload === false`, `autoInstallOnAppQuit === false`, `allowPrerelease === false` (channel `undefined`) et `true` avec `channel: 'prerelease'`.
  - `is off outside a packaged build` → `app.isPackaged = false` : `info().enabled === false`, `check()` → `{ ok: false, code: 'unsupported' }`, `checkForUpdates` jamais appelé.
  - `auto-updates on Windows, and on Linux only from an AppImage` → `canAutoUpdate` :
    - `win32` → `true` ;
    - `linux` + `env.APPIMAGE` → `true` ;
    - `linux` sans `APPIMAGE` → `false`.
  - `reports the newer version and the size of this platform's file` → `checkForUpdates` résout `{ isUpdateAvailable: true, updateInfo: { version: '1.7.0', files: [{ url: 'Vela-1.7.0-linux-x86_64.AppImage', size: 120 }, …] } }` → `{ ok: true, value: { version: '1.7.0', size: 120 } }`. Sous `win32`, c'est le fichier `.exe` qui est pris.
  - `reports no update when up to date` → `isUpdateAvailable: false` → `{ ok: true, value: null }`.
  - `turns a failed check into check_failed` → `checkForUpdates` rejette → `{ ok: false, code: 'check_failed' }`.
  - `downloads with progress` →
    - `download(cb)` appelle `downloadUpdate(token)` ;
    - un `download-progress` `{ transferred: 5, total: 10 }` émis pendant le téléchargement arrive à `cb` ;
    - le résultat est `{ ok: true, value: null }`.
  - `checks first when download is called without a check` → `checkForUpdates` est appelé avant `downloadUpdate`.
  - `shares one download between two clicks` → deux `download()` sans attendre → `downloadUpdate` appelé une fois.
  - `reports a cancelled download as cancelled, and can start again` →
    - `cancel()` pendant le téléchargement, `downloadUpdate` rejette → `code: 'cancelled'` ;
    - un nouveau `download()` utilise un nouveau jeton.
  - `turns other download failures into download_failed`.
  - `installs silently and relaunches` → `install()` appelle `quitAndInstall(true, true)`, et ne fait rien si aucun téléchargement n'a abouti.
  - `opens only the fixed releases page` → `openRelease()` appelle `shell.openExternal(RELEASES_URL)`.

- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent**
  - Run: `npx vitest run electron/update.test.ts`
  - Expected: FAIL (`Cannot find module './update.cjs'`)

- [ ] **Step 3 : implémenter `createUpdateController` dans `electron/update.cjs`**
  - `createCancellationToken` vaut par défaut `() => new CancellationToken()` (de `electron-updater`).
  - Annulation : c'est l'erreur de `downloadUpdate` après `cancel()` qui donne `cancelled`.
  - L'écoute de `download-progress` est posée une fois, et transmise au `onProgress` du téléchargement en cours.
  - `autoUpdater.logger` : console.
  - Exporter aussi `registerUpdateIpc(ipcMain, controller, getWebContents)`. Ce n'est que de la plomberie, sans test : les canaux `update:info|check|download|cancel|install|open-release` passent par `ipcMain.handle`, et la progression part par `getWebContents()?.send('update:progress', p)`.

- [ ] **Step 4 : lancer les tests pour vérifier qu'ils passent**
  - Run: `npx vitest run electron/update.test.ts`
  - Expected: PASS

- [ ] **Step 5 : commit**
  - `git add electron/update.cjs electron/update.test.ts vite.config.ts package.json package-lock.json`
  - `git commit -m "feat(desktop): main-process update controller around electron-updater"`

### Task 2 : branchement Electron, empaquetage et release

**Files:**
- Modify: `electron/main.cjs` : crée le contrôleur avec `autoUpdater` de `electron-updater`, `channel = require('../package.json').velaUpdateChannel`, `env = process.env`. Il appelle `registerUpdateIpc(ipcMain, controller, () => mainWindow?.webContents)` dans `whenReady`.
- Modify: `electron/preload.cjs` : ajouter `update` à `desktopRuntime`.
- Modify: `src/types/desktop.d.ts` : types ci-dessous.
- Create: `scripts/build-electron-main.mjs` : esbuild avec les options suivantes.
  - Entrée `electron/main.cjs` → `dist-electron/main.cjs` ; `bundle`, `platform: 'node'`, `format: 'cjs'`, `external: ['electron']`, cible `node22`.
  - Copie `electron/preload.cjs` → `dist-electron/preload.cjs`.
  - `main.cjs` résout `dist/index.html` par `path.join(__dirname, '..', 'dist', 'index.html')` : même profondeur, rien à changer.
  - `require('../package.json')` est résolu à la compilation (même profondeur).
- Modify: `package.json` :
  - `"main": "dist-electron/main.cjs"` ;
  - script `desktop:main` = `node scripts/build-electron-main.mjs`, appelé en tête de `desktop:dev`, `desktop:package` et `desktop:dist` ;
  - `esbuild` en `devDependencies`, à la version déjà installée (`0.25.x`).
- Modify: `electron-builder.yml` :
  - `files` : remplacer `electron/*.cjs` par `dist-electron/*.cjs`, en gardant `!node_modules/**/*` ;
  - ajouter `publish: { provider: github, owner: v4lgrind, repo: vela }`.
- Modify: `.gitignore` : `dist-electron/`.
- Modify: `.github/workflows/release.yml`, job `desktop` :
  - `artifact-path` multi-lignes :
    - Windows : `release/*.exe`, `release/*.exe.blockmap`, `release/latest.yml` ;
    - Linux : `release/*.AppImage`, `release/latest-linux.yml`, plus `release/*.AppImage.blockmap` s'il est généré.
  - Nouvelle étape avant le build : `if: inputs.prerelease` → `npm pkg set velaUpdateChannel=prerelease`.
- Modify: `.github/workflows/desktop-build.yml` : le tableau `files=(…)` ne prend toujours que `*.exe` et `*.AppImage` (aucun `latest*.yml` dans les nightlies). À vérifier, et à changer seulement si ce n'est pas le cas.
- Test: `src/architecture.test.ts`

**Interfaces:**
- Consumes: `createUpdateController`, `registerUpdateIpc` (Task 1).
- Produces (dans `desktop.d.ts`) :
  ```ts
  type DesktopUpdateErrorCode = 'check_failed' | 'download_failed' | 'cancelled' | 'unsupported';
  type DesktopUpdateResult<T> = { ok: true; value: T } | { ok: false; code: DesktopUpdateErrorCode };
  interface DesktopUpdateRuntime {
    info(): Promise<{ enabled: boolean; version: string; canAutoUpdate: boolean }>;
    check(): Promise<DesktopUpdateResult<{ version: string; size: number } | null>>;
    download(): Promise<DesktopUpdateResult<null>>;
    cancel(): Promise<void>;
    install(): Promise<void>;
    openRelease(): Promise<void>;
    onProgress(callback: (p: { transferred: number; total: number }) => void): () => void;
  }
  // DesktopRuntime gains: readonly update: DesktopUpdateRuntime;
  ```

- [ ] **Step 1 : tests de garde qui échouent** dans `src/architecture.test.ts`, `describe('desktop release')`
  - `publishes what electron-updater needs` → `electron-builder.yml` contient `provider: github`, `owner: v4lgrind` et `repo: vela`. Le job `desktop` de `release.yml` mentionne `latest.yml`, `latest-linux.yml` et `.blockmap`.
  - `keeps the update channel of the repo stable` → `package.json` n'a pas de `velaUpdateChannel`, et `desktop-build.yml` ne mentionne pas `latest`.
  - `does not ship node_modules` → `electron-builder.yml` contient `"!node_modules/**/*"` et `dist-electron/*.cjs`.

- [ ] **Step 2 : lancer le test pour vérifier qu'il échoue**
  - Run: `npx vitest run src/architecture.test.ts`
  - Expected: FAIL sur `desktop release`

- [ ] **Step 3 : faire les modifications listées dans « Files »**

- [ ] **Step 4 : lancer les tests unitaires**
  - Run: `npx vitest run src/architecture.test.ts electron/update.test.ts`
  - Expected: PASS

- [ ] **Step 5 : vérifier que l'app empaquetée démarre**
  1. Lancer `npm run desktop:package`, puis `npx asar list release/linux-unpacked/resources/app.asar | grep -E "dist-electron|node_modules"`.
     - Attendu : `dist-electron/main.cjs` et `preload.cjs` présents, aucun `node_modules`.
  2. Lancer `xvfb-run -a release/linux-unpacked/vela --remote-debugging-port=9333`, puis évaluer par CDP `await window.desktopRuntime.update.info()`.
     - Attendu : `{ enabled: true, version: '0.1.0', canAutoUpdate: false }` (pas d'`APPIMAGE`).
  3. Lancer `npm run desktop:dev`.
     - Attendu : l'app s'ouvre, et `info().enabled === false`.

- [ ] **Step 6 : commit**
  - `git commit -m "build(desktop): bundle the main process, publish electron-updater metadata"`

### Task 3 : store, adaptateur desktop et notes

**Files:**
- Create: `src/services/updaters.ts`
- Modify: `src/services/appUpdate.ts`
  - Ajouter `latestReleaseNotes(version)`.
  - `AvailableUpdate.apkUrl` devient optionnel (`apkUrl?: string`), toujours rempli pour Android.
- Modify: `src/store/app-update-store.ts`
- Modify: `src/services/appUpdate.test.ts`, `src/store/app-update-store.test.ts` : mocks inchangés. L'adaptateur Android utilise toujours `AppUpdate` et `findUpdate`, donc les tests Android existants doivent passer sans retouche, à part les imports.
- Create: `src/store/app-update-store.desktop.test.ts`

**Interfaces:**
- Consumes: `window.desktopRuntime.update` (Task 2).
- Produces :
  ```ts
  // src/services/appUpdate.ts
  export async function latestReleaseNotes(version: string, fetchImpl?: typeof fetch): Promise<string[]>; // [] if tag ≠ v{version} or any failure
  // src/services/updaters.ts
  export interface Updater {
    /** null: updates are off for this build. */
    installed(): Promise<{ version: string; code: number } | null>;
    find(installedCode: number): Promise<AvailableUpdate | null>;
    readonly canAutoUpdate: boolean;
    /** 'needsPermission': the user was sent to a settings screen (Android). */
    prepare(): Promise<'ready' | 'needsPermission'>;
    download(update: AvailableUpdate, onProgress: (fraction: number) => void): Promise<void>; // rejects with { code }
    cancel(): Promise<void>;
    install(): Promise<void>;
    openRelease(): Promise<void>;
  }
  export function androidUpdater(): Updater;
  export function desktopUpdater(runtime: DesktopUpdateRuntime): Updater;
  export function platformUpdater(): Updater | null; // android | desktop | null (dev browser)
  ```
- Store :
  - nouvel état non persisté `enabled: boolean` (faux par défaut) et `canAutoUpdate: boolean` (vrai par défaut) ;
  - `supported` = `isAndroid || (isDesktop && enabled)` ;
  - `startUpdate()` appelle `openRelease()` quand `!canAutoUpdate`.

- [ ] **Step 1 : écrire les tests qui échouent**
  - `appUpdate.test.ts` :
    - `latestReleaseNotes returns the summarized notes of the matching tag` : release `tag_name: 'v1.7.0'`, body à 2 puces → 2 lignes ;
    - `latestReleaseNotes returns nothing for another tag or a failed request` : `v1.6.0` → `[]`, HTTP 500 → `[]`, aucune exception.
  - `app-update-store.desktop.test.ts` : `usePlatform` mocké `{ isAndroid: false, isDesktop: true }`, `window.desktopRuntime.update` factice, `findUpdate` jamais appelé.
    - `finds an update at startup with the notes of that release` → `info` `{ enabled: true, version: '1.6.1', canAutoUpdate: true }`, `check` → `1.7.0` / size 120, notes mockées → `status === 'available'`, `update.versionCode === 1_070_000`, `shouldPrompt === true`.
    - `prompts without notes when GitHub has none for that version` → `latestReleaseNotes` → `[]` → toujours `available`, `notes` vide.
    - `stays hidden and silent when updates are off` → `enabled: false` → `supported === false`, `check` jamais appelé.
    - `stays silent when the startup check fails` → `check` → `{ ok: false, code: 'check_failed' }` → `status === 'idle'`, `error === null`. Avec `force: true` → `status === 'error'`, `error === 'check_failed'`.
    - `downloads with progress, then restarts into the update` → un `onProgress({ transferred: 5, total: 10 })` donne `progress === 0.5`, `download` ok → `install` appelé, `status === 'installing'`.
    - `goes back to available after a cancel` → `download` → `cancelled` → `status === 'available'`, `error === null`.
    - `opens the releases page when it cannot update itself` → `canAutoUpdate: false` → `startUpdate()` appelle `openRelease()`, jamais `download()`.

- [ ] **Step 2 : lancer les tests pour vérifier qu'ils échouent**
  - Run: `npx vitest run src/services/appUpdate.test.ts src/store/`
  - Expected: FAIL sur les nouveaux tests uniquement

- [ ] **Step 3 : implémenter**
  - `androidUpdater` reprend tel quel le code Android du store : `App.getInfo` et `AppUpdate.*`. `prepare` contient `canInstall` et `openInstallSettings`.
  - `desktopUpdater.find` :
    - `check()` → si `ok`, `AvailableUpdate` `{ version, versionCode: versionCodeOf(version) ?? 0, size, notes: await latestReleaseNotes(version) }` ;
    - si `ok: false`, rejeter `{ code }`.
  - Le store garde son graphe d'états, avec un `updater` de module (non persisté) créé dans `init()`.
  - `onResume` / `listenForResume` restent Android uniquement (`prepare` y renvoie `needsPermission`).

- [ ] **Step 4 : lancer tous les tests**
  - Run: `npx vitest run`
  - Expected: PASS, tests Android existants compris

- [ ] **Step 5 : commit**
  - `git commit -m "feat(update): desktop updater behind the shared update store"`

### Task 4 : interface et démarrage

**Files:**
- Modify: `src/App.vue` :
  - `<AppUpdatePrompt v-if="isNative || isDesktop" />` ;
  - appeler `useAppUpdateStore().init()` (sans `await`, même `catch`) aussi quand `isDesktop`, hors du bloc `isNative` qui gère le bouton retour.
- Modify: `src/components/update/AppUpdateAction.vue` :
  - si `!store.canAutoUpdate` : libellé `t('update.download')`, icône `ExternalLink`, aucune barre de progression ;
  - en `installing` sur desktop : `t('update.restarting')`.
- Modify: `src/locales/en.json`, `src/locales/fr.json` :
  - `update.download` : `"Download"` / `"Télécharger"` ;
  - `update.restarting` : `"Restarting…"` / `"Redémarrage…"`.
- Modify: `src/pages/SettingsPage.vue:129` : commentaire « Android and desktop ». Le `v-if="updateStore.supported"` reste.
- Test: `src/components/update/AppUpdateAction.test.ts` (créer s'il n'existe pas, `@vue/test-utils` + i18n comme les autres tests de composants)

- [ ] **Step 1 : tests qui échouent**
  - `offers the releases page when the app cannot update itself` → store `canAutoUpdate = false`, `status = 'available'` → le bouton affiche « Download », et un clic appelle `startUpdate`.
  - `says it restarts while installing on desktop` → `isDesktop`, `status = 'installing'` → « Restarting… ».

- [ ] **Step 2 : lancer le test pour vérifier qu'il échoue**
  - Run: `npx vitest run src/components/update`
  - Expected: FAIL

- [ ] **Step 3 : faire les modifications listées dans « Files »**

- [ ] **Step 4 : lancer les tests, le type check et les tests d'i18n**
  - Run: `npx vitest run && npm run build`
  - Expected: PASS (`hardcodedText.test.ts` et les tests de parité de locales compris)

- [ ] **Step 5 : commit**
  - `git commit -m "feat(update): update prompt and settings on desktop"`

### Task 5 : vérification de bout en bout sous Linux, puis docs

**Files:**
- Create: `docs/desktop-updates.md` (court) :
  - comment ça marche ;
  - la première version s'installe à la main ;
  - canal prerelease ;
  - procédure de test Windows (prerelease A puis B, puis supprimer les deux) ;
  - UAC si installation « pour tous les utilisateurs ».
- Create: `docs/session-progress/2026-12-12-desktop-auto-update.md`

- [ ] **Step 1 : construire deux AppImages, A `9.0.0` et B `9.0.1`.** Pour chacune, lancer `npm version <v> --no-git-tag-version` puis `npm run desktop:dist -- --publish never` (en gardant `release/` de B à part). Ne rien commiter de ces versions : `git checkout package.json package-lock.json` après.
  - A est construite avec `publish` remplacé, uniquement en local, par `--config.publish.provider=generic --config.publish.url=http://127.0.0.1:8765`.
  - Ainsi l'`app-update.yml` embarqué dans A pointe vers le serveur local, et aucun code de test n'entre dans l'app.

- [ ] **Step 2 : servir B.** Lancer `python3 -m http.server 8765` dans un dossier qui contient l'AppImage B, `latest-linux.yml` et le blockmap.

- [ ] **Step 3 : parcours avec A, via CDP.** Lancer `xvfb-run -a ./Vela-9.0.0-linux-x86_64.AppImage --remote-debugging-port=9333` (si FUSE manque, ajouter `APPIMAGE_EXTRACT_AND_RUN=1`).
  1. Capture d'écran : la fenêtre « Update available », Vela 9.0.1.
  2. Cliquer « Update » (`Runtime.evaluate` sur le bouton) : la barre progresse, puis l'app se ferme.
  3. Attendu : le fichier AppImage est remplacé (`--appimage-version` ou taille / sha256 égaux à B). Le processus relancé répond `info().version === '9.0.1'`.

- [ ] **Step 4 : repli.** Lancer A décompressée (`--appimage-extract`, puis `squashfs-root/AppRun` sans `APPIMAGE`).
  - Attendu : le bouton affiche « Download ».
  - Le clic appelle `shell.openExternal`. Le vérifier dans les logs du processus principal ou par un `xdg-open` factice dans le `PATH`.

- [ ] **Step 5 : écrire les deux docs et commiter**
  - `git commit -m "docs: desktop in-app updates"`

## Après le plan (hors tâches, avec l'accord du propriétaire)

1. Ouvrir la PR, CI verte.
2. Merger quand il le demande.
3. Faire une release **prerelease** A et l'installer à la main sur Windows, puis une prerelease B : le propriétaire teste.
4. Supprimer A et B.
5. Faire une vraie release stable, installée à la main une dernière fois.
