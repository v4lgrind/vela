import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';

import { useDpadNavigation } from '@/composables/useDpadNavigation';
import { useToast } from '@/composables/useToast';
import type { MediaItem } from '@/domain';
import { i18n } from '@/i18n';

import TvHomePage from './TvHomePage.vue';

const imageUrl = vi.fn((image?: string) => (image ? `https://srv/${image}` : ''));
const backend = { capabilities: { favorites: true }, userData: { setFavorite: vi.fn() } };
vi.mock('@/composables/useBackend', () => ({ useImageUrl: () => imageUrl, useBackend: () => ({ value: backend }) }));

const home = {
  libraries: ref<unknown[]>([]), resumeItems: ref<MediaItem[]>([]), nextUpItems: ref<MediaItem[]>([]),
  latestByLibrary: ref<Record<string, MediaItem[]>>({}), loading: ref(false), latestLoading: ref(false), refreshing: ref(false),
  error: ref<string | null>(null), isRefused: ref(false), isOffline: ref(false), loadMedia: vi.fn(), markingPlayed: ref(new Set()), markPlayed: vi.fn(async () => {}),
  setFavorite: vi.fn(async () => {}),
};
vi.mock('@/composables/usePlatform', () => ({ usePlatform: () => ({ isTv: true }) }));
const session = { active: { kind: 'jellyfin', baseUrl: 'http://jf', serverName: 'Home' }, signOut: vi.fn() };
vi.mock('@/store/session-store', () => ({ useSessionStore: () => session }));
vi.mock('@/composables/useHomeData', () => ({ useHomeData: () => home }));
const markStale = vi.fn();
vi.mock('@/store/home-store', () => ({ useHomeStore: () => ({ markStale }) }));

const item = (id: string, extra: object = {}) => ({
  id, kind: 'movie', title: `Film ${id}`, overview: `About ${id}`, year: 2010, durationMs: 5_400_000, genres: [],
  images: { poster: `p${id}`, backdrop: `b${id}` }, user: { played: false }, ...extra,
}) as unknown as MediaItem;
const episode = item('ep', { kind: 'episode', title: 'Pilot', seriesTitle: 'The Show', seasonNumber: 1, episodeNumber: 2 });

