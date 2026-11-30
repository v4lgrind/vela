# Tests E2E Android (Maestro) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire tourner des parcours Maestro réels (connexion, vidéo, musique, hors ligne, navigation) sur l'APK de release dans un émulateur Android en CI, contre un Jellyfin de test, et bloquer la publication nightly et la release si un parcours échoue.

**Architecture:** Des scripts shell (`scripts/e2e/`) génèrent les médias, montent et configurent Jellyfin, puis pilotent un « shard » de scénarios Maestro (`.maestro/`) sur un émulateur déjà démarré. Les mêmes scripts servent en local (VM, AVD `vela_phone`) et en CI, où un workflow réutilisable `android-e2e.yml` lance 3 shards en parallèle ; `android-build.yml` et `release.yml` l'appellent avant de publier.

**Tech Stack:** Maestro CLI (version épinglée), scripts JS Maestro (`runScript`, module `http`), Bash, ffmpeg, Docker `jellyfin/jellyfin:12`, `reactivecircus/android-emulator-runner@v2`, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-30-android-e2e-emulator-design.md`

## Global Constraints

- Branche : `ci/android-e2e-maestro`. Ne pas pousser sur `main`. Demander à l'utilisateur avant tout `git push` / ouverture de PR.
- App id : `cloud.valgrind.vela` (debug et release ont le même id).
- Jellyfin : image `jellyfin/jellyfin:12`, port `8096`, utilisateur `vela` / `vela`.
- L'app se connecte à `http://localhost:8096` via `adb reverse tcp:8096 tcp:8096` (jamais `10.0.2.2` : bloqué en contenu mixte).
- Langue de l'émulateur : en-US → l'app est en anglais ; les sélecteurs utilisent les chaînes de `src/locales/en.json` et `android/app/src/main/res/values/strings.xml`.
- Le lecteur natif envoie sa progression toutes les ~5 s : toute attente sur `/Sessions` doit tolérer au moins 10 s.
- Durée cible : ~15 min de bout en bout en CI, 3 shards parallèles, une seule relance par shard.
- Pas de nouvelle dépendance npm. Maestro s'installe via son script officiel avec `MAESTRO_VERSION` épinglée.
- Docker en local : si `permission denied`, préfixer par `sg docker -c "…"`.
- Disque de la VM serré : `docker builder prune -f` si Jellyfin refuse de démarrer (< 2 Gio libres).

## Review Focus

