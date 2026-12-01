# 2026-11-30 — Tests E2E Android sur émulateur (Maestro)

Branche : `ci/android-e2e-maestro` — PR #52.
Conception : `docs/superpowers/specs/2026-11-30-android-e2e-emulator-design.md`
Plan : `docs/superpowers/plans/2026-11-30-android-e2e-maestro.md`
Mode d'emploi : `docs/testing-android-e2e.md`

## Ce qui a été fait

- `docker-android` (HQarroum) écarté : images prêtes jusqu'à l'API 33
  seulement, aucun gain sur l'émulateur natif.
- 23 scénarios Maestro sur l'APK de release, contre un Jellyfin 12 de test
  (`scripts/e2e/seed-jellyfin.sh`, médias générés par ffmpeg) :
  connexion (mot de passe, Quick Connect, déconnexion, changement de serveur),
  vidéo native (lecture, reprise, pistes, épisode suivant, vu/non vu),
  musique (album, file, paroles, arrière-plan), hors ligne (téléchargement,
  lecture sans réseau, mode forcé, suppression), navigation et réglages
  (recherche, index A–Z, fiche personne, thème, logs, langue française).
- Preuve de lecture côté serveur : `/Sessions` doit montrer la position qui avance.
- Lanceur `scripts/e2e/run-android-e2e.sh` (shards, directives `!offline`,
  `!online`, `!locale`, une relance par shard) — `npm run test:android`.
- CI : `android-e2e.yml` (3 émulateurs en parallèle) appelé par
  `android-build.yml` (build → e2e → publish) et `release.yml` (publication
  bloquée si l'e2e échoue).
- Corrections d'accessibilité dans l'app trouvées par les tests :
  - lecteur natif : les contrôles respectent le réglage « Délai pour réagir » ;
  - menu des pistes : l'option choisie est exposée (« sélectionnée ») ;
  - lecteur musique : boutons Précédent / Lecture / Suivant nommés (en/fr).

## Résultats locaux (VM, émulateur API 36)

- Après relecture et équilibrage : shard 1 11/11 (19 min), shard 2 5/5
  (17,5 min), shard 3 7/7 (18,5 min), tous du premier coup.
- `npm test` 426/426, `vue-tsc` OK, `actionlint` OK.

## Constats sur l'app, corrigés ensuite (même PR)

1. Lecteur natif : il envoyait à Jellyfin l'index de groupe ExoPlayer au lieu
   de l'index du flux, et jamais les sous-titres. Corrigé (correspondance
   position / libellé, `SubtitleStreamIndex`, -1 = désactivés) ; le scénario
   `video/tracks` vérifie la session côté serveur.
2. Langue par application (Android 13+) : plugin `AppLocale` + `locales_config`.
   Attention : `pm clear` (clearState) efface la langue de l'app.
3. Serveur injoignable, réseau actif : l'app passe hors ligne (bandeau
   « Serveur injoignable ») après une requête du serveur connecté sans réponse
   ET une vérification sans réponse en 10 s ; revérifie toutes les 30 s. Les
   essais de connexion et les autres adresses Plex ne comptent pas.
4. Accessibilité : page inerte derrière le lecteur musique plein écran (dialog
   modal) ; groupes à choix unique = boutons radio.
   Découverte : sur Android 16 (API 36), uiautomator/Maestro ne remonte pas
   l'état « coché » des contrôles WebView (les onglets remontent « selected ») ;
   le « thème non exposé » venait de là. Vérifié par test unitaire du DOM.

Isolation E2E : une session Jellyfin restée en lecture (app vidée ou
désinstallée) réécrivait une position de reprise après la remise à zéro ;
`resetUserData.js` supprime d'abord les appareils de l'app.

## Relecture indépendante

0 critique, 4 importants corrigés (relance qui remet l'appareil en état,
preuve de lecture liée à une session, délais CI et diagnostics même en cas
d'annulation, logs Jellyfin si le seed échoue). Changement de langue désormais
à chaud (le redémarrage de zygote avait fait planter l'émulateur). 8 points
mineurs reportés (voir le message de fin de session).

## CI (PR #52)

- Run vert sur les 3 shards du premier coup, sans relance, avec le cache AVD :
  build ~2,5 min + e2e ~16,5 min (shards 10–11 min de tests).
- Échecs CI rencontrés avant, invisibles en local : bulle système « Viewing
  full screen » d'un émulateur neuf (captait le « back »), option sous la
  barre de navigation flottante après défilement, PR en conflit avec `main`
  (aucun workflow `pull_request` ne tourne alors).

## Reste à faire

1. Relire et fusionner la PR #52 (squash).
2. Ensuite : même modèle pour homelab-client, dans un worktree.
