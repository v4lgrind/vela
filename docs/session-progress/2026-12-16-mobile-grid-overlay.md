# 2026-12-16 — Grille bibliothèque mobile : affiches masquées

## Constat
Sur téléphone (grille 3 colonnes, affiches ~110 px), l'overlay Lecture + Vu (2 boutons 28 px + dégradé noir plein
cadre) était toujours visible et masquait l'affiche. Pas une régression : comportement d'origine.

## Changement (choix utilisateur : retirer les boutons sur téléphone)
`src/pages/LibraryItemsPage.vue` grille :
- overlay d'actions `hidden sm:flex` → téléphone : affiche nette ; ≥ sm : inchangé (au survol).
- pastille ✓ « vu » toujours affichée (avant : cachée sur téléphone car doublon de l'overlay).

Build + `libraryItemsCard.test.ts` OK. Pas encore vérifié sur appareil.

## Reste
- (fait) Vérifié sur l'émulateur phone du homelab (Pixel 9) : grille nette + pastilles ✓, liste OK.

## Suite : vue liste téléphone (fait)
- Vignette 60 → 72 px (source 200 px, reste nette).
- Bouton Lecture : 44 → 32 px visibles, icône 16 → 14 px ; zone tactile gardée à 44 px via `after:-inset-1.5`
  (même procédé que la grille).
