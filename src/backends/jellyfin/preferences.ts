import type { AccountPreferencesPort } from '@/domain';

import type { JellyfinClient } from './client';

const PATH = '/DisplayPreferences/vela';
const KEY = 'vela';

/** Jellyfin keeps display preferences per user and per client name: `vela` is ours, other clients never see it. */
export function createAccountPreferences(client: JellyfinClient): AccountPreferencesPort {
  const query = { userId: client.userId, client: 'vela' };
  return {
    async load() {
      const { CustomPrefs } = await client.get<{ CustomPrefs?: Record<string, string | null> }>(PATH, query);
      const saved = CustomPrefs?.[KEY];
      if (!saved) return null;
      try {
        const values: unknown = JSON.parse(saved);
        return values && typeof values === 'object' ? { ...values } : null;
      } catch {
        return null;
      }
    },
    save: (values) => client.send('POST', PATH, query, { CustomPrefs: { [KEY]: JSON.stringify(values) } }),
  };
}
