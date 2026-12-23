import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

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

async function open() {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history: createMemoryHistory(),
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
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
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

  it('comes back to the title it was left on, watched since', async () => {
    const { wrapper, router } = await open();
    const first = () => wrapper.findAll('[data-tv-card]')[0];
    expect(first().find('[data-watched]').exists()).toBe(false);
    await first().trigger('click');
    await flushPromises();
    router.back();
    await vi.waitFor(() => expect(first().find('[data-watched]').exists()).toBe(true));
    expect(browse).toHaveBeenCalledTimes(1);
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

  it('opens the actions of a held title, except for a collection', async () => {
    const { wrapper } = await open();
    const cards = wrapper.findAll('[data-tv-card]');
    await cards[2].trigger('tv-hold');
    await flushPromises();
    expect(dialog()).toBeNull();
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