- **Jellyfin pas encore indexé quand Maestro démarre** → le seed doit attendre que *tous* les éléments attendus soient présents (pas seulement « scan terminé »). Test : `seed-jellyfin.sh` échoue explicitement si le décompte n'est pas atteint en 120 s (Task 1).
- **Session Jellyfin d'un scénario précédent** (même appareil, même utilisateur) qui fait passer une assertion `/Sessions` à tort → filtrer la session par `Client`/`DeviceId` de l'app *et* par `NowPlayingItem.Name` attendu, et exiger une progression mesurée dans ce scénario. Test : `assertPlaying.js` compare deux mesures (Task 3).
- **Reverse adb perdu** (redémarrage d'adb, shard rejoué) → le runner refait `adb reverse` au début de chaque shard et après chaque `!reverse-on`. Test : le shard hors ligne finit par un scénario en ligne (Task 6).
- **APK de PR de fork non signé avec la clé release** → l'e2e doit tourner quand même (pas de secret requis). Test : le workflow réutilisable ne lit aucun secret (Task 8, vérifié par relecture + actionlint).
- **Échec sans diagnostic** → captures, JUnit, logcat et logs Jellyfin uploadés même si le shard échoue au setup. Test : `if: failure()` sur l'upload et logcat démarré avant Maestro (Task 8).

---

### Task 1: Médias de test et Jellyfin configuré

**Files:**
- Create: `scripts/e2e/make-media.sh`
- Create: `scripts/e2e/seed-jellyfin.sh`
- Create: `scripts/e2e/lib.sh` (fonctions partagées : `jf_api`, `wait_for`)
- Modify: `.gitignore` (ajouter `.e2e/`)

**Interfaces:**
- Produces:
  - `scripts/e2e/make-media.sh <out_dir>` → crée `<out_dir>/movies`, `<out_dir>/shows`, `<out_dir>/music`.
  - `scripts/e2e/seed-jellyfin.sh` (env : `E2E_DIR` défaut `.e2e`, `JF_CONTAINER` défaut `vela-e2e-jf`, `JF_PORT` défaut `8096`) → conteneur prêt, écrit `$E2E_DIR/env` contenant `JF_URL=http://localhost:8096`, `JF_TOKEN=<token admin vela>`, `JF_USER_ID=<id>`. Code de sortie ≠ 0 si un élément manque.
  - `lib.sh` : `jf_api <METHOD> <path> [json_body]` (utilise `JF_URL`/`JF_TOKEN`, en-tête `Authorization: MediaBrowser Client="vela-e2e", Device="ci", DeviceId="vela-e2e-seed", Version="1", Token="…"`), `wait_for <timeout_s> <cmd…>`.

Contenu exact des médias (ffmpeg `testsrc2` + `sine`, 640×360 H.264 / AAC, MP3 pour la musique, total < 5 Mo) :

| Chemin | Détail |
|---|---|
| `movies/E2E Movie (2024)/E2E Movie (2024).mkv` | 30 s, 2 pistes audio taguées `language=fre` (titre « Français ») et `language=eng` (« English ») |
| `movies/E2E Movie (2024)/E2E Movie (2024).fr.srt` | 3 répliques |
| `movies/E2E Movie (2024)/movie.nfo` | `<actor><name>Ada Example</name><role>Lead</role></actor>` |
| `movies/Alpha Test (2020)/…mp4`, `movies/Zulu Test (2021)/…mp4` | 5 s chacun (index alphabétique) |
| `shows/E2E Show/Season 01/E2E Show S01E01.mp4`, `…S01E02.mp4` | 8 s chacun |
| `music/E2E Artist/E2E Album/01 - First Track.mp3` … `03 - Third Track.mp3` | 10 s, tags ID3 artist/album/title/track |
| `music/E2E Artist/E2E Album/01 - First Track.lrc` | 3 lignes horodatées, 1re ligne `[00:01.00]E2E lyric line one` |

Bibliothèques : « Movies » (`movies`), « Shows » (`tvshows`), « Music » (`music`). Décompte attendu après scan : 3 films, 1 série / 2 épisodes, 1 album / 3 pistes.

- [ ] **Step 1: Écrire `make-media.sh` et vérifier le résultat**

Run: `scripts/e2e/make-media.sh .e2e/media && find .e2e/media -type f | sort && du -sh .e2e/media && ffprobe -v error -show_entries stream=codec_type:stream_tags=language -of csv .e2e/media/movies/E2E\ Movie\ \(2024\)/*.mkv`
Expected: les 11 fichiers du tableau, < 5M, deux lignes `audio,fre` / `audio,eng`.

- [ ] **Step 2: Écrire `seed-jellyfin.sh`**

Étapes : `docker rm -f` du conteneur existant, `docker run -d` (`-p $JF_PORT:8096`, volumes `config`/`cache` sous `$E2E_DIR`, médias en lecture seule sur `/media`), `wait_for 120` sur `GET /System/Info/Public`, assistant `/Startup/Configuration` (`UICulture=en-US`), `/Startup/User` (`vela`/`vela`), `/Startup/Complete`, `POST /Users/AuthenticateByName` → token, `POST /Library/VirtualFolders` ×3 (`refreshLibrary=true`), puis `wait_for 120` jusqu'à ce que `GET /Items?Recursive=true&IncludeItemTypes=Movie,Episode,Audio` renvoie `TotalRecordCount=8`. Vérifier `GET /QuickConnect/Enabled` = `true` sinon l'activer via `/System/Configuration`.

- [ ] **Step 3: Vérifier sur la VM**

Run: `sg docker -c "scripts/e2e/seed-jellyfin.sh" && . .e2e/env && curl -s "$JF_URL/Items?Recursive=true&IncludeItemTypes=Movie,Episode,Audio" -H "Authorization: MediaBrowser Token=\"$JF_TOKEN\"" | python3 -c "import sys,json;print(json.load(sys.stdin)['TotalRecordCount'])"`
Expected: `8`. Relancer le script une 2e fois : même résultat (idempotent).

- [ ] **Step 4: Commit**

```bash
git add scripts/e2e .gitignore
git commit -m "test(e2e): generate test media and seed a Jellyfin for Android E2E"
```

---

### Task 2: Runner de shard + premier scénario (connexion par mot de passe)

**Files:**
- Create: `scripts/e2e/run-android-e2e.sh`
- Create: `.maestro/config.yaml`
- Create: `.maestro/_subflows/login.yaml`
- Create: `.maestro/auth/password-login.yaml`
- Create: `.maestro/shards/1.txt`, `2.txt`, `3.txt`
- Modify: `package.json` (script `"test:android": "scripts/e2e/run-android-e2e.sh"`)

**Interfaces:**
- Consumes: `.e2e/env` (Task 1).
- Produces:
  - `scripts/e2e/run-android-e2e.sh <shard> [apk_path]` (apk défaut `android/app/build/outputs/apk/release/vela.apk`, sinon `$APK`). Prérequis : un appareil `adb` connecté, Jellyfin seedé. Fait : `adb reverse tcp:8096 tcp:8096`, désactive les 3 échelles d'animation, `adb install -r`, démarre `adb logcat` vers `$E2E_DIR/out/logcat-<shard>.txt`, puis lit `.maestro/shards/<shard>.txt` ligne par ligne.
  - Format d'un fichier de shard : une ligne = un fichier de flow relatif à `.maestro/`, ou une directive `!reverse-off` (`adb reverse --remove tcp:8096`) / `!reverse-on` (`adb reverse tcp:8096 tcp:8096`). Lignes vides et `#` ignorées. Ordre respecté.
  - Chaque flow est lancé par `maestro test <flow> -e JF_URL=… -e JF_TOKEN=… -e JF_USER_ID=… --format junit --output $E2E_DIR/out/junit-<shard>-<n>.xml --debug-output $E2E_DIR/out/debug-<shard>`.
  - Si un flow échoue, le shard entier est rejoué **une fois** depuis le début (après `adb reverse` refait) ; s'il échoue encore, code de sortie 1.
  - Sous-flow `_subflows/login.yaml` : `launchApp` avec `clearState: true`, saisit `${JF_URL}`, `vela`, `vela`, appuie « Sign in », attend l'onglet « Home ». Tous les flows qui ont besoin d'être connectés commencent par `runFlow: ../_subflows/login.yaml`.

- [ ] **Step 1: Installer Maestro en local**

Run: `export MAESTRO_VERSION=<dernière stable> && curl -fsSL "https://get.maestro.mobile.dev" | bash && ~/.maestro/bin/maestro --version`
Expected: la version épinglée. Noter cette version : elle est reprise dans Task 8.

- [ ] **Step 2: Écrire `auth/password-login.yaml` (doit échouer sans runner)**

Assertions : écran « Vela » + bouton « Sign in » visibles au lancement, puis après le sous-flow login : « Home » et « Continue watching » ou « Recently added · Movies » visibles. `.maestro/shards/1.txt` contient `auth/password-login.yaml`.

- [ ] **Step 3: Écrire `run-android-e2e.sh` et le lancer**

Run (VM) : `$ANDROID_HOME/emulator/emulator -avd vela_phone -no-window -no-audio -gpu swiftshader_indirect &` puis `adb wait-for-device` puis `npm run android:build && npm run test:android -- 1 android/app/build/outputs/apk/debug/vela.apk`
Expected: `1/1 Flow Passed`, fichier `junit-1-1.xml` présent, code de sortie 0.

- [ ] **Step 4: Vérifier le chemin d'échec et la relance**

Run: modifier temporairement l'assertion pour un texte absent, relancer.
Expected: le shard est rejoué une fois (log « retrying shard 1 »), code de sortie 1, captures dans `$E2E_DIR/out/debug-1`. Annuler la modification.

- [ ] **Step 5: Commit**

```bash
git add scripts/e2e/run-android-e2e.sh .maestro package.json
git commit -m "test(e2e): Maestro shard runner and password login flow"
```

---

### Task 3: Scripts d'assertion Jellyfin + scénarios vidéo

**Files:**
- Create: `.maestro/scripts/jf.js` (aide : `jf(path)` → JSON, avec `JF_URL`/`JF_TOKEN`)
- Create: `.maestro/scripts/sessionState.js`
- Create: `.maestro/_subflows/assert-playing.yaml`
- Create: `.maestro/_subflows/open-item.yaml` (paramètre `ITEM` : recherche puis tap sur le résultat)
- Create: `.maestro/video/play-movie.yaml`, `resume.yaml`, `tracks.yaml`, `series-next.yaml`, `watched.yaml`
- Modify: `.maestro/shards/2.txt`
- Modify (si nécessaire) : `android/app/src/main/res/layout/activity_native_player.xml`, composants Vue — uniquement pour ajouter un libellé d'accessibilité manquant.

**Interfaces:**
- Produces:
  - `sessionState.js` (env `EXPECT_ITEM`) : lit `GET /Sessions?ActiveWithinSeconds=60`, garde la session dont `NowPlayingItem.Name == EXPECT_ITEM` et `Client` différent de `vela-e2e`, écrit `output.session = { found, positionTicks, isPaused, audioIndex, subtitleIndex }`.
  - `_subflows/assert-playing.yaml` (env `EXPECT_ITEM`) : mesure une première fois, puis `repeat` (max 20 tours) jusqu'à `found && !isPaused && positionTicks >= premier + 20_000_000` (2 s) ; échoue via `assertTrue` sinon. Réutilisé par les Tasks 4 et 5.

Scénarios et assertions :

| Flow | Assertions |
|---|---|
| `play-movie.yaml` | ouvrir « E2E Movie », « Play » ; contrôle « Play/Pause » visible (lecteur natif) ; `assert-playing` |
| `resume.yaml` | lire ~8 s, « Back » ; « Continue watching » contient « E2E Movie » ; relancer, `sessionState` → `positionTicks ≥ 50_000_000` dès la 1re mesure fiable |
| `tracks.yaml` | « Audio track » → « Français » ; « Subtitles » → piste fr ; `sessionState` → `audioIndex` et `subtitleIndex` = index des flux fre/srt (lus via `GET /Items/{id}`) |
| `series-next.yaml` | ouvrir « E2E Show », lire S01E01, laisser finir (8 s) ; `assert-playing` avec `EXPECT_ITEM` = nom de S01E02 |
| `watched.yaml` | « Mark as watched » sur « Alpha Test » ; `GET /Users/{JF_USER_ID}/Items/{id}` → `UserData.Played == true` ; « Mark as unwatched » → `false` |

- [ ] **Step 1: Écrire `sessionState.js` + `assert-playing.yaml` + `play-movie.yaml`, lancer le shard 2 → doit passer**

Run: `npm run test:android -- 2 android/app/build/outputs/apk/debug/vela.apk`
Expected: `play-movie` passe. Contre-test : `EXPECT_ITEM` volontairement faux → échec de `assert-playing`.

- [ ] **Step 2: Ajouter `resume`, `tracks`, `series-next`, `watched` un par un, shard 2 relancé après chacun**

Expected final: `5/5 Flows Passed`. Toute modification d'accessibilité dans l'app est commitée avec ce task.

- [ ] **Step 3: Commit**

```bash
git add .maestro android/app/src/main/res src
git commit -m "test(e2e): native video player flows checked against Jellyfin sessions"
```

---

### Task 4: Scénarios musique

**Files:**
- Create: `.maestro/music/album-player.yaml`, `queue.yaml`, `lyrics.yaml`, `background.yaml`
- Modify: `.maestro/shards/3.txt`

**Interfaces:**
- Consumes: `_subflows/login.yaml`, `_subflows/open-item.yaml`, `_subflows/assert-playing.yaml` (Task 3).

| Flow | Assertions |
|---|---|
| `album-player.yaml` | ouvrir « E2E Album », lire ; mini-lecteur affiche « First Track » ; tap → lecteur plein écran (« Now playing ») ; `assert-playing` `EXPECT_ITEM=First Track` |
| `queue.yaml` | pendant « First Track » : « More » sur « Third Track » → « Play next » ; « Queue » liste « Third Track » juste après la piste en cours ; « Add to queue » sur « Second Track » → en fin de file |
| `lyrics.yaml` | « Lyrics » → « E2E lyric line one » visible |
| `background.yaml` | lecture lancée, `pressKey: Home` ; `assert-playing` toujours vrai ; retour dans l'app, mini-lecteur présent |

- [ ] **Step 1: Écrire les 4 flows et lancer le shard 3**

Run: `npm run test:android -- 3 android/app/build/outputs/apk/debug/vela.apk`
Expected: `4/4 Flows Passed`.

- [ ] **Step 2: Commit**

```bash
git add .maestro src
git commit -m "test(e2e): music player, queue, lyrics and background playback flows"
```

---

### Task 5: Scénarios connexion et compte (Quick Connect, déconnexion, changement de serveur)

**Files:**
- Create: `.maestro/scripts/approveQuickConnect.js` (env `QC_CODE` : `POST /QuickConnect/Authorize?code=…&userId=JF_USER_ID`, vérifie HTTP 200/204)
- Create: `.maestro/auth/quick-connect.yaml`, `sign-out.yaml`, `switch-server.yaml`
- Modify: `.maestro/shards/1.txt`

| Flow | Assertions |
|---|---|
| `quick-connect.yaml` | `clearState`, URL saisie, « Use Quick Connect » ; « Enter this code in your Jellyfin web client » visible ; `copyTextFrom` le code → `approveQuickConnect.js` ; « Home » visible sous 30 s |
| `sign-out.yaml` | login ; « Settings » → « Sign out » ; écran de connexion ; re-login → « Home » |
| `switch-server.yaml` | login ; « Settings » → « Switch server » ; écran de sélection (« Add new server » visible) ; choisir le serveur existant → « Home » |

- [ ] **Step 1: Écrire les flows, lancer le shard 1**

Run: `npm run test:android -- 1 android/app/build/outputs/apk/debug/vela.apk`
Expected: `4/4 Flows Passed`.

- [ ] **Step 2: Commit**

```bash
git add .maestro
git commit -m "test(e2e): Quick Connect, sign-out and server switch flows"
```

---

### Task 6: Scénarios téléchargement et hors ligne

**Files:**
- Create: `.maestro/offline/01-download.yaml`, `02-offline-playback.yaml`, `03-force-offline.yaml`, `04-delete.yaml`
- Modify: `.maestro/shards/3.txt` (après la musique) :

```
offline/01-download.yaml
!reverse-off
offline/02-offline-playback.yaml
!reverse-on
offline/03-force-offline.yaml
offline/04-delete.yaml
```

Seul `01-download.yaml` fait `clearState` ; les suivants font `launchApp` **sans** `clearState` (les téléchargements doivent survivre).

| Flow | Assertions |
|---|---|
| `01-download.yaml` | « E2E Movie » → « Download » → dialogue « Download options » validé → « Downloaded » sous 120 s ; idem « E2E Album » ; « Downloads » liste les deux |
| `02-offline-playback.yaml` | relance de l'app : « Offline · only your downloads are shown » visible ; « E2E Movie » → lecture ; contrôle « Play/Pause » visible et la position affichée change (pas d'API : serveur coupé) |
| `03-force-offline.yaml` | serveur joignable ; « Settings » → « Force offline mode » activé → bannière hors ligne ; désactivé → « Home » en ligne revient |
| `04-delete.yaml` | « E2E Movie » → « Downloaded — tap to delete » → confirmer ; « Downloads » n'affiche plus le film |

