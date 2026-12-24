import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

import { i18n } from '@/i18n';
import { useHomeStore } from '@/store/home-store';

import { useHomeData } from './useHomeData';

const session = reactive({ activeKey: 'account' as string | null });
const offline = reactive({ isFullyOnline: true, cacheLibraryArtwork: vi.fn() });
const catalog = { resumeItems: vi.fn(), upNext: vi.fn(), latest: vi.fn() };
const setPlayed = vi.fn();
const setFavorite = vi.fn();
const platform = vi.hoisted(() => ({ isTv: false }));
vi.mock('@/composables/usePlatform', () => ({ usePlatform: () => platform }));
const refresh = vi.fn();
vi.mock('@/store/session-store', () => ({ useSessionStore: () => session }));
vi.mock('@/store/offline-store', () => ({ useOfflineStore: () => offline }));
vi.mock('@/store/libraries-store', () => ({ useLibrariesStore: () => ({ refresh }) }));
vi.mock('@/composables/useBackend', () => ({ useBackend: () => ({ value: { catalog, userData: { setPlayed, setFavorite } } }) }));

const item = (id: string) => ({ id, kind: 'movie', title: id, images: {}, user: {} });
const ids = (items: { id: string }[]) => items.map((i) => i.id);

let wrapper: VueWrapper;
async function open() {
  let home!: ReturnType<typeof useHomeData>;
  wrapper = mount({ setup() { home = useHomeData(); return () => null; } }, { global: { plugins: [i18n] } });
  await flushPromises();
  return home;
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  offline.isFullyOnline = true;
  refresh.mockResolvedValue([{ id: 'lib', title: 'Films', kind: 'movies', images: {} }]);
  catalog.resumeItems.mockResolvedValue([item('a'), item('b')]);
  catalog.upNext.mockResolvedValue([item('b'), item('c')]);
  catalog.latest.mockResolvedValue([item('new')]);
  setPlayed.mockResolvedValue(undefined);
});
afterEach(() => wrapper.unmount());

describe('useHomeData', () => {
  it('loads every row, without repeating an item in progress in Next up', async () => {
    const home = await open();
    expect(ids(home.resumeItems.value)).toEqual(['a', 'b']);
    expect(ids(home.nextUpItems.value)).toEqual(['c']);
    expect(ids(home.latestByLibrary.value.lib)).toEqual(['new']);
    expect(home.loading.value).toBe(false);
  });

  it('shows the last home at once, and refreshes it only when stale', async () => {
    await open();
    wrapper.unmount();
    refresh.mockClear();
    const home = await open();
    expect(ids(home.resumeItems.value)).toEqual(['a', 'b']);
    expect(refresh).not.toHaveBeenCalled();
    wrapper.unmount();
    useHomeStore().markStale();
    await open();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('drops the rows of an account left while they were loading', async () => {
    let answer!: (items: unknown[]) => void;
    catalog.latest.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await open();
    session.activeKey = 'other';
    answer([item('new')]);
    await flushPromises();
    expect(useHomeStore().snapshot).toBeNull();
    session.activeKey = 'account';
  });

  it('removes an item marked as watched, from the saved home too', async () => {
    const home = await open();
    await home.markPlayed(home.resumeItems.value[0]);
    expect(setPlayed).toHaveBeenCalledWith('a', true);
    expect(ids(home.resumeItems.value)).toEqual(['b']);
    expect(ids(useHomeStore().snapshot!.resumeItems)).toEqual(['b']);
  });

  it('can also mark an item as not watched, which stays where it is', async () => {
    const home = await open();
    const recent = home.latestByLibrary.value.lib[0];
    await home.markPlayed(recent);
    expect(recent.user.played).toBe(true);
    await home.markPlayed(recent, false);
    expect(setPlayed).toHaveBeenLastCalledWith('new', false);
    expect(recent.user.played).toBe(false);
    expect(ids(home.latestByLibrary.value.lib)).toEqual(['new']);
  });

  it('updates every copy of the item on the page', async () => {
    const started = (id: string) => ({ ...item(id), user: { resumePositionMs: 60_000 } });
    catalog.resumeItems.mockResolvedValue([started('a')]);
    catalog.latest.mockResolvedValue([started('a'), started('other')]);
    const home = await open();
    const [copy, other] = home.latestByLibrary.value.lib;
    await home.setFavorite(home.resumeItems.value[0], true);
    expect(setFavorite).toHaveBeenCalledWith('a', true);
    expect(copy.user.favorite).toBe(true);
    await home.markPlayed(home.resumeItems.value[0]);
    expect(copy.user).toMatchObject({ played: true, resumePositionMs: undefined });
    expect(other.user).toEqual({ resumePositionMs: 60_000 });
  });

  it('tells a refused account from a server that is down', async () => {
    refresh.mockRejectedValue(new Error('down'));
    expect((await open()).isRefused.value).toBe(false);
    wrapper.unmount();
    refresh.mockRejectedValue(Object.assign(new Error('no'), { status: 401 }));
    expect((await open()).isRefused.value).toBe(true);
  });

  it('reports a failed load only when there is nothing to show', async () => {
    refresh.mockRejectedValue(new Error('down'));
    const home = await open();
    expect(home.error.value).toBeTruthy();
    wrapper.unmount();
    refresh.mockResolvedValue([]);
    await open();
    wrapper.unmount();
    useHomeStore().markStale();
    refresh.mockRejectedValue(new Error('down'));
    useHomeStore().snapshot!.libraries = [{ id: 'lib', title: 'Films', kind: 'movies', images: {} }];
    expect((await open()).error.value).toBeNull();
  });

  it('waits for the network, then loads', async () => {
    offline.isFullyOnline = false;
    const home = await open();
    expect(refresh).not.toHaveBeenCalled();
    offline.isFullyOnline = true;
    await flushPromises();
    expect(home.resumeItems.value).toHaveLength(2);
  });
});

describe('useHomeData with a live TV library', () => {
  it('has no row of latest channels', async () => {
    refresh.mockResolvedValue([{ id: 'lib', title: 'Films', kind: 'movies' }, { id: 'live', title: 'TV', kind: 'livetv' }]);
    const home = await open();
    expect(ids(home.libraries.value)).toEqual(['lib']);
    expect(catalog.latest).toHaveBeenCalledTimes(1);
  });
});

describe('useHomeData on a television', () => {
  it('leaves music and channels aside', async () => {
    platform.isTv = true;
    refresh.mockResolvedValue([{ id: 'lib', title: 'Films', kind: 'movies' }, { id: 'songs', title: 'Musique', kind: 'music' }, { id: 'live', title: 'TV', kind: 'livetv' }]);
    const home = await open();
    expect(ids(home.libraries.value)).toEqual(['lib']);
    expect(catalog.latest).toHaveBeenCalledTimes(1);
    platform.isTv = false;
  });
});
