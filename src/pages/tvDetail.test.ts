import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useDpadNavigation } from '@/composables/useDpadNavigation';
import { i18n } from '@/i18n';

import TvDetailPage from './TvDetailPage.vue';

vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => ({ isTv: true }) }));
const showError = vi.fn();
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ showError }) }));
const offline = reactive({ isFullyOnline: true });
vi.mock('@/store/offline-store', () => ({ useOfflineStore: () => offline }));

const media = (id: string, kind: string, extra: object = {}) =>
  ({ id, kind, title: `T ${id}`, genres: [], images: {}, user: { played: false, favorite: false }, credits: [], versions: [], ...extra });
const season = (n: number) => media(`s${n}`, 'season', { title: `Season ${n}`, seriesId: 'show', seasonNumber: n });
const episode = (s: number, n: number, extra: object = {}) =>
  media(`s${s}e${n}`, 'episode', { seriesId: 'show', seriesTitle: 'Show', seasonId: `s${s}`, seasonNumber: s, episodeNumber: n, ...extra });

const items: Record<string, () => object> = {
  film: () => media('film', 'movie', { durationMs: 5_400_000, credits: [{ name: 'Ann', role: 'actor', personId: 'ann' }, { name: 'Bob', role: 'director' }] }),
  started: () => media('started', 'movie', { durationMs: 5_400_000, user: { played: false, favorite: false, resumePositionMs: 2_700_000 } }),
  show: () => media('show', 'series'),
  s1: () => season(1),
  s1e2: () => episode(1, 2),
};
const catalog = {
  item: vi.fn(async (id: string) => items[id]()),
  seasons: vi.fn(async (): Promise<object[]> => [season(1), season(2), season(3)]),
  episodes: vi.fn(async (id: string) => [1, 2, 3].map((n) => episode(Number(id.slice(1)), n))),
  nextEpisode: vi.fn(async (): Promise<object | null> => episode(2, 2)),
  similar: vi.fn(async () => [media('other', 'movie')]),
};
const backend = { capabilities: { favorites: true }, catalog, userData: { setPlayed: vi.fn(async () => {}), setFavorite: vi.fn(async () => {}) } };
vi.mock('@/composables/useBackend', () => ({ useBackend: () => ({ value: backend }), useImageUrl: () => () => '' }));

const { t } = i18n.global;

async function open(id: string) {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/item/:id', '/play/:id', '/person/:id'].map((path, i) => ({ path, name: ['ItemDetails', 'Player', 'PersonDetail'][i], component: Blank })),
  });
  await router.push(`/item/${id}`);
  const push = vi.spyOn(router, 'push').mockResolvedValue(undefined);
  const App = { components: { TvDetailPage }, template: `<TvDetailPage id="${id}" />`, setup: () => useDpadNavigation() };
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  await nextTick();
  return { wrapper, push };
}
const key = (name: string) => document.querySelector<HTMLElement>(`[data-focus-key="${name}"]`)!;
const focusedKey = () => (document.activeElement as HTMLElement).dataset.focusKey;
const press = async (...keys: string[]) => {
  for (const k of keys) {
    for (const type of ['keydown', 'keyup']) document.activeElement!.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
    await flushPromises();
  }
};
/** OK on a plain button: the browser clicks it by itself, jsdom does not. */
const ok = async () => { (document.activeElement as HTMLElement).click(); await flushPromises(); };
const episodes = () => [...document.querySelectorAll<HTMLElement>('[data-focus-key^="episode:"]')].map((el) => el.dataset.focusKey);

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  offline.isFullyOnline = true;
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({ position: 1, forward: null }, '');
  document.body.innerHTML = '';
});
afterEach(() => { vi.useRealTimers(); });