- [ ] **Step 1: Écrire les flows, lancer le shard 3 complet**

Run: `npm run test:android -- 3 android/app/build/outputs/apk/debug/vela.apk`
Expected: `8/8 Flows Passed` ; à la fin `adb reverse --list` montre `tcp:8096`.

- [ ] **Step 2: Commit**

```bash
git add .maestro
git commit -m "test(e2e): download, offline playback, force-offline and delete flows"
```

---

### Task 7: Scénarios navigation et réglages

**Files:**
- Create: `.maestro/nav/search.yaml`, `libraries-alpha.yaml`, `person.yaml`, `theme.yaml`, `language-fr.yaml`, `logs.yaml`
- Modify: `.maestro/shards/1.txt`, `scripts/e2e/run-android-e2e.sh` (directive `!locale`)

| Flow | Assertions |
|---|---|
| `search.yaml` | « Search » → saisir `E2E` ; résultats « E2E Movie », « E2E Show », « E2E Album » |
| `libraries-alpha.yaml` | onglet « Library » → « Movies » ; « Alpha Test », « Zulu Test » ; tap sur « Z » de l'index → « Zulu Test » visible |
| `person.yaml` | « E2E Movie » → « Ada Example » → page personne avec « E2E Movie » |
| `theme.yaml` | « Settings » → « Theme » → « Dark » puis « Light » ; l'option choisie est marquée active, pas de plantage |
| `language-fr.yaml` | lancé après la directive `!locale fr-FR` : « Réglages » visible dans la barre de navigation au lieu de « Settings » |
| `logs.yaml` | « Settings » → « Debug logs » → page des logs (« Copy all » visible) |

