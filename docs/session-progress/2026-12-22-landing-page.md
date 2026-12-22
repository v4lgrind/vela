# 2026-12-22: project page, logo and README

Same treatment as comic-importer (landing page on GitHub Pages, logo, social preview, README).

## Done
- `docs/index.html`: bilingual landing page (browser language, manual switch, remembered).
  Night theme only: DESIGN.md makes it the reference and the screenshots are dark.
- `docs/assets/`: logo with wordmark (light and dark text, outlines of Outfit 600), favicon,
  Outfit font with its license, `social-preview.png` (1280×640).
- `docs/screenshots/`: all shots retaken from the current UI, plus desktop and music player.
  Tool: `~/.local/share/vela-dev/showcase/` (`shots.mjs` now takes `desktop`).
- README: logo, project page badge, desktop shots, AirPlay, radio, sleep timer and volume leveling.
- `.github/workflows/pages.yml`.

- GitHub Pages enabled with GitHub Actions as its source; homepage URL and topics set on the repo.

## Left
- Social preview: upload `docs/assets/social-preview.png` in Settings > General (no API, owner only).
- Screenshots are in English on the French page too, and come from the web build: no Cast or
  AirPlay buttons, no native video player.
