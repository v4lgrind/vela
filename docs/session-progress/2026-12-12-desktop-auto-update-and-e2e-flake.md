# 2026-12-12 — mise à jour desktop intégrée + flaky E2E Android

## Flaky E2E (PR #55, branche `ci/e2e-flake-evidence`)

**Cause** : si Maestro interroge l'écran pendant que la WebView charge sa
page, l'arbre d'accessibilité de la WebView reste vide pour tout ce
lancement. Maestro ne voit que le nœud « Vela », alors que « Sign in » est
affiché. D'où l'échec intermittent du flow 1 d'un shard, rattrapé au rejeu.

**Mesures** (émulateur 1 cœur) :

| Scénario | Résultat |
|---|---|
| Interrogation immédiate après `launchApp` | 4/4 échecs |
| Pareil, après un lancement d'échauffement | 4/4 échecs |
| Attente de 10 s avant la première interrogation | 4/4 réussites |
| Nouveau `launch-clean` après une installation neuve | 4/4 réussites, sans la relance de secours |

**Correctif** :
- `.maestro/_subflows/launch-clean.yaml` : pause de 10 s après chaque
  lancement ;
- la doc `docs/testing-android-e2e.md` est mise à jour ;
- la CI garde aussi les artefacts d'un shard passé au rejeu (commit précédent
  de la PR).

CI de la PR : 3 shards verts, 0 rejeu.

**Reste à faire** : la PR est en draft, à passer en ready puis merger quand
l'utilisateur le demande.

## Mise à jour intégrée desktop (branche `feat/desktop-auto-update`)

Spec, plan et doc :
- `docs/superpowers/specs/2026-12-12-desktop-auto-update-design.md` ;
- `docs/superpowers/plans/2026-12-12-desktop-auto-update.md` ;
- `docs/desktop-updates.md`.

**Fait** :
- `electron/update.cjs` : pilote `electron-updater` (rien d'automatique),
  testé avec vitest ;
- IPC via le preload ;
- `src/services/updaters.ts` : adaptateurs Android (inchangé) et desktop
  derrière `app-update-store` ;
- fenêtre et Réglages sur desktop ; repli « Télécharger » (page de la
  release) sur Linux hors AppImage ;
- le processus principal est empaqueté avec esbuild (`dist-electron/`), pour
  embarquer `electron-updater` sans `node_modules` ;
- `release.yml` publie `latest.yml`, `latest-linux.yml` et `*.exe.blockmap`.
  Une prerelease porte `velaUpdateChannel=prerelease`.

**Vérifié dans la VM (Linux)** :
- AppImage 9.0.0 → fenêtre « Vela 9.0.1 · 122 MB » au démarrage → clic →
  téléchargement, remplacement de l'AppImage (sha256 = 9.0.1), relance ;
- au redémarrage : version 9.0.1, aucune fenêtre ;
- build hors AppImage : notes affichées depuis GitHub, et « Download » ouvre
  `https://github.com/v4lgrind/vela/releases/latest`.

**Découvert en route** :
- hors AppImage, `electron-updater` ne vérifie rien (il renvoie `null`) :
  c'est pourquoi le repli passe par l'API GitHub ;
- l'AppImage porte son blockmap en interne ;
- il manque `libfuse2` dans la VM : utiliser `APPIMAGE_EXTRACT_AND_RUN=1`.

**Reste à faire** :
1. relecture finale de la branche, PR, CI ;
2. merger quand l'utilisateur le demande ;
3. test Windows sur le PC de l'utilisateur : prerelease A installée à la
   main, puis prerelease B, puis suppression des deux ;
4. release stable, installée à la main une dernière fois.
