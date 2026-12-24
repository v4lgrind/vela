import { writeFileSync } from 'node:fs';

import { api, jellyfinEnv } from './jellyfin';

export const CHANNEL = 'E2E Channel';

/** Live TV: a playlist stands for the antenna. Nothing plays it, and the Android journeys do without: it is not in the seed. */
async function addChannel(): Promise<void> {
  const count = async () => (await api<{ TotalRecordCount: number }>('GET', '/LiveTv/Channels')).TotalRecordCount;
  if (await count()) return;
  writeFileSync(`${process.env.E2E_DIR ?? '.e2e'}/jf/config/e2e.m3u`, `#EXTM3U\n#EXTINF:-1 tvg-chno="1",${CHANNEL}\nhttp://localhost:1/e2e.ts\n`);
  await api('POST', '/LiveTv/TunerHosts', { Type: 'm3u', Url: '/config/e2e.m3u' });
  for (let i = 0; i < 60; i++) {
    if (await count()) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('The test Jellyfin did not find the live TV channel');
}

export default async function globalSetup(): Promise<void> {
  const { url } = jellyfinEnv();
  const up = await fetch(`${url}/System/Info/Public`).then((res) => res.ok, () => false);
  if (!up) throw new Error(`The test Jellyfin does not answer at ${url}: run scripts/e2e/seed-jellyfin.sh`);
  await addChannel();
}
