# Tests E2E Android sur émulateur (Maestro) — conception

Date : 2026-11-30

## Intention

Attraper, **avant** qu'une release soit créée, les APK qui compilent mais
cassent sur un vrai Android : plantage au lancement, WebView blanche,
connexion impossible, lecteur natif qui ne s'ouvre pas ou ne lit pas.
Aujourd'hui la CI ne vérifie que la compilation, `vitest` et Playwright dans
un navigateur desktop (sans Android, sans WebView Capacitor, sans Kotlin).

Vela d'abord. homelab-client suivra, dans un worktree dédié, en
réutilisant le même modèle.

## Objectifs

- Tester **l'APK de release signé**, celui qui est publié et installé.
- Parcours réels contre un Jellyfin dans la CI, couvrant les fonctionnalités
  principales (liste complète dans « Scénarios » plus bas) : connexion,
  lecture vidéo native, musique, téléchargement et hors ligne, navigation et
  réglages.
- Le test **bloque** la publication nightly (`main`) et la release versionnée
  (`release.yml`). Il tourne aussi sur chaque PR.
- En cas d'échec : captures d'écran, vidéo Maestro et logcat en artefacts.

## Hors périmètre

- Qualité de lecture, matrice de codecs / transcodage (l'émulateur décode en logiciel).
- Disposition tablette.
- Plex (demande un compte réel), Cast / AirPlay (appareil réel).
- Mise à jour de l'app depuis GitHub, navigation D-pad / télécommande.
- homelab-client (étape suivante, séparée).

## Anti-objectifs

- Un test qui échoue au hasard et bloque les releases : il doit rester
  fiable (une relance automatique au maximum) et durer environ 15 min
  de bout en bout (grâce au découpage en jobs parallèles).
- Tester l'APK debug à la place de l'APK de release.

## Contraintes

- Runners GitHub `ubuntu-latest` (dépôt public → minutes gratuites, KVM
  disponible après la règle udev habituelle).
- Jellyfin : `jellyfin/jellyfin:12` (dernière stable sur Docker Hub au 2026-10-26).
  Jellyfin refuse de démarrer avec moins de 2 Gio libres sur `/config/data`.
- La WebView tourne sur `https://localhost` : `http://10.0.2.2:8096` est bloqué
  (contenu mixte). L'app se connecte à `http://localhost:8096` après
  `adb reverse tcp:8096 tcp:8096`.
- Rendu logiciel dans l'émulateur (`-gpu swiftshader_indirect`) : médias de
  test petits, H.264 / AAC / MP3.
- L'APK de release n'a pas le débogage WebView : le pilote doit passer par
  l'accessibilité Android.

## Approches envisagées

| Approche | Compromis | Décision |
|---|---|---|
| **Maestro** (YAML, accessibilité Android) | Teste l'APK de release, voit WebView et lecteur natif, captures/vidéo. Ciblage par texte/libellé, pas par CSS. | **Choisie** par l'utilisateur |
| Playwright `_android` sur la WebView | TS et sélecteurs connus, mais APK debug seulement, API expérimentale, aveugle au lecteur natif. | Écartée |
| Tests instrumentés Kotlin (Espresso) | Le plus robuste, mais long à écrire et lourd côté WebView. | Écartée |

## Conception

### Workflows

- **Nouveau workflow réutilisable** `.github/workflows/android-e2e.yml`
  (`on: workflow_call`, entrée : nom de l'artefact contenant l'APK). Une
  matrice de **3 jobs parallèles** (« shards »), chacun avec son propre
  Jellyfin et son émulateur (`reactivecircus/android-emulator-runner@v2`,
  x86_64, `google_apis`) : il installe l'APK et lance sa part des scénarios
  Maestro. Répartition indicative : shard 1 = connexion + navigation/réglages,
  shard 2 = vidéo, shard 3 = musique + hors ligne. Chaque scénario part d'une
  app réinstallée/vidée (`clearState`) pour rester indépendant.
- **`android-build.yml`** est découpé en trois jobs :
  - `build` : inchangé jusqu'à la signature, puis envoie `vela.apk` en artefact ;
  - `e2e` : appelle `android-e2e.yml` ;
  - `publish` (`needs: [build, e2e]`, seulement sur push `main`) : nightly + purge.
- **`release.yml`** : nouveau job `android-e2e` sur l'artefact `release-android`
  déjà produit ; le job de publication l'ajoute à ses `needs`.

### Jellyfin de test

Script `scripts/e2e/seed-jellyfin.sh`, utilisable en CI et sur la VM :

1. génère les médias avec ffmpeg (total < 5 Mo, 640×360 H.264, AAC/MP3) :
   - un film d'environ 30 s avec deux pistes audio (fr, en) et un `.srt` fr
     (assez long pour tester la reprise) ;
   - une série « E2E Show », saison 1, deux épisodes courts ;
   - un album « E2E Album » de trois pistes MP3 taguées (ID3), avec un `.lrc`
     pour la première ;
   - plusieurs titres de films factices (lettres différentes) pour l'index
     alphabétique, et un acteur (NFO) pour la fiche personne ;
2. lance le conteneur Jellyfin avec ces dossiers montés ;
3. attend `/System/Info/Public`, termine l'assistant par l'API `/Startup/*`
   (utilisateur `vela` / `vela`), vérifie que Quick Connect est activé ;
4. crée les bibliothèques Films, Séries et Musique (`/Library/VirtualFolders`),
   lance le scan et attend que tous les éléments soient indexés.

### Scénarios

Dossier `.maestro/`, un fichier par scénario, sous-scénarios partagés
(connexion, ouverture d'un élément). Les éléments sont ciblés par leur texte
visible ou leur libellé d'accessibilité ; s'il manque un libellé sur un
contrôle, on ajoute un `aria-label` dans l'app (petite modification acceptée).

**Connexion et compte**
- connexion identifiant / mot de passe ;
- connexion par Quick Connect : le job lit le code affiché et l'approuve par
  l'API Jellyfin (`/QuickConnect/Authorize`) ;
- déconnexion puis reconnexion ;
- changement de serveur.

**Vidéo (lecteur natif)**
- lecture d'un film : `NativePlayerActivity` au premier plan, position qui avance ;
- reprise : quitter vers 5 s, le film apparaît dans « Continuer », la reprise
  repart à la bonne position ;
- sous-titres + piste audio : choisir fr, Jellyfin confirme les index actifs
  dans la session ;
- série : lecture d'un épisode, passage au suivant ;
- marquer vu / non vu (vérifié dans l'app et par l'API).

**Musique**
- lecture d'un album, mini-lecteur puis lecteur plein écran ;
- file d'attente : « Lire ensuite », « Ajouter à la file » ;
- paroles (`.lrc`) affichées ;
- lecture en arrière-plan : touche Accueil Android, la session continue
  d'avancer.

**Téléchargement et hors ligne**
- téléchargement d'un film puis d'un album, jusqu'à « Téléchargé » ;
- serveur réellement coupé (`adb reverse --remove tcp:8096` ; couper le Wi-Fi
  ne suffit pas, le reverse passe par adb) : bascule sur la bibliothèque hors
  ligne, lecture du film téléchargé ;
- réglage « Forcer le mode hors ligne » ;
- suppression d'un téléchargement.

**Navigation et réglages**
- recherche, onglet Bibliothèques, liste + index alphabétique, fiche personne ;
- thème et langue : l'interface suit le changement ;
- logs de débogage : la page des logs s'ouvre.

**Preuve de lecture** : en plus de l'écran, le job interroge l'API Jellyfin
`/Sessions` et vérifie que la session de l'app déclare l'élément en cours
(`NowPlayingItem`) et que `PositionTicks` augmente. C'est la preuve que la
lecture tourne réellement, pas seulement que l'écran s'est ouvert.

### Diagnostic en cas d'échec

Upload (`if: failure()`) : sortie JUnit de Maestro, captures et vidéo
(`~/.maestro/tests`), `adb logcat` complet, logs du conteneur Jellyfin.

### Fiabilité

- Animations désactivées dans l'émulateur.
- Une relance automatique de Maestro avant d'échouer.
- Cache de l'AVD / snapshot pour accélérer le démarrage.

## Laissé au constructeur

- Répartition finale des scénarios entre les shards (équilibrer les durées).
- Niveau d'API exact : viser 36 (cible de l'app), descendre à 35 si le
  démarrage n'est pas fiable sur le runner.
- Sélecteurs Maestro exacts et délais d'attente.
- Détail du cache de l'AVD.
- Script npm pour lancer le parcours en local sur la VM (AVD `vela_phone`).
