# Tests E2E Android (Maestro)

Les clics, la navigation et la mise en page (téléphone, tablette, télévision)
sont testés dans un navigateur, bien plus vite : `docs/testing-interactions.md`.
Ici, seulement ce qu'un navigateur ne voit pas : lecteurs natifs,
téléchargements, hors ligne.

Parcours réels sur un émulateur Android, avec l'APK de release, contre un
Jellyfin de test. En CI ils bloquent la publication : nightly
(`android-build.yml`) et release versionnée (`release.yml`).

- Scénarios : `.maestro/` (un fichier par scénario, sous-scénarios dans `_subflows/`)
- Scripts : `scripts/e2e/` (médias, Jellyfin, lanceur)
- CI : `.github/workflows/android-e2e.yml` (3 téléphones, une tablette et un téléviseur émulés en parallèle)
- Conception : `docs/superpowers/specs/2026-11-30-android-e2e-emulator-design.md`

## Lancer en local

Prérequis : Docker, ffmpeg, SDK Android avec un AVD (ex. `vela_phone`, API 36),
Maestro 2.13.0 dans `~/.maestro/bin`.

1. Démarrer l'émulateur :
   ```bash
   $ANDROID_HOME/emulator/emulator -avd vela_phone -no-window -no-audio -gpu swiftshader_indirect -no-snapshot-save &
   ```
2. Démarrer le Jellyfin de test (médias générés au premier lancement, ~30 s) :
   ```bash
   scripts/e2e/seed-jellyfin.sh            # écrit .e2e/env
   ```
   Si Docker répond « permission denied » : `sg docker -c "scripts/e2e/seed-jellyfin.sh"`.
3. Construire un APK avec un numéro de version élevé (sinon l'app propose la
   mise à jour GitHub par-dessus l'écran) :
   ```bash
   ANDROID_VERSION_CODE=2000000000 ANDROID_VERSION_NAME=99.0.0-e2e npm run android:build
   ```
4. Lancer un shard :
   ```bash
   npm run test:android -- 1 android/app/build/outputs/apk/debug/vela.apk
   ```

Sorties dans `.e2e/out/` : JUnit, captures et logs Maestro par scénario
(`shard-<n>-try-<k>/debug-<i>/`), `logcat-<n>.txt`.

## Shards et directives

`.maestro/shards/<n>.txt` liste les scénarios à jouer dans l'ordre. Directives :

| Directive | Effet |
|---|---|
| `!offline` | mode avion + accès au serveur coupé (`adb reverse --remove`) |
| `!online` | réseau et accès au serveur rétablis |
| `!server-down` | serveur injoignable, réseau de l'appareil actif |
| `!server-up` | accès au serveur rétabli |
| `!artwork-stall` | le serveur ne répond plus aux requêtes d'images, le reste passe (`scripts/e2e/stall-proxy.py`) |
| `!artwork-ok` | fin de `!artwork-stall` |
| `!locale <tag>` | langue de l'appareil (ex. `fr-FR`), à chaud, via l'app pilote de Maestro |
| `!app-locale <tag>` | langue de Vela seule (Android 13+), `none` pour revenir à celle de l'appareil |

Un shard en échec est rejoué une fois depuis le début, après remise de
l'appareil en ligne, en en-US (langue de l'app comprise) et avec l'accès au serveur.

| Shard | Contenu | Durée locale |
|---|---|---|
| 1 | connexion, navigation, réglages, paroles | ~18 min |
| 2 | lecteur vidéo natif (pause gardée comprise), langue de l'app | ~19 min |
| 3 | musique, téléchargement, hors ligne, serveur injoignable, pochettes sans réponse | ~20 min |
| tv | interface Android TV à la télécommande, sur un émulateur TV (image `android-tv`, API 36) | ~2 min |
| tablet | lecteur vidéo natif sur une tablette (`pixel_tablet`) : lecture, reprise | |

