# Tests des interactions

Des parcours utilisateurs joués automatiquement dans un navigateur, contre un
vrai Jellyfin de test, dans les trois interfaces :

| Projet | Format | Piloté avec |
|---|---|---|
| `mobile` | 360 x 740 (le téléphone courant le plus étroit) | le doigt |
| `tablet` | 1024 x 768, et chaque écran en 768 x 1024 et 1280 x 800 | le doigt |
| `tv` | 1280 x 720, `?tv=1` | la télécommande (flèches, OK, Retour) |

Les lecteurs natifs, les téléchargements et le hors ligne restent testés sur
émulateur : `docs/testing-android-e2e.md`.

## Lancer

Prérequis : Docker et ffmpeg.

```bash
npx playwright install chromium      # une seule fois
scripts/e2e/seed-jellyfin.sh         # Jellyfin de test (~35 s), à refaire s'il est arrêté
npm run test:e2e -- --project=mobile # ou tablet, tv ; sans option : tout
npm run test:e2e -- --project=tv -g "search" # un seul test
```

L'app est compilée au lancement. Pour enchaîner les essais sans recompiler,
laisser tourner `npx vite preview --outDir .e2e/dist --port 4173`, et refaire la
compilation (commande dans `playwright.config.ts`) après chaque changement de `src/`.

## Ce qui est vérifié partout

- **Toute erreur JavaScript** non interceptée fait échouer le test (`support/fixtures.ts`).
- **Mise en page** (`expectTidy`, `support/tidy.ts`) : rien ne dépasse de l'écran,
  aucun bouton recouvert, au texte tronqué ou coupé par le bord de sa rangée, zone tactile d'environ 44 px, aucun bouton invisible
  mais cliquable. Vérifié sur chaque écran, en anglais et en français.
- **Télévision** (`press`, `support/tv.ts`) : après chaque touche, l'élément
  sélectionné est à l'écran, visible et mis en évidence. Chaque bouton doit être
  atteignable avec les flèches.
- **Effet réel** : vu, favori et reprise sont relus sur le serveur.

Un bouton trop petit se corrige sans changer son dessin :
`relative after:absolute after:-inset-1 after:content-['']`.

## Ajouter un test

1. `e2e/touch/` (joué sur mobile et tablette) ou `e2e/tv/`.
2. Un nouvel écran : une ligne dans `e2e/support/screens.ts`, il est alors
   vérifié dans tous les formats et les deux langues.
3. Cibler par texte ou libellé d'accessibilité, jamais par classe CSS.
4. Chaque test a son propre utilisateur Jellyfin (`user`) : ils tournent en
   parallèle sans se gêner.

## CI

`.github/workflows/tests.yml` lance les tests unitaires et les trois projets sur
chaque PR et sur `main`. Un échec bloque la nightly Android et les releases.
Le rapport et les captures sont dans l'artefact `interactions-<projet>`.
