# Mises à jour intégrées de l'app desktop

L'app desktop (Windows `.exe` NSIS, Linux `.AppImage`) se met à jour depuis
les releases GitHub, avec le même parcours qu'Android :

- au démarrage, une vérification au plus toutes les 6 h ;
- une fenêtre « Mise à jour disponible » avec les notes, et les boutons
  « Plus tard » / « Mettre à jour » ;
- dans Réglages > App, la version installée et un bouton « Vérifier ».

Conception : `docs/superpowers/specs/2026-12-12-desktop-auto-update-design.md`.

## Comment ça marche

| Pièce | Rôle |
|---|---|
| `electron/update.cjs` | Pilote `electron-updater`, qui ne fait rien seul : ni vérification, ni téléchargement, ni installation automatiques. |
| `electron/preload.cjs` | Expose `window.desktopRuntime.update` (IPC). |
| `src/services/updaters.ts` | Adaptateurs Android et desktop du store `app-update-store`. |
| `electron-builder.yml` (`publish`) | Embarque `app-update.yml` et génère `latest*.yml`. |
| `release.yml` (job `desktop`) | Publie `latest.yml`, `latest-linux.yml` et `*.exe.blockmap`. L'AppImage porte son blockmap en interne. |

Quand l'utilisateur clique « Mettre à jour » :

1. le téléchargement démarre, avec la barre de progression ;
2. l'app se ferme et installe en silence ;
3. elle se relance sur la nouvelle version.

Sur Linux, seule une AppImage lancée en tant que telle, dans un dossier
accessible en écriture, peut se remplacer (`APPIMAGE` défini, pas un `/opt`
appartenant à root). Sinon, la vérification passe par l'API GitHub et le
bouton « Télécharger » ouvre la page de la release.

Le processus principal est empaqueté avec esbuild
(`scripts/build-electron-main.mjs` → `dist-electron/`), pour embarquer
`electron-updater` sans livrer `node_modules`.

## À savoir

- **Première version** : celle qui contient ce système s'installe à la main,
  une fois. Les suivantes arrivent toutes seules.
- **Stables uniquement** : une release normale ne propose jamais de
  prerelease, ni de nightly. Un build fait avec la case `prerelease` de
  `release.yml` (`velaUpdateChannel=prerelease`) voit aussi les prereleases :
  c'est ce qui sert aux tests.
- **Pas de signature Windows** : SmartScreen avertit au premier
  téléchargement manuel. La mise à jour intégrée, elle, ne passe pas par le
  navigateur.
- **Installation « pour tous les utilisateurs »** (Program Files) : Windows
  demande une confirmation d'administrateur (UAC) pendant la mise à jour.
- **Échec d'installation** : l'app affiche l'erreur, et le bouton ouvre
  ensuite la page de la release au lieu de réessayer.
- **En développement** (`npm run desktop:dev`) : les mises à jour sont
  désactivées (`app.isPackaged` faux).

## Tester

### Linux, en local, sans GitHub

1. Copier `electron-builder.yml` dans un fichier de travail, en remplaçant
   `publish` par :
   ```yaml
   publish:
     provider: generic
     url: http://127.0.0.1:8765
   ```
2. Construire deux versions avec cette configuration. Pour chacune, lancer
   `npm version <v> --no-git-tag-version` puis
   `npm run desktop:dist -- --publish never --config <copie>`. Ensuite,
   `git checkout package.json package-lock.json`.
3. Servir la plus récente (AppImage + `latest-linux.yml`) :
   `python3 -m http.server 8765`.
4. Lancer l'ancienne AppImage. Sans `libfuse2`, ajouter
   `APPIMAGE_EXTRACT_AND_RUN=1`.
5. Vérifier :
   - la fenêtre s'affiche au démarrage ;
   - « Mettre à jour » remplace l'AppImage et relance l'app ;
   - au relancement, Réglages affiche la nouvelle version.

La vérification au démarrage est limitée à une fois toutes les 6 h et ce
délai est mémorisé. Pour recommencer, vider l'entrée `appUpdate` du
`localStorage`, ou cliquer « Vérifier » dans Réglages.

### Windows

1. Faire une release **prerelease** A avec `release.yml`, et l'installer à
   la main.
2. Faire une prerelease B, plus récente.
3. Lancer A. Attendu :
   - la fenêtre propose B ;
   - « Mettre à jour » télécharge, ferme l'app, installe et relance ;
   - Réglages affiche B.
4. Supprimer les deux prereleases et leurs tags (`gh release delete <tag> --cleanup-tag`).
