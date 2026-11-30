# 2026-11-30 — Tests E2E Android sur émulateur (Maestro)

Branche : `ci/android-e2e-maestro` (non poussée).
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

## Constats sur l'app (non corrigés)

- Le lecteur vidéo natif ne signale pas à Jellyfin le changement de piste
  audio / sous-titres (Jellyfin ne peut pas mémoriser le choix).
- Avec le réseau actif mais le serveur injoignable, l'app affiche une erreur
  au lieu des téléchargements (choix de conception documenté dans
  `offlineDetection.ts`).
- Accessibilité : page d'album lisible derrière le lecteur musique plein
  écran ; thème actif non exposé.
- La langue par application d'Android 13+ est sans effet (l'interface suit
  `navigator.language` de la WebView, donc la langue du système).

## Relecture indépendante

0 critique, 4 importants corrigés (relance qui remet l'appareil en état,
preuve de lecture liée à une session, délais CI et diagnostics même en cas
d'annulation, logs Jellyfin si le seed échoue). Changement de langue désormais
à chaud (le redémarrage de zygote avait fait planter l'émulateur). 8 points
mineurs reportés (voir le message de fin de session).

## Reste à faire

1. Pousser la branche, ouvrir la PR, regarder la première exécution CI
   (durée réelle, fiabilité du démarrage API 36, cache AVD).
2. Si la CI dépasse ~25 min : passer à 4–5 shards.
3. Décider si on corrige le signalement des pistes du lecteur natif.
4. Ensuite : même modèle pour homelab-client, dans un worktree.
