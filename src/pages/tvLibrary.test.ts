import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, createWebHashHistory } from 'vue-router';

import { useDpadNavigation } from '@/composables/useDpadNavigation';
import type { LibraryQuery } from '@/domain';
import { i18n } from '@/i18n';

import LibraryItemsPage from './LibraryItemsPage.vue';

const platform = vi.hoisted(() => ({ isTv: true }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));
const film = (id: string, extra: object = {}) => ({ id, kind: 'movie', title: `Film ${id}`, genres: [], images: {}, user: { played: false, favorite: false }, ...extra });
const browse = vi.fn(async (_id: string, _query: LibraryQuery) => ({ items: [film('1'), film('2', { user: { played: true } }), film('3', { kind: 'collection' })], total: 3 }));
const backend = {
  capabilities: { favorites: true },
  catalog: { browse, item: async (id: string) => film(id, { user: { played: true } }), genres: async () => ['Drama', 'Comedy'], libraries: async () => [] },
  userData: { setPlayed: vi.fn(async () => {}), setFavorite: vi.fn(async () => {}) },
};
vi.mock('@/composables/useBackend', () => ({ useBackend: () => ({ value: backend }), useImageUrl: () => () => '' }));
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend, activeKey: 'a' }) }));
vi.mock('@/store/offline-store', () => ({ useOfflineStore: () => ({ isFullyOnline: true, downloads: [], isItemDownloaded: () => false }) }));

const { t } = i18n.global;
let showSentinel = () => {};

async function open(history = createMemoryHistory()) {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history,
    routes: [
      { path: '/libraryItem/:name/:id', name: 'libraryItem', component: Blank },
      { path: '/item/:id', name: 'ItemDetails', component: Blank },
    ],
  });
  await router.push('/libraryItem/Films/l1');
  const App = { components: { LibraryItemsPage }, template: '<keep-alive><LibraryItemsPage v-if="$route.name === \'libraryItem\'" /></keep-alive>', setup: () => useDpadNavigation() };
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  return { wrapper, router };
}
const button = (label: string) => [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent!.replace(/\s+/g, ' ').trim().startsWith(label))!;
const press = async (el: HTMLElement) => { el.click(); await flushPromises(); };
const dialog = () => document.querySelector('[role="dialog"][data-state="open"]');
const lastQuery = () => browse.mock.lastCall![1];

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  sessionStorage.clear();
  platform.isTv = true;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(seen: (entries: object[]) => void, options?: { rootMargin?: string }) {
      // Posters have theirs too.
      if (options?.rootMargin === '800px') showSentinel = () => seen([{ isIntersecting: true }]);
    }
    observe() {} unobserve() {} disconnect() {}
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({ position: 1, forward: null }, '');
  document.body.innerHTML = '';
});

describe('library on television', () => {
  it('starts on the first poster; OK opens it', async () => {
    const { wrapper, router } = await open();
    const cards = wrapper.findAll('[data-tv-card]');
    expect(cards.map((card) => card.text())).toEqual(['Film 1', 'Film 2', 'Film 3']);
    expect(document.activeElement).toBe(cards[0].element);
    expect(cards.map((card) => card.find('[data-watched]').exists())).toEqual([false, true, false]);
    await cards[1].trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/item/2');
  });

  it.each(['OK', 'its actions'])('comes back to the title it was left on with %s, past the first page, watched since', async (way) => {
    const page = (from: number) => ({ items: Array.from({ length: 50 }, (_, i) => film(String(from + i))), total: 100 });
    browse.mockResolvedValueOnce(page(1)).mockResolvedValueOnce(page(51));
    window.history.replaceState(null, '');
    const { wrapper, router } = await open(createWebHashHistory());
    showSentinel();
    await flushPromises();
    const card = () => wrapper.findAll('[data-tv-card]')[69];
    expect(card().text()).toBe('Film 70');
    (card().element as HTMLElement).focus();
    await card().trigger(way === 'OK' ? 'click' : 'tv-hold');
    await flushPromises();
    if (way !== 'OK') await press(button(t('tv.details')));
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/item/70'));
    router.back();
    await vi.waitFor(() => expect(card().find('[data-watched]').exists()).toBe(true));
    await vi.waitFor(() => expect(document.activeElement).toBe(card().element));
    expect(browse).toHaveBeenCalledTimes(2);
  });

  it('keeps the title of the list that is closing', async () => {
    await open();
    await press(button(t('library.genres')));
    const genres = dialog()!;
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(genres.textContent).toContain('Drama');
    expect(dialog()).toBeNull();
  });

  it('sorts from a list that opens on the sort in use and closes on a choice', async () => {
    await open();
    await press(button(t('library.sortLabel')));
    expect(dialog()?.textContent).toContain(t('library.sortBy'));
    expect(document.activeElement?.textContent?.trim()).toBe(t('library.sort.name'));
    await press(button(t('library.sort.dateAdded')));
    expect(dialog()).toBeNull();
    expect(lastQuery().sort).toEqual({ by: 'dateAdded', order: 'asc' });
    await press(button(t('library.sortLabel')));
    await press(button(t('library.descending')));
    expect(lastQuery().sort).toEqual({ by: 'dateAdded', order: 'desc' });
  });

  it('picks several genres without leaving their list', async () => {
    await open();
    await press(button(t('library.genres')));
    await press(button('Drama'));
    await press(button('Comedy'));
    expect(dialog()).not.toBeNull();
    expect(lastQuery().filter.genres).toEqual(['Drama', 'Comedy']);
  });

  it('filters the unwatched and the favorites', async () => {
    await open();
    await press(button(t('library.unwatched')));
    await press(button(t('library.favorites')));
    expect(lastQuery().filter).toMatchObject({ unplayed: true, favorites: true });
    expect(button(t('library.unwatched')).getAttribute('aria-pressed')).toBe('true');
  });

  it('opens the actions of a held title', async () => {
    const { wrapper } = await open();
    const cards = wrapper.findAll('[data-tv-card]');
    await cards[0].trigger('tv-hold');
    await flushPromises();
    await press(button(t('common.markWatched')));
    expect(backend.userData.setPlayed).toHaveBeenCalledWith('1', true);
    expect(cards[0].find('[data-watched]').exists()).toBe(true);
  });

  it('holds OK in the list view too', async () => {
    const { wrapper } = await open();
    await press(document.querySelector<HTMLElement>(`[aria-label="${t('library.view.list')}"]`)!);
    const line = wrapper.get('[data-tv-line]').element as HTMLElement;
    line.focus();
    for (let i = 0; i < 2; i++) line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await flushPromises();
    expect(dialog()?.textContent).toContain('Film 1');
  });

  it('leaves phones as they were', async () => {
    platform.isTv = false;
    const { wrapper } = await open();
    expect(wrapper.find('[data-tv-card]').exists()).toBe(false);
    expect(wrapper.find(`[aria-label="${t('library.sortAndFilter')}"]`).exists()).toBe(true);
  });
});
