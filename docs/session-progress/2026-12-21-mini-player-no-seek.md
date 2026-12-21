# Mini-lecteur : barre de progression non cliquable (issue #61)

## Constat
Le mini-lecteur musique (`src/components/MiniAudioPlayer.vue`) avait un `@click.stop="seekFromProgress"`
sur sa barre de 3 px : un tap près du haut du mini-lecteur faisait un seek involontaire.

## Changement
- Barre de progression en affichage seul (plus de handler, plus de `cursor-pointer`).
- `seekFromProgress` supprimé. Un tap sur la barre ouvre désormais le lecteur, comme le reste du mini-lecteur.
- `npm run build` (avec vue-tsc) OK.

- Testé sur l'émulateur homelab (phone, API 36), Jellyfin 12.4 local : tap à 80 % de la barre du mini-lecteur
  → position 24,6 s puis 32,7 s 8,2 s plus tard (aucun seek, l'ancien code sautait à ~96 s), lecteur ouvert.

## Reste à faire
- Commit + PR (référence `Fixes #61`).
- `DesktopPlayerBar.vue` garde son seek (barre de lecture desktop permanente, hors périmètre de l'issue).
