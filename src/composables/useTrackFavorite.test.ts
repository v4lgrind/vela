import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import { useTrackFavorite } from './useTrackFavorite';

const { item, setFavorite, showError, noteFavorite, capabilities } = vi.hoisted(() => ({
  item: vi.fn(), setFavorite: vi.fn(), showError: vi.fn(), noteFavorite: vi.fn(), capabilities: { favorites: true },
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ showError }) }));
vi.mock('@/services/audioPlayerService', () => ({ audioPlayerService: { noteFavorite } }));
vi.mock('@/store/session-store', () => ({
  useSessionStore: () => ({ backend: { capabilities, catalog: { item }, userData: { setFavorite } } }),
}));

const withFavorite = (favorite: boolean) => ({ user: { favorite } });

beforeEach(() => {
  vi.clearAllMocks();
  capabilities.favorites = true;
});

describe('useTrackFavorite', () => {
  it('loads the state of the track and follows track changes', async () => {
    item.mockImplementation(async (id: string) => withFavorite(id === 'liked'));
    const id = ref<string | undefined>('liked');
    const { favorite } = useTrackFavorite(id);
    await flushPromises();
    expect(favorite.value).toBe(true);
    id.value = 'other';
    await flushPromises();
    expect(favorite.value).toBe(false);
  });

  it('toggles on the server', async () => {
    item.mockResolvedValue(withFavorite(false));
    setFavorite.mockResolvedValue(undefined);
    const { favorite, toggle } = useTrackFavorite(ref('t1'));
    await flushPromises();
    await toggle();
    expect(setFavorite).toHaveBeenCalledWith('t1', true);
    expect(noteFavorite).toHaveBeenCalledWith('t1', true);
    expect(favorite.value).toBe(true);
  });

  it('undoes the toggle and says so when the server refuses', async () => {
    item.mockResolvedValue(withFavorite(true));
    setFavorite.mockRejectedValue(new Error('offline'));
    const { favorite, toggle } = useTrackFavorite(ref('t1'));
    await flushPromises();
    await toggle();
    expect(favorite.value).toBe(true);
    expect(showError).toHaveBeenCalledWith('audio.favoriteFailed');
    expect(noteFavorite).not.toHaveBeenCalled();
  });

  it('stays unknown offline or on a server without favorites', async () => {
    item.mockRejectedValue(new Error('offline'));
    const offline = useTrackFavorite(ref('t1'));
    await flushPromises();
    expect(offline.favorite.value).toBeNull();

    capabilities.favorites = false;
    const plex = useTrackFavorite(ref('t1'));
    await flushPromises();
    expect(plex.favorite.value).toBeNull();
    await plex.toggle();
    expect(setFavorite).not.toHaveBeenCalled();
  });
});
