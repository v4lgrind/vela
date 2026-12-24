import { jellyfinEnv } from './jellyfin';

export default async function globalSetup(): Promise<void> {
  const { url } = jellyfinEnv();
  const up = await fetch(`${url}/System/Info/Public`).then((res) => res.ok, () => false);
  if (!up) throw new Error(`The test Jellyfin does not answer at ${url}: run scripts/e2e/seed-jellyfin.sh`);
}