Langue : l'app suit `navigator.language` de la WebView (`src/i18n/index.ts`). Ajouter au runner la directive `!locale <tag>` : `adb root`, `adb shell setprop persist.sys.locale <tag>`, `adb shell am force-stop cloud.valgrind.vela` (image `google_apis` = rootable). Dans `shards/1.txt` : `!locale fr-FR`, `nav/language-fr.yaml`, `!locale en-US`. Le flow `theme-language.yaml` du tableau ci-dessus est remplacé par `theme.yaml` + `language-fr.yaml` (shard 1 = 10 flows).

- [ ] **Step 1: Écrire les flows, lancer le shard 1 complet**

Run: `npm run test:android -- 1 android/app/build/outputs/apk/debug/vela.apk`
Expected: `10/10 Flows Passed`. Contre-test : `language-fr.yaml` sans la directive `!locale` → échec. Noter la durée de chaque shard (sortie du runner) pour équilibrer à la Task 8.

- [ ] **Step 2: Commit**

```bash
git add .maestro scripts/e2e
git commit -m "test(e2e): search, library index, person, settings and logs flows"
```

---

### Task 8: Workflow CI réutilisable + blocage de la publication

**Files:**
- Create: `.github/workflows/android-e2e.yml`
- Modify: `.github/workflows/android-build.yml`
- Modify: `.github/workflows/release.yml`