let wrapper: VueWrapper;
let router: Router;
async function open() {
  const Blank = { template: '<div />' };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'libraries', component: Blank },
      { path: '/play/:id', name: 'Player', component: Blank },
      { path: '/item/:id', name: 'ItemDetails', component: Blank },
      { path: '/login', name: 'login', component: Blank },
    ],
  });
  await router.push('/');
  // As in App.vue, where the remote's keys are handled.
  const App = { components: { TvHomePage }, template: '<TvHomePage />', setup: () => useDpadNavigation() };
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await nextTick();
}
const cards = () => wrapper.findAll('[data-tv-row] [data-tv-card]');
const focusedText = () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim();

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({ position: 1, forward: null }, '');
  home.libraries.value = [{ id: 'lib', title: 'Films', kind: 'movies' }];
  home.resumeItems.value = [item('1', { user: { played: false, resumePositionMs: 2_700_000 } })];
  home.nextUpItems.value = [episode];
  home.latestByLibrary.value = { lib: [item('2'), item('3')] };
  home.loading.value = false;
  home.error.value = null;
  home.isRefused.value = false;
  home.isOffline.value = false;
});
afterEach(() => { wrapper.unmount(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('TV home', () => {
  it('asks for a new code when the server no longer accepts the account', async () => {
    await open();
    home.isRefused.value = true;
    await flushPromises();
    expect(session.signOut).toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe('/login?step=code&server=http://jf&name=Home');
  });

  it('shows one row per section and starts on the first card', async () => {
    await open();
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual([
      i18n.global.t('home.continueWatching'), i18n.global.t('home.nextUp'), i18n.global.t('home.recentlyAdded', { library: 'Films' }),
    ]);
    expect(cards()).toHaveLength(4);
    expect(document.activeElement).toBe(cards()[0].element);
  });

  it('previews the focused title, once the focus has settled', async () => {
    await open();
    const preview = () => wrapper.get('[data-tv-preview]').text();
    expect(preview()).toContain('Film 1');
    (cards()[2].element as HTMLElement).focus();
    (cards()[1].element as HTMLElement).focus();
    vi.advanceTimersByTime(200);
    await nextTick();
    expect(preview()).toContain('Film 1');
    vi.advanceTimersByTime(20);
    await nextTick();
    expect(preview()).toContain('The Show');
    expect(preview()).toContain('S1E2 · Pilot');
    expect(preview()).toContain('About ep');
  });

  it('plays from Continue watching, opens the page of a recent title', async () => {
    await open();
    const push = vi.spyOn(router, 'push');
    await cards()[0].trigger('click');
    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Player', query: { startMs: '2700000' } }));
    await cards()[2].trigger('click');
    expect(push).toHaveBeenLastCalledWith({ name: 'ItemDetails', params: { id: '2' } });
  });

  it('gives the same title a different focus key in each row', async () => {
    home.latestByLibrary.value = { lib: [item('1')] };
    await open();
    const keys = cards().map((card) => card.attributes('data-focus-key'));
    expect(new Set(keys).size).toBe(keys.length);
  });

  describe('actions on a held card', () => {
    const labels = () => [...document.querySelectorAll('[role="dialog"] [data-tv-button]')].map((b) => b.textContent!.trim());
    const choose = async (label: string) => {
      [...document.querySelectorAll<HTMLElement>('[role="dialog"] [data-tv-button]')].find((b) => b.textContent!.trim() === label)!.click();
      await flushPromises();
    };
    const hold = async (index: number) => { await cards()[index].trigger('tv-hold'); await flushPromises(); };
    const { t } = i18n.global;

    it('offers what fits the item', async () => {
      home.latestByLibrary.value = { lib: [item('2', { kind: 'series', user: { played: true, favorite: true } })] };
      await open();
      await hold(0);
      expect(labels()).toEqual([t('tv.details'), t('detail.fromStart'), t('common.markWatched'), t('audio.favoriteAdd')]);
      await choose(t('tv.details'));
      expect(router.currentRoute.value.fullPath).toBe('/item/1');
      await hold(2);
      expect(labels()).toEqual([t('tv.details'), t('common.markUnwatched'), t('audio.favoriteRemove')]);
    });

    it('hides favorites when the server has none', async () => {
      backend.capabilities.favorites = false;
      await open();
      await hold(0);
      expect(labels()).toHaveLength(3);
      expect(labels()).not.toContain(t('audio.favoriteAdd'));
      backend.capabilities.favorites = true;
    });

    it('hides what needs the server when offline', async () => {
      home.isOffline.value = true;
      await open();
      await hold(0);
      expect(labels()).toEqual([t('tv.details'), t('detail.fromStart')]);
    });

    it('goes to the next card when the title marked as watched leaves the row', async () => {
      home.resumeItems.value = [item('1'), item('4')];
      home.markPlayed.mockImplementationOnce(async () => { home.resumeItems.value = home.resumeItems.value.slice(1); });
      await open();
      await hold(0);
      await choose(t('common.markWatched'));
      await vi.runAllTimersAsync();
      expect(document.activeElement).toBe(cards()[0].element);
      expect(focusedText()).toContain('Film 4');
      // The next episode to watch comes from the server.
      expect(home.loadMedia).toHaveBeenCalled();
    });

    it('plays from the start, marks as watched, adds to favorites', async () => {
      await open();
      const push = vi.spyOn(router, 'push');
      await hold(0);
      await choose(t('detail.fromStart'));
      expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Player', query: { startMs: '0' } }));
      await hold(0);
      await choose(t('common.markWatched'));
      expect(home.markPlayed).toHaveBeenCalledWith(home.resumeItems.value[0], true);
      await hold(0);
      await choose(t('audio.favoriteAdd'));
      expect(home.setFavorite).toHaveBeenCalledWith(home.resumeItems.value[0], true);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });

    it('says when the server refuses', async () => {
      home.setFavorite.mockRejectedValueOnce(new Error('500'));
      await open();
      await hold(0);
      await choose(t('audio.favoriteAdd'));
      expect(useToast().toasts.value.map((toast) => toast.message)).toContain(t('audio.favoriteFailed'));
    });
  });

  it('offers to retry after an error', async () => {
    home.resumeItems.value = []; home.nextUpItems.value = []; home.latestByLibrary.value = {};
    home.error.value = 'Broken';
    await open();
    expect(wrapper.text()).toContain('Broken');
    expect(focusedText()).toBe(i18n.global.t('tv.retry'));
    await wrapper.get('[data-tv-button]').trigger('click');
    expect(home.loadMedia).toHaveBeenCalledWith(true);
  });

  it('keeps a skeleton while loading, then puts the focus on the first card', async () => {
    const resume = home.resumeItems.value;
    home.resumeItems.value = []; home.nextUpItems.value = []; home.latestByLibrary.value = {};
    home.loading.value = true;
    await open();
    expect(wrapper.find('[role="status"]').exists()).toBe(true);
    home.resumeItems.value = resume;
    home.loading.value = false;
    await nextTick();
    expect(document.activeElement).toBe(cards()[0].element);
  });

  it('says so when it opens without a connection, instead of loading for ever', async () => {
    home.resumeItems.value = []; home.nextUpItems.value = []; home.latestByLibrary.value = {};
    home.loading.value = true;
    home.isOffline.value = true;
    await open();
    expect(wrapper.text()).toContain(i18n.global.t('tv.offline'));
    expect(focusedText()).toBe(i18n.global.t('tv.retry'));
  });

  it('says so when there is nothing to watch or no connection', async () => {
    home.resumeItems.value = []; home.nextUpItems.value = []; home.latestByLibrary.value = {};
    await open();
    expect(wrapper.text()).toContain(i18n.global.t('tv.emptyHome'));
    home.isOffline.value = true;
    await nextTick();
    expect(wrapper.text()).toContain(i18n.global.t('tv.offline'));
  });

  it('refreshes at each opening: a title may have been watched elsewhere in the app', async () => {
    await open();
    expect(markStale).toHaveBeenCalledOnce();
  });

  it('refreshes when the app comes back to the screen', async () => {
    await open();
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(markStale).toHaveBeenCalled();
    expect(home.loadMedia).toHaveBeenCalled();
  });
});
