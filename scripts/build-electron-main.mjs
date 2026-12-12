// Empaquette le processus principal d'Electron (et electron-updater) dans
// dist-electron/, pour ne pas livrer node_modules dans l'app desktop.
import { copyFile, mkdir } from 'node:fs/promises';

import { build } from 'esbuild';

const OUT_DIR = 'dist-electron';

await mkdir(OUT_DIR, { recursive: true });
await build({
  entryPoints: ['electron/main.cjs'],
  outfile: `${OUT_DIR}/main.cjs`,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  logLevel: 'warning',
});
// Le preload tourne dans le bac à sable du moteur de rendu : il reste tel quel.
await copyFile('electron/preload.cjs', `${OUT_DIR}/preload.cjs`);
