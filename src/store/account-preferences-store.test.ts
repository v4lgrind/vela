import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

import { useAccountPreferencesStore } from './account-preferences-store';
import { usePreferencesStore } from './preferences-store';

type Values = Record<string, unknown>;
/** What each account has on its server. */
let saved: Record<string, Values | null> = {};
let isDown = false;
let beforeAnswer: (() => void) | null = null;

const session = reactive({ activeKey: 'ann' as string | null, backend: null as unknown });
vi.mock('./session-store', () => ({ useSessionStore: () => session }));

function signIn(account: string | null, hasPort = true) {
  session.activeKey = account;
  session.backend = account && {
    preferences: hasPort ? {
      load: async () => {
        if (isDown) throw new Error('no answer');
        const values = saved[account] ?? null;
        beforeAnswer?.();
        return values;
      },
      save: async (values: Values) => {
        if (isDown) throw new Error('no answer');
        saved[account] = JSON.parse(JSON.stringify(values));
      },
    } : undefined,
  };
}

/** Another device: same account, its own storage. */
function otherDevice() {
  setActivePinia(createPinia());
}

const sync = () => useAccountPreferencesStore().sync();

describe('account preferences', () => {
  beforeEach(() => {
    saved = {};
    isDown = false;
    beforeAnswer = null;
    setActivePinia(createPinia());
    signIn('ann');
  });

  it('gives a new device the settings of the account', async () => {
    usePreferencesStore().subtitleSize = 1.5;
    await sync();
    otherDevice();
    await sync();
    expect(usePreferencesStore().subtitleSize).toBe(1.5);
  });

  it('keeps the settings of a device used before, even when a new one signed in first', async () => {
    await sync();
    otherDevice();
    usePreferencesStore().preferredSubtitleLanguage = 'fra';
    await sync();
    expect(usePreferencesStore().preferredSubtitleLanguage).toBe('fra');
    expect(saved.ann).toMatchObject({ preferredSubtitleLanguage: 'fra' });
  });

  it('keeps on the device what depends on the device', async () => {
    usePreferencesStore().$patch({ preferredBitrate: 8_000_000, musicMaxBitrate: 128_000, forceOfflineMode: true, sidebarMode: 'icons' });
    await sync();
    expect(Object.keys(saved.ann!).sort()).toEqual([
      'autoplayNextEpisode', 'colorScheme', 'libraryOrder', 'libraryViewMode', 'loudnessLeveling',
      'preferredAudioLanguage', 'preferredSubtitleLanguage', 'subtitleSize',
    ]);
  });

  it('merges changes made on two devices', async () => {
    await sync();
    saved.ann = { ...saved.ann, preferredAudioLanguage: 'fra' };
    usePreferencesStore().subtitleSize = 2;
    await sync();
    expect(saved.ann).toMatchObject({ preferredAudioLanguage: 'fra', subtitleSize: 2 });
    expect(usePreferencesStore().preferredAudioLanguage).toBe('fra');
  });

  it('notices libraries moved within the same list', async () => {
    usePreferencesStore().libraryOrder = ['films', 'music'];
    await sync();
    usePreferencesStore().libraryOrder.reverse();
    await sync();
    expect(saved.ann).toMatchObject({ libraryOrder: ['music', 'films'] });
  });

  it('sends a change made without the server once it answers', async () => {
    await sync();
    isDown = true;
    usePreferencesStore().colorScheme = 'light';
    await sync();
    isDown = false;
    await sync();
    expect(saved.ann).toMatchObject({ colorScheme: 'light' });
    expect(usePreferencesStore().colorScheme).toBe('light');
  });

  it('does not give one account the settings of another', async () => {
    usePreferencesStore().preferredAudioLanguage = 'fra';
    await sync();
    signIn('bob');
    await sync();
    expect(usePreferencesStore().preferredAudioLanguage).toBe('');
    signIn('ann');
    await sync();
    expect(usePreferencesStore().preferredAudioLanguage).toBe('fra');
  });

  it('drops an answer that arrives after a change of account', async () => {
    saved.ann = { subtitleSize: 2 };
    beforeAnswer = () => signIn('bob');
    await sync();
    expect(usePreferencesStore().subtitleSize).toBe(1);
    expect(saved.bob).toBeUndefined();
  });

  it('ignores values it cannot use, and keeps those of a newer Vela', async () => {
    saved.ann = { subtitleSize: 'huge', libraryOrder: 'lib1', fromLater: 1 };
    await sync();
    expect(usePreferencesStore().subtitleSize).toBe(1);
    expect(usePreferencesStore().libraryOrder).toEqual([]);
    expect(saved.ann).toMatchObject({ subtitleSize: 1, fromLater: 1 });
  });

  it('leaves the device alone on a server with no place for settings', async () => {
    signIn('plex', false);
    usePreferencesStore().subtitleSize = 1.5;
    await sync();
    expect(usePreferencesStore().subtitleSize).toBe(1.5);
  });
});