describe('movie on television', () => {
  it('starts on Play; actors and similar titles below', async () => {
    const { push } = await open('film');
    expect(document.activeElement?.textContent?.trim()).toBe(t('common.play'));
    expect(key('restart')).toBeNull();
    await press('ArrowDown');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Ann');
    await press('Enter');
    expect(push).toHaveBeenLastCalledWith({ name: 'PersonDetail', params: { id: 'ann' } });
    await press('ArrowDown', 'Enter');
    expect(push).toHaveBeenLastCalledWith({ name: 'ItemDetails', params: { id: 'other' } });
  });

  it('resumes, or plays from the start', async () => {
    const { push } = await open('started');
    expect(document.activeElement?.textContent).toContain('45');
    await ok();
    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Player', query: { startMs: '2700000' } }));
    await press('ArrowRight');
    await ok();
    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Player', query: { startMs: '0' } }));
  });

  it('marks as favorite and watched, and keeps the focus', async () => {
    await open('film');
    key('favorite').click();
    await flushPromises();
    expect(backend.userData.setFavorite).toHaveBeenCalledWith('film', true);
    expect(key('favorite').getAttribute('aria-pressed')).toBe('true');
    backend.userData.setPlayed.mockRejectedValueOnce(new Error('500'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    key('watched').click();
    await flushPromises();
    expect(showError).toHaveBeenCalledWith(t('detail.watchedFailed'));
    expect(key('watched').getAttribute('aria-pressed')).toBe('false');
    expect(focusedKey()).toBe('play');
  });

  it('does not wait for one change to make another, but never doubles one', async () => {
    await open('film');
    backend.userData.setPlayed.mockReturnValueOnce(new Promise(() => {}));
    key('watched').click();
    key('watched').click();
    key('favorite').click();
    await flushPromises();
    expect(backend.userData.setPlayed).toHaveBeenCalledTimes(1);
    expect(backend.userData.setFavorite).toHaveBeenCalledTimes(1);
  });

  it('leaves out what the server or the connection does not allow', async () => {
    backend.capabilities.favorites = false;
    await open('film');
    expect(key('favorite')).toBeNull();
    expect(key('watched')).not.toBeNull();
    backend.capabilities.favorites = true;
    offline.isFullyOnline = false;
    await flushPromises();
    expect(key('favorite') ?? key('watched')).toBeNull();
  });

  it('opens a summary that is cut', async () => {
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(200);
    items.long = () => media('long', 'movie', { overview: 'A very long story.' });
    await open('long');
    expect(focusedKey()).toBe('play');
    await press('ArrowUp');
    expect(document.activeElement?.getAttribute('aria-label')).toBe(t('tv.overview'));
    await ok();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('A very long story.');
    vi.restoreAllMocks();
  });

  it('offers to try again when it cannot load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    catalog.item.mockRejectedValueOnce(new Error('500'));
    await open('film');
    expect(document.activeElement?.textContent?.trim()).toBe(t('tv.retry'));
    await ok();
    await vi.waitFor(() => expect(focusedKey()).toBe('play'));
  });
});

describe('episode on television', () => {
  it('leads to its season', async () => {
    const { push } = await open('s1e2');
    expect(document.body.textContent).toContain('S1E2');
    key('series').click();
    expect(push).toHaveBeenCalledWith({ name: 'ItemDetails', params: { id: 's1' } });
  });
});

describe('series on television', () => {
  it('opens on the season and the episode to watch next', async () => {
    const { push } = await open('show');
    expect(document.activeElement?.textContent?.trim()).toBe(t('detail.playEpisode', { code: 'S2E2' }));
    await press('ArrowDown');
    expect(focusedKey()).toBe('season:s2');
    await press('ArrowDown');
    expect(focusedKey()).toBe('episode:s2e2');
    await press('Enter');
    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Player', params: { id: 's2e2' } }));
  });

  it('opens on the season asked for', async () => {
    await open('s1');
    expect(catalog.item).toHaveBeenLastCalledWith('show');
    expect(episodes()).toEqual(['episode:s1e1', 'episode:s1e2', 'episode:s1e3']);
  });

  it('follows the arrows, without loading the seasons passed over', async () => {
    vi.useFakeTimers();
    await open('s1');
    await press('ArrowDown', 'ArrowRight', 'ArrowRight');
    await vi.advanceTimersByTimeAsync(250);
    expect(catalog.episodes).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(catalog.episodes.mock.calls.map(([id]) => id)).toEqual(['s1', 's3']);
    expect(episodes()[0]).toBe('episode:s3e1');
    expect(focusedKey()).toBe('season:s3');
  });

  it('goes down to the episodes of the season just highlighted', async () => {
    await open('s1');
    await press('ArrowDown', 'ArrowRight', 'ArrowDown');
    await vi.waitFor(() => expect(focusedKey()).toBe('episode:s2e2'));
  });

  it('comes back to the season and the episode it was left on', async () => {
    const first = await open('show');
    await press('ArrowDown', 'ArrowRight', 'ArrowDown');
    await vi.waitFor(() => expect(focusedKey()).toBe('episode:s3e1'));
    await press('ArrowRight');
    first.wrapper.unmount();
    window.history.replaceState({ ...window.history.state, forward: '/play/s3e2' }, '');
    await open('show');
    expect(focusedKey()).toBe('episode:s3e2');
  });

  it('marks a held episode as watched and moves on to the next one', async () => {
    const { wrapper } = await open('show');
    await wrapper.get('[data-focus-key="episode:s2e2"]').trigger('tv-hold');
    await flushPromises();
    catalog.nextEpisode.mockResolvedValueOnce(episode(2, 3));
    [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find((b) => b.textContent!.trim() === t('common.markWatched'))!.click();
    await flushPromises();
    expect(backend.userData.setPlayed).toHaveBeenCalledWith('s2e2', true);
    expect(key('play').textContent?.trim()).toBe(t('detail.playEpisode', { code: 'S2E3' }));
  });

  it('offers to try again when a season cannot be loaded, and keeps the focus there', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await open('s1');
    let fail: (e: Error) => void = () => {};
    catalog.episodes.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    await press('ArrowDown', 'ArrowRight', 'ArrowDown');
    await vi.waitFor(() => expect(focusedKey()).toBe('loading'));
    fail(new Error('500'));
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe(t('tv.retry')));
    expect(document.body.textContent).not.toContain(t('detail.noEpisodes'));
    await ok();
    await vi.waitFor(() => expect(focusedKey()).toBe('episode:s2e2'));
  });

  it('does not load twice at once: the season chosen meanwhile stays', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    catalog.item.mockRejectedValueOnce(new Error('500'));
    await open('show');
    catalog.item.mockClear();
    await ok();
    window.dispatchEvent(new Event('online'));
    await flushPromises();
    expect(catalog.item).toHaveBeenCalledTimes(1);
  });

  it('shows the state of the series again after a change to one of its episodes', async () => {
    items.show = () => media('show', 'series', { user: { played: true, favorite: false } });
    const { wrapper } = await open('show');
    expect(key('watched').textContent?.trim()).toBe(t('detail.allWatched'));
    items.show = () => media('show', 'series');
    await wrapper.get('[data-focus-key="season:s2"]').trigger('tv-hold');
    await flushPromises();
    const labels = [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')];
    expect(labels.map((b) => b.textContent!.trim())).not.toContain(t('tv.details'));
    labels.find((b) => b.textContent!.trim() === t('common.markWatched'))!.click();
    await flushPromises();
    expect(backend.userData.setPlayed).toHaveBeenCalledWith('s2', true);
    expect(key('watched').textContent?.trim()).toBe(t('detail.markAllWatchedShort'));
  });

  it('keeps a favorite set while the series is read again', async () => {
    await open('show');
    let answer: (item: object) => void = () => {};
    catalog.item.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    key('watched').click();
    await flushPromises();
    key('favorite').click();
    await flushPromises();
    answer(media('show', 'series', { user: { played: true, favorite: false } }));
    await flushPromises();
    expect(key('favorite').getAttribute('aria-pressed')).toBe('true');
    expect(key('watched').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the summary of the episode the arrows are on', async () => {
    catalog.episodes.mockImplementationOnce(async (id: string) => [1, 2].map((n) => episode(Number(id.slice(1)), n, { overview: `Story ${id}-${n}` })));
    await open('s1');
    const about = () => document.querySelector('[data-about]')?.textContent;
    expect(about()).toBeUndefined();
    await press('ArrowDown', 'ArrowDown');
    expect(about()).toContain('Story s1-1');
    expect(about()).toContain(t('tv.holdHint'));
    await press('ArrowRight');
    expect(about()).toContain('Story s1-2');
    await press('ArrowUp');
    expect(about()).toBeUndefined();
  });

  it('does not start with the specials when all is watched', async () => {
    catalog.seasons.mockResolvedValueOnce([{ ...season(3), seasonNumber: 0 }, season(1)]);
    catalog.nextEpisode.mockResolvedValueOnce(null);
    await open('show');
    expect(episodes()[0]).toBe('episode:s1e1');
  });

  it('still comes back to the episode after a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const first = await open('s1');
    await press('ArrowDown', 'ArrowDown', 'ArrowRight');
    expect(focusedKey()).toBe('episode:s1e2');
    first.wrapper.unmount();
    window.history.replaceState({ ...window.history.state, forward: '/play/s1e2' }, '');
    catalog.item.mockRejectedValueOnce(new Error('500'));
    await open('s1');
    await ok();
    await vi.waitFor(() => expect(focusedKey()).toBe('episode:s1e2'));
  });
});
