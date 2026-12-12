# Mise à jour intégrée de l'app desktop — conception

Date : 2026-12-12

## Intention

Sur Android, Vela se met à jour toute seule depuis les releases GitHub :
au démarrage, une fenêtre « Mise à jour disponible » montre les nouveautés.
« Installer » télécharge l'APK et lance l'installation, et Réglages > App
permet de vérifier à la main. L'app desktop (Windows `.exe` NSIS, Linux
`.AppImage`) n'a rien de tel : il faut retourner sur GitHub, télécharger,
réinstaller. Le propriétaire utilise les deux systèmes, et veut la même
expérience que sur Android.

## Objectifs

- Même parcours que sur Android, avec les mêmes écrans et les mêmes textes :
  - vérification au démarrage, limitée à une fois toutes les 6 h ;
  - fenêtre avec les notes, « Plus tard » / « Installer » ;
  - section Réglages > App avec la version installée et « Vérifier ».
- « Installer » télécharge avec une barre de progression (et « Annuler »).
  À la fin, l'app se ferme, installe en silence et se relance, sans autre clic.
- Windows et Linux AppImage.
- Releases stables uniquement : jamais les nightlies, jamais les
  prereleases (exception pour les builds de test, voir plus bas).

## Hors périmètre

- Signature Windows (Authenticode). L'installeur n'est pas signé, et
  l'avertissement SmartScreen au premier téléchargement manuel est accepté.
- macOS, `.deb`, `.rpm`, Flatpak, Snap.
- Mise à jour forcée ou bloquante, canaux multiples visibles dans l'interface.
- Changement de la mise à jour Android.

## Anti-objectifs (échec même si « ça marche »)

