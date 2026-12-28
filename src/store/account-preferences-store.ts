import { defineStore } from 'pinia';

import { logger } from '@/utils/logger';

import { defaultPreferences, usePreferencesStore } from './preferences-store';
import { useSessionStore } from './session-store';

/** Settings that follow the account. The others depend on the device: its screen, its connection, its downloads. */
export const ACCOUNT_PREFERENCES = [
  'preferredAudioLanguage', 'preferredSubtitleLanguage', 'subtitleSize', 'libraryOrder', 'libraryViewMode',
  'autoplayNextEpisode', 'colorScheme', 'loudnessLeveling',
] as const;

type Values = Record<string, unknown>;

/** Detached from the stores: a list changed in place there must not change here. */
const copy = (values: object): Values => JSON.parse(JSON.stringify(values));
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What the server saved, without the values this version cannot use. */
function usable(saved: Values | null): Values {
  const defaults: Values = defaultPreferences();
  return Object.fromEntries(ACCOUNT_PREFERENCES.filter((key) => {
    const value = saved?.[key];
    return typeof value === typeof defaults[key] && Array.isArray(value) === Array.isArray(defaults[key]);
  }).map((key) => [key, saved![key]]));
}

let queue = Promise.resolve();

/**
 * Keeps the settings of the signed-in account the same on its devices. A setting
 * changed here since the last exchange wins; any other takes the server's value.
 */
export const useAccountPreferencesStore = defineStore('account-preferences', {
  state: () => ({
    /** Account the settings of this device belong to; null before the first exchange. */
    owner: null as string | null,
    /** Values the server had at the last exchange: what differs from them was changed here. */
    known: {} as Values,
  }),
  persist: true,
  actions: {
    /** One exchange at a time; a failed one is made again at the next call. */
    sync(): Promise<void> {
      queue = queue.then(() => this.exchange()).catch((error) => logger.warn('[AccountPreferences] Not synced:', error));
      return queue;
    },

    async exchange(): Promise<void> {
      const session = useSessionStore();
      const account = session.activeKey;
      const port = session.backend?.preferences;
      if (!account || !port) return;
      const saved = await port.load();
      if (session.activeKey !== account) return;

      const preferences = usePreferencesStore();
      const local = copy(preferences.$state);
      const server = usable(saved);
      const defaults: Values = defaultPreferences();
      const isOthers = this.owner !== null && this.owner !== account;
      // First exchange of this device: what the user had set on it counts as changed.
      const before = this.owner === null ? defaults : this.known;
      const next: Values = Object.fromEntries(ACCOUNT_PREFERENCES.map((key) => {
        if (isOthers) return [key, server[key] ?? defaults[key]];
        return [key, isSame(local[key], before[key]) ? server[key] ?? local[key] : local[key]];
      }));
      preferences.$patch(copy(next));
      this.owner = account;
      this.known = server;
      if (isSame(next, server)) return;
      await port.save({ ...saved, ...next });
      if (this.owner === account) this.known = next;
    },
  },
});