**Interfaces:**
- `android-e2e.yml` : `on: workflow_call`, inputs `apk-artifact` (string, requis) et `apk-file` (string, nom du fichier dans l'artefact). Aucun secret.
- Job `e2e`, `runs-on: ubuntu-latest`, `strategy: { fail-fast: false, matrix: { shard: [1, 2, 3] } }`, `timeout-minutes: 30`. Étapes :
  1. checkout ; règle udev KVM (`/etc/udev/rules.d/99-kvm4all.rules`, `KERNEL=="kvm", GROUP="kvm", MODE="0666"`) ;
  2. `actions/download-artifact@v4` de `apk-artifact` ;
  3. install ffmpeg (`apt-get`) + Maestro (`MAESTRO_VERSION` épinglée = celle de Task 2) ;
  4. `scripts/e2e/seed-jellyfin.sh` ;
  5. cache AVD (`actions/cache@v4`, clé `avd-36-google_apis-x86_64`) + étape de création du snapshot si cache manquant (pattern documenté par android-emulator-runner) ;
  6. `reactivecircus/android-emulator-runner@v2` : `api-level: 36`, `target: google_apis`, `arch: x86_64`, `profile: pixel_6`, `emulator-options: -no-snapshot-save -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim`, `disable-animations: true`, `script: scripts/e2e/run-android-e2e.sh ${{ matrix.shard }} "$APK"` ;
  7. `if: failure()` → `actions/upload-artifact@v4` `e2e-shard-${{ matrix.shard }}` : `.e2e/out/**` + `docker logs vela-e2e-jf` écrit avant l'upload.
- `android-build.yml` :
  - job `build` : garde tout jusqu'à « Sign APK » ; ajoute `actions/upload-artifact@v4` nom `vela-apk`, chemin `android/app/build/outputs/apk/release/vela.apk`, `retention-days: 3` ; retire « Publish nightly release » et « Prune old nightly releases ».
  - job `e2e` : `needs: build`, `uses: ./.github/workflows/android-e2e.yml`, `with: { apk-artifact: vela-apk, apk-file: vela.apk }`.
  - job `publish` : `needs: [build, e2e]`, `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`, `permissions: contents: write`, checkout `fetch-depth: 0`, télécharge `vela-apk` vers `android/app/build/outputs/apk/release/`, puis les deux étapes retirées, inchangées.
- `release.yml` : nouveau job `android-e2e` (`needs: [prepare, android]`, `uses: ./.github/workflows/android-e2e.yml`, `with: { apk-artifact: release-android, apk-file: Vela-${{ needs.prepare.outputs.version }}-android.apk }`) ; ajouter `android-e2e` aux `needs` du job de publication.
- Si l'API 36 ne démarre pas de façon fiable sur le runner (2 échecs de boot sur 3 essais), passer à `api-level: 35` et le noter dans le workflow.

- [ ] **Step 1: Écrire les trois fichiers, valider la syntaxe**

Run: `sg docker -c "docker run --rm -v $PWD:/repo -w /repo rhysd/actionlint:latest -color"`
Expected: aucune erreur.

- [ ] **Step 2: Équilibrer les shards**

Avec les durées notées aux Tasks 3, 6, 7 : déplacer des flows entre `shards/*.txt` pour qu'aucun shard ne dépasse ~10 min de Maestro. Les flows `offline/*` restent ensemble dans le même shard, dans l'ordre.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows .maestro/shards
git commit -m "ci: run Maestro E2E on the emulator and gate nightly/release publishing on it"
```

- [ ] **Step 4: Demander à l'utilisateur l'autorisation de pousser la branche et d'ouvrir la PR**

Après accord : `git push -u origin ci/android-e2e-maestro && gh pr create --fill`.
Expected: sur la PR, les jobs `build`, `e2e (1)`, `e2e (2)`, `e2e (3)` passent ; `publish` est ignoré (PR). Durée totale relevée. En cas d'échec : télécharger l'artefact `e2e-shard-N`, corriger, re-pousser.

---

### Task 9: Documentation

**Files:**
- Create: `docs/testing-android-e2e.md` (lancer en local : émulateur, `seed-jellyfin.sh`, `npm run test:android -- <shard> [apk]` ; format des shards ; lire les artefacts d'échec ; ajouter un scénario)
- Create: `docs/session-progress/2026-11-30-android-e2e-maestro.md`

- [ ] **Step 1: Écrire les deux documents** (le doc de test liste les commandes exactes utilisées aux Tasks 1–7).

- [ ] **Step 2: Commit**

```bash
git add docs
git commit -m "docs: how to run and extend the Android E2E suite"
```