- L'app se ferme ou redémarre sans que l'utilisateur ait cliqué « Installer ».
- Une nightly ou une prerelease est proposée à une installation stable.
- La vérification GitHub ralentit le démarrage ou affiche une erreur quand
  elle échoue toute seule en arrière-plan (comme sur Android : échec
  silencieux, erreur seulement si l'utilisateur a cliqué « Vérifier »).
- Un utilisateur Linux hors AppImage reçoit un bouton « Installer » qui ne
  peut pas marcher.

## Contraintes (constatées dans le code)

- `electron-builder.yml` exclut `node_modules/**/*` du paquet. Or
  `electron-updater` est une dépendance d'exécution du processus principal.
  Il faut l'inclure (ou empaqueter `electron/*.cjs` avec ses dépendances),
  sinon l'app plante au démarrage.
- `electron-updater` a besoin de :
  - `publish: { provider: github, owner: v4lgrind, repo: vela }` dans
    `electron-builder.yml`, pour générer `app-update.yml` dans le paquet et
    `latest.yml` / `latest-linux.yml` à côté des binaires ;
  - ces fichiers `latest*.yml` et les `*.blockmap` (téléchargement
    différentiel) publiés dans la release GitHub.

  Aujourd'hui `release.yml` ne remonte que `release/*.exe` et
  `release/*.AppImage`. Le job `publish` fusionne les artefacts
  (`merge-multiple`) : `latest.yml` (Windows) et `latest-linux.yml` ont des
  noms distincts, donc pas de collision.
- Le build garde `--publish never` : c'est le job `publish` qui crée la
  release (`gh release create`). On ne laisse pas electron-builder publier.
- La version de l'app vient de `npm version` dans le job desktop
  (`package.json` reste à `0.1.0` dans le dépôt).
  - Un build local ou nightly porte donc `0.1.0`.
  - Le système de mise à jour est désactivé quand `app.isPackaged` est faux.
    Une nightly empaquetée peut se voir proposer la dernière stable, ce qui
    est acceptable.
- La fenêtre est en `contextIsolation` + `sandbox`. Le moteur de rendu ne
  parle au processus principal que via `window.desktopRuntime` (preload).
  Les nouvelles fonctions passent par là, en IPC.
- `usePlatform().isNative` vaut `isAndroid` aujourd'hui, et `App.vue` ne
  monte `AppUpdatePrompt` et n'appelle `init()` que si `isNative`. Le store
  dit `supported = isAndroid`. Les trois sont à étendre au desktop, sans
  changer le sens de `isNative` ailleurs (il conditionne d'autres
  comportements Android).
- La première version qui contient le système de mise à jour s'installe à
  la main, une fois. Les suivantes arrivent toutes seules.
- Linux : `electron-updater` ne sait mettre à jour qu'une AppImage lancée en
  tant qu'AppImage (`process.env.APPIMAGE` défini).

## Approches considérées

1. **`electron-updater` piloté par notre interface (choisie).**
   - Le processus principal garde `autoDownload = false` et
     `autoInstallOnAppQuit = false`.
   - Le moteur de rendu demande la vérification et le téléchargement, et
     reçoit la progression par IPC.
   - Il appelle `quitAndInstall(isSilent = true, isForceRunAfter = true)`.

   Le téléchargement différentiel (blockmaps), le remplacement de l'AppImage,
   l'installeur NSIS silencieux et la relance sont déjà gérés.
2. **Fait maison, comme Android** : télécharger l'asset, puis lancer
   l'installeur NSIS (`/S`) ou remplacer l'AppImage soi-même. Plus de code à
   maintenir, des cas limites Windows (fichier verrouillé, droits) déjà
   résolus par `electron-updater` : écarté.
3. **Ouvrir la page de la release** dans le navigateur. Trivial, mais ce n'est
   pas la même expérience qu'Android : gardé seulement en repli.

Choix du propriétaire : 1, avec 3 en repli quand la mise à jour automatique
est impossible.

## Décisions du propriétaire

| Sujet | Décision |
|---|---|
| Comportement | Comme Android : fenêtre au démarrage + Réglages |
| Outil | `electron-updater`, sans téléchargement automatique, piloté par l'UI |
| Plateformes | Windows + Linux ; repli « ouvrir la page de la release » si l'auto-update est impossible |
| Versions proposées | Stables uniquement |
| Signature Windows | Aucune pour l'instant, SmartScreen accepté |
| Installation | Téléchargement avec progression, puis redémarrage immédiat, installation silencieuse, relance |
| Test Windows | Sur le PC du propriétaire, avec une release de test puis une version plus récente |

## Conception

### Processus principal (`electron/update.cjs`, nouveau)

- Crée l'`autoUpdater` avec :
  - `autoDownload = false` ;
  - `autoInstallOnAppQuit = false` ;
  - `allowPrerelease` selon le canal du build (voir « Builds de test ») ;
  - un logger qui écrit dans la console du processus principal.
- Ne fait rien si `!app.isPackaged`.
- `canAutoUpdate` : vrai sur Windows. Sur Linux, vrai seulement si
  `process.env.APPIMAGE` est défini. Faux partout ailleurs.
- Gestionnaires IPC (`ipcMain.handle`) :
  - `update:info` →
  `{ enabled: app.isPackaged, version: app.getVersion(), canAutoUpdate, platform }` ;
  - `update:check` → `autoUpdater.checkForUpdates()`, renvoie
    `{ version, releaseDate, releaseNotes, size }` ou `null` si à jour.
    `size` est la taille du fichier de `updateInfo.files` pour cette
    plateforme ;
  - `update:download` → `autoUpdater.downloadUpdate(cancellationToken)`.
    La progression part sur le canal `update:progress`
    (`{ transferred, total }`). Une annulation renvoie une erreur de code
    `cancelled` ;
  - `update:cancel` → annule le jeton ;
  - `update:install` → `autoUpdater.quitAndInstall(true, true)` ;
  - `update:open-release` → `shell.openExternal` de
    `https://github.com/v4lgrind/vela/releases/latest` (URL fixe, aucune URL
    reçue du moteur de rendu).
- Erreurs renvoyées au moteur de rendu sous forme de code stable :
  - `check_failed` ;
  - `download_failed` ;
  - `cancelled` ;
  - `unsupported` (appel d'une action impossible sur ce build).

### Preload

`window.desktopRuntime.update` expose :

- `info()`, `check()`, `download()`, `cancel()`, `install()`,
  `openRelease()` ;
- `onProgress(cb)`, qui renvoie une fonction de désabonnement (même modèle
  que `subscribeMediaDownloadProgress`).

Le type `Window['desktopRuntime']` est mis à jour en conséquence.

### Moteur de rendu

- Le store `app-update-store.ts` est réutilisé, en séparant la partie
  propre à chaque plateforme derrière un petit adaptateur :
  - **`androidUpdater`** : le code actuel (`findUpdate` + `AppUpdatePlugin`),
    inchangé ;
  - **`desktopUpdater`** : appelle `desktopRuntime.update`. `installedCode`
    est calculé avec `versionCodeOf(app.getVersion())`, ce qui garde une
    seule logique de comparaison et de « Plus tard ».
- **Qui décide qu'une mise à jour existe** : `update:check`
  (`electron-updater`), car c'est lui qui installera. La version, la taille
  et `versionCode = versionCodeOf(version)` en viennent.
- **Notes** : pour afficher les mêmes lignes qu'Android, le desktop appelle
  aussi `findUpdate` (API GitHub, `/releases/latest`) et garde ses `notes`
  seulement si la version est la même. Sinon (prerelease de test,
  désaccord), la fenêtre s'affiche sans notes. Un échec de cet appel ne
  bloque rien.
  - *Choix du concepteur, modifiable* : le constructeur peut, s'il le
    préfère, convertir le HTML de `releaseNotes` d'`electron-updater` en
    lignes. Il faut alors obtenir le même résultat que `summarizeNotes`.
- `supported` devient `isAndroid || (isDesktop && enabled)`, où `enabled`
  vient de `update:info` (faux hors build empaqueté). `App.vue` monte
  `AppUpdatePrompt` et appelle `init()` sur Android **et** desktop.
  `SettingsPage` n'a rien à changer : elle s'appuie déjà sur `supported`.
- Statuts : pas de `needsPermission` sur desktop. Le reste est identique
  (`checking`, `available`, `downloading`, `installing`, `error`).
- Bouton quand `canAutoUpdate` est faux : le libellé devient « Télécharger »
  (nouvelle clé i18n, `en` + `fr`) et ouvre la page de la release. Aucune
  barre de progression.
- Erreurs desktop : `check_failed` et `download_failed` (clés existantes).
  Les clés propres à l'APK ne servent pas.
- `installing` : « Redémarrage… ». Le texte Android « Opening the
  installer… » ne convient pas, d'où une nouvelle clé `update.restarting`.

### Build et release

- `electron-builder.yml` :
  - bloc `publish` GitHub ;
  - inclure `electron-updater` et ses dépendances dans le paquet.
- `package.json` : `electron-updater` dans `dependencies`.
- `release.yml`, job `desktop` :
  - `artifact-path` couvre aussi `release/latest*.yml` et `release/*.blockmap`
    (sur Windows `latest.yml` + `*.exe.blockmap`, sur Linux
    `latest-linux.yml`) ;
  - le job `publish` reste inchangé, il envoie déjà tout ce qu'il reçoit.
- `desktop-build.yml` (nightlies) : ne pas publier les `latest*.yml` dans les
  prereleases nightly. Ce n'est pas nécessaire, et cela évite toute
  confusion.

### Builds de test (prereleases)

La release de test sur le PC Windows doit pouvoir proposer une autre
prerelease. Règle : un build produit par `release.yml` avec la case
`prerelease` cochée a `allowPrerelease = true`. Un build stable a
`allowPrerelease = false`, et ne voit donc jamais les prereleases ni les
nightlies.

- Le canal est inscrit au build, par exemple un champ `velaUpdateChannel`
  dans `package.json`, posé par le job desktop comme la version.
- Côté rendu, rien ne change : `update:check` voit la prerelease, et
  `findUpdate` (stables seulement) ne fournit simplement pas les notes.

Les tags nightly (`nightly-YYYYMMDD-sha`) ne sont jamais des versions semver
valides, et `versionCodeOf` les rejette déjà.

## Tests

- **Unitaires (vitest)** :
  - store avec l'adaptateur desktop simulé : vérification limitée à une fois
    toutes les 6 h, « Plus tard », échec silencieux en arrière-plan et erreur
    si forcé, progression, annulation, repli quand `canAutoUpdate` est faux ;
  - garde-fou d'architecture : `electron-builder.yml` contient un bloc
    `publish`, et `release.yml` remonte les `latest*.yml`.
- **Linux (VM)** :
  - construire une AppImage `X.Y.Z` et une `X.Y.Z+1` ;
  - servir la seconde avec ses `latest-linux.yml` / blockmap ;
  - vérifier tout le parcours avec la première, jusqu'à la relance sur la
    nouvelle version ;
  - vérifier le repli en lançant l'app décompressée (sans `APPIMAGE`).

  *Choix du concepteur* : la source locale passe par un fichier
  `dev-app-update.yml` ou `setFeedURL` réservé aux tests, jamais actif dans
  un build de release.
- **Windows (PC du propriétaire)** :
  1. publier une prerelease de test `A` et l'installer à la main ;
  2. publier une prerelease `B` plus récente ;
  3. dans `A` : fenêtre au démarrage → Installer → progression → fermeture
     → installation silencieuse → relance en `B` ;
  4. vérifier dans Réglages que la version est `B`.

  Supprimer ensuite les deux prereleases et leurs tags.

## Laissé au constructeur

- Comment inclure `electron-updater` dans le paquet : liste `files` ciblée
  ou empaquetage du processus principal.
- Forme exacte de l'adaptateur Android / desktop dans le store.
- Format exact du canal inscrit au build.
- Faut-il garder `autoInstallOnAppQuit = false` si un téléchargement fini n'a
  pas été installé (proposition : oui, l'installation ne part que sur clic).

## Point à surveiller

- NSIS `oneClick: false` : si l'utilisateur a choisi une installation
  « pour tous les utilisateurs » (dossier `Program Files`), la mise à jour
  silencieuse demandera l'élévation (UAC). C'est acceptable. À vérifier
  pendant le test Windows.