En CI, les shards 1, 2, 3 et tablet passent chacun sous Android 16 (API 36) et Android 17 (API 37.0) ; tv sous Android 16
seulement (pas d'image `android-tv` en API 37).
Ne pas passer à l'image API 37.2 : elle n'a aucun décodeur vidéo matériel, Vela y demande toujours une conversion au
serveur et la lecture directe n'est plus testée.

## Tests des scripts

`node --test scripts/e2e/test/waitPlaying.test.mjs` : logique de
`waitPlaying.js` (preuve de lecture côté Jellyfin) hors émulateur.

## Lire un échec en CI

Le job `e2e (shard N, API X)` envoie l'artefact `e2e-shard-N-apiX` : captures et log
Maestro de chaque étape, logcat de l'appareil, logs du conteneur Jellyfin.

## Ajouter un scénario

1. Créer `.maestro/<domaine>/<nom>.yaml` avec `appId: cloud.valgrind.vela`.
2. Commencer par `- runFlow: ../_subflows/login.yaml` (remet aussi à zéro les
   données vu / reprise côté serveur).
3. Cibler les éléments par texte visible ou libellé d'accessibilité
   (`src/locales/en.json`). Un bouton sans libellé : ajouter un `aria-label`
   (ou `contentDescription` côté Kotlin).
4. Pour prouver une lecture : `_subflows/assert-playing.yaml` avec
   `EXPECT_ITEM` (Jellyfin doit voir la position avancer).
5. Ajouter le fichier au shard le moins long.

## Pièges connus

- **Chaque tap coûte ~11 s** sur l'émulateur (attente de stabilité de Maestro).
  Préférer le clavier (`pressKey: Tab` / `Enter`) et des médias assez longs
  pour ne pas finir pendant les taps.
- **Maestro ignore la casse** : `"vela"` trouve aussi le titre `Vela`.
- **Bulle « Viewing full screen »** : Android l'affiche au premier plein écran
  d'un appareil neuf (donc à chaque CI) et elle capte le « back » ; le lanceur
  la marque comme vue (`immersive_mode_confirmations`). Un AVD local déjà
  utilisé ne la montre plus : un test peut passer en local et échouer en CI.
- **CI plus rapide que le local** : les taps y sont bien plus rapides, ce qui
  révèle des attentes manquantes masquées par la lenteur locale.
- **Barre d'état** : le lanceur masque ses icônes (`icon_blacklist`), sinon le
  signal mobile simulé change sans arrêt et chaque tap attend encore plus.
- **Contrôles du lecteur natif** : ils restent affichés grâce au réglage
  d'accessibilité « Délai pour réagir » (`accessibility_interactive_ui_timeout_ms`).
- **« Device server died »** en local après avoir tué Maestro : désinstaller
  `dev.mobile.maestro` et `dev.mobile.maestro.test` (`adb uninstall`).
- **Premier lancement après installation ou changement de langue** : la
  WebView n'est parfois pas encore exposée à l'accessibilité (l'écran affiche
  « Sign in », Maestro ne le voit pas). `_subflows/launch-clean.yaml` relance
  alors l'app une fois.
- **Réglages laissés sur l'AVD local** par le lanceur : délai d'accessibilité
  2 min, icônes de barre d'état masquées, animations à 0. Pour revenir à la
  normale : `adb shell settings delete secure accessibility_interactive_ui_timeout_ms`,
  `adb shell settings delete secure icon_blacklist`.
- **Hors ligne** : l'app passe hors ligne sans réseau, ou quand le serveur ne
  répond plus du tout (une requête sans réponse, puis une vérification sans
  réponse en 10 s). Un serveur lent qui répond reste en ligne.

## Ce que les scénarios vérifient côté accessibilité

- Pistes du lecteur natif : l'option choisie est « sélectionnée », et Jellyfin
  reçoit les index de flux (audio et sous-titres) de la session.
- Thème : les choix sont des boutons radio, celui actif est « coché » (test
  unitaire : sur API 36, uiautomator ne remonte pas l'état coché de la WebView).
- Lecteur musique plein écran : la page en dessous est inerte (plus atteignable).
