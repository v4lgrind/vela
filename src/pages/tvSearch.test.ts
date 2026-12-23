import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useDpadNavigation } from '@/composables/useDpadNavigation';
import type { SearchQuery } from '@/domain';
import { i18n } from '@/i18n';

import TvPersonPage from './TvPersonPage.vue';
import TvSearchPage from './TvSearchPage.vue';

vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => ({ isTv: true }) }));
vi.mock('@/store/offline-store', () => ({ useOfflineStore: () => ({ isFullyOnline: true }) }));
const media = (id: string, kind: string, extra: object = {}) => ({ id, kind, title: `T ${id}`, genres: [], images: {}, user: { played: false }, ...extra });
const FOUND = [media('m1', 'movie'), media('m2', 'movie'), media('s1', 'series'), media('e1', 'episode', { seriesTitle: 'Show', seasonNumber: 1, episodeNumber: 2 })];
const catalog = {
  search: vi.fn(async (_query: SearchQuery): Promise<object[]> => FOUND),
  person: vi.fn(async (): Promise<object | null> => media('ann', 'person', { title: 'Ann', overview: 'Born somewhere.' })),
  filmography: vi.fn(async () => [media('m1', 'movie'), media('s1', 'series')]),
};
vi.mock('@/composables/useBackend', () => ({ useBackend: () => ({ value: { capabilities: {}, catalog, userData: {} } }), useImageUrl: () => () => '' }));

const { t } = i18n.global;

async function open(path: string) {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/search', name: 'search', component: TvSearchPage },
      { path: '/person/:id', name: 'PersonDetail', component: TvPersonPage, props: true },
      { path: '/item/:id', name: 'ItemDetails', component: Blank },
      { path: '/play/:id', name: 'Player', component: Blank },
    ],
  });
  await router.push(path);
  const App = { template: '<router-view />', setup: () => useDpadNavigation() };
  mount(App, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  return router;
}
const input = () => document.querySelector('input')!;
async function type(text: string) {
  input().value = text;
  input().dispatchEvent(new Event('input'));
  await vi.advanceTimersByTimeAsync(400);
}
const press = async (...keys: string[]) => {
  for (const key of keys) {
    for (const kind of ['keydown', 'keyup']) document.activeElement!.dispatchEvent(new KeyboardEvent(kind, { key, bubbles: true, cancelable: true }));
    await flushPromises();
  }
};
const titles = () => [...document.querySelectorAll('h2')].map((h) => h.textContent);
const focusedKey = () => (document.activeElement as HTMLElement).dataset.focusKey;

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({ position: 1, forward: null }, '');
  document.body.innerHTML = '';
});
afterEach(() => { vi.useRealTimers(); });

describe('search on television', () => {
  it('types at once, unless it opens behind the menu', async () => {
    await open('/search');
    expect(document.activeElement).toBe(input());
    document.body.innerHTML = '<nav data-tv-menu><a href="#" id="menu">m</a></nav>';
    document.getElementById('menu')!.focus();
    await open('/search');
    expect(document.activeElement?.id).toBe('menu');
  });

  it('shows one row per kind, without asking for music, and leaves the focus in the field', async () => {
    const router = await open('/search');
    await type('t');
    expect(catalog.search.mock.lastCall![0]).toMatchObject({ term: 't', kinds: ['movie', 'series', 'episode'] });
    expect(titles()).toEqual([t('search.tabs.movies'), t('search.tabs.shows'), t('search.tabs.episodes')]);
    expect(document.activeElement).toBe(input());
    expect(router.currentRoute.value.query.q).toBe('t');
  });

  it('filters as the arrows go', async () => {
    await open('/search');
    await type('t');
    await press('ArrowDown');
    expect(focusedKey()).toBe('filter:all');
    await press('ArrowRight', 'ArrowRight');
    expect(titles()).toEqual([t('search.tabs.shows')]);
    await press('ArrowDown');
    expect(focusedKey()).toBe('result:s1');
    await press('ArrowUp');
    expect(focusedKey()).toBe('filter:series');
  });

  it('plays an episode, opens the page of anything else', async () => {
    const router = await open('/search');
    await type('t');
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined);
    document.querySelector<HTMLElement>('[data-focus-key="result:e1"]')!.click();
    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Player', params: { id: 'e1' } }));
    document.querySelector<HTMLElement>('[data-focus-key="result:s1"]')!.click();
    expect(push).toHaveBeenLastCalledWith({ name: 'ItemDetails', params: { id: 's1' } });
  });

  it('comes back to the result it was left on, however long the search takes', async () => {
    const router = await open('/search');
    await type('t');
    window.history.replaceState({ position: 1, current: '/search?q=t', forward: '/item/s1' }, '');
    document.querySelector<HTMLElement>('[data-focus-key="result:s1"]')!.focus();
    let answer: (items: object[]) => void = () => {};
    await router.push('/item/s1');
    catalog.search.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await router.push('/search?q=t');
    // Dialogs and toasts come and go there: the focus is then looked for.
    document.body.append(document.createElement('div'));
    await vi.advanceTimersByTimeAsync(500);
    expect(document.activeElement).toBe(document.body);
    answer(FOUND);
    await vi.advanceTimersByTimeAsync(10);
    expect(focusedKey()).toBe('result:s1');
  });

  it('gives the field back when the search takes too long', async () => {
    catalog.search.mockReturnValueOnce(new Promise(() => {}));
    await open('/search?q=t');
    await vi.advanceTimersByTimeAsync(3000);
    expect(document.activeElement).toBe(input());
  });

  it('ignores the answer of an older search', async () => {
    await open('/search');
    let late: (items: object[]) => void = () => {};
    catalog.search.mockReturnValueOnce(new Promise((resolve) => { late = resolve; }));
    await type('a');
    await type('ab');
    late([media('old', 'movie')]);
    await flushPromises();
    expect(document.querySelector('[data-focus-key="result:old"]')).toBeNull();
    expect(titles()).toHaveLength(3);
  });

  it('says that nothing was found, or that it failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await open('/search');
    catalog.search.mockResolvedValueOnce([]);
    await type('zz');
    expect(document.body.textContent).toContain(t('search.noResults', { query: 'zz' }));
    catalog.search.mockRejectedValueOnce(new Error('500'));
    await type('zzz');
    expect(document.body.textContent).toContain(t('search.failed'));
  });
});

describe('person on television', () => {
  it('starts on the first title', async () => {
    await open('/person/ann');
    expect(document.querySelector('h1')?.textContent).toBe('Ann');
    expect(titles()).toEqual([t('search.tabs.movies'), t('search.tabs.shows')]);
    expect(focusedKey()).toBe('title:m1');
  });

  it('offers to try again when it cannot load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    catalog.person.mockRejectedValueOnce(new Error('500'));
    await open('/person/ann');
    expect(document.activeElement?.textContent?.trim()).toBe(t('tv.retry'));
  });
});
