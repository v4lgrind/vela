# Tests E2E Android (Maestro)

Parcours réels sur un émulateur Android, avec l'APK de release, contre un
Jellyfin de test. En CI ils bloquent la publication : nightly
(`android-build.yml`) et release versionnée (`release.yml`).

- Scénarios : `.maestro/` (un fichier par scénario, sous-scénarios dans `_subflows/`)
- Scripts : `scripts/e2e/` (médias, Jellyfin, lanceur)
- CI : `.github/workflows/android-e2e.yml` (3 émulateurs en parallèle)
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
| `!locale <tag>` | langue de l'appareil (ex. `fr-FR`), redémarre l'interface Android |

Un shard en échec est rejoué une fois depuis le début.

| Shard | Contenu | Durée locale |
|---|---|---|
| 1 | connexion, navigation, réglages, paroles | ~18 min |
| 2 | lecteur vidéo natif | ~17 min |
| 3 | musique, téléchargement et hors ligne | ~18 min |

## Lire un échec en CI

Le job `e2e (shard N)` envoie l'artefact `e2e-shard-N` : captures et log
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
- **Barre d'état** : le lanceur masque ses icônes (`icon_blacklist`), sinon le
  signal mobile simulé change sans arrêt et chaque tap attend encore plus.
- **Contrôles du lecteur natif** : ils restent affichés grâce au réglage
  d'accessibilité « Délai pour réagir » (`accessibility_interactive_ui_timeout_ms`).
- **« Device server died »** en local après avoir tué Maestro : désinstaller
  `dev.mobile.maestro` et `dev.mobile.maestro.test` (`adb uninstall`).
- **Hors ligne** : l'app ne passe hors ligne que si l'appareil n'a plus de
  réseau ; un serveur injoignable avec le réseau actif affiche une erreur.

## Écarts connus de l'app (non couverts par une assertion)

- Le lecteur vidéo natif ne signale pas à Jellyfin le changement de piste audio
  ou de sous-titres (la session reste sur la piste par défaut). Le scénario
  `video/tracks.yaml` vérifie donc le choix dans l'interface du lecteur.
- Derrière le lecteur musique plein écran, la page de l'album reste lisible par
  l'accessibilité : le contenu de la file n'est pas compté.
- Le thème actif n'est pas exposé à l'accessibilité Android.
