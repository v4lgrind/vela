import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { createMemoryHistory, createRouter, createWebHashHistory } from 'vue-router';

import { menuMoved } from '@/composables/useTvMenuFollow';
import type { Library } from '@/domain';
import { i18n } from '@/i18n';
import { menuEntry } from '@/utils/tvFocus';

import TvSidebar from './TvSidebar.vue';

const libs = reactive({ libraries: [] as Library[] });
vi.mock('@/store/libraries-store', () => ({ useLibrariesStore: () => libs }));
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ active: { user: { name: 'salon' } } }) }));

const library = (id: string, title: string, kind: string) => ({ id, title, kind }) as Library;

async function mountAt(path: string, history = createMemoryHistory()) {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history,
    routes: [
      ...['libraries', 'libraryList', 'search', 'settings'].map((name) => ({ path: `/${name}`, name, component: Blank })),
      { path: '/libraryItem/:name/:id', name: 'libraryItem', component: Blank },
      { path: '/item/:id', name: 'ItemDetails', component: Blank },
    ],
  });
  router.push(path);
  await router.isReady();
  return mount(TvSidebar, { global: { plugins: [router, i18n] } });
}

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  libs.libraries = [library('l3', 'Séries', 'shows'), library('l2', 'Musique', 'music'), library('l1', 'Films', 'movies')];
});

describe('TvSidebar', () => {
  it('lists search, home, the video libraries and settings', async () => {
    const wrapper = await mountAt('/libraries');
    const { t } = i18n.global;
    expect(wrapper.findAll('a').map((a) => a.text())).toEqual([t('nav.search'), t('nav.home'), 'Films', 'Séries', t('nav.settings')]);
  });

  it('marks one entry as current: the section, or the open library', async () => {
    const home = await mountAt('/libraries');
    expect(home.findAll('[aria-current="page"]').map((a) => a.text())).toEqual([i18n.global.t('nav.home')]);
    const films = await mountAt('/libraryItem/Films/l1');
    expect(films.findAll('[aria-current="page"]').map((a) => a.text())).toEqual(['Films']);
  });

  it('keeps the library current on the pages opened from it, also after Back, and opens on it', async () => {
    window.history.replaceState(null, '');
    // The real history: what a page remembers is on its own entry.
    const wrapper = await mountAt('/libraryItem/Films/l1', createWebHashHistory());
    document.body.append(wrapper.element.parentElement ?? wrapper.element);
    const router = wrapper.vm.$router;
    const current = () => wrapper.findAll('[aria-current="page"]').map((a) => a.text());
    const go = async (path: string) => { await router.push(path); await flushPromises(); };
    const back = async () => {
      await new Promise<void>((resolve) => { const stop = router.afterEach(() => { stop(); resolve(); }); router.back(); });
      await flushPromises();
    };
    await go('/item/sintel');
    expect(current()).toEqual(['Films']);
    expect(menuEntry()?.textContent).toContain('Films');
    await go('/libraryItem/Saga/c9');
    expect(current()).toEqual(['Films']);
    await go('/libraryItem/Series/l3');
    await go('/item/show');
    expect(current()).toEqual(['Séries']);
    await back();
    await back();
    await back();
    expect(router.currentRoute.value.path).toBe('/item/sintel');
    expect(current()).toEqual(['Films']);
    await go('/libraries');
    await go('/item/sintel');
    expect(current()).toEqual([i18n.global.t('nav.home')]);
    document.body.innerHTML = '';
  });

  it('closes once an entry is chosen, back on the card in use when there is one', async () => {
    const wrapper = await mountAt('/libraries');
    document.body.append(wrapper.element.parentElement ?? wrapper.element);
    const home = wrapper.findAll('a')[1];
    (home.element as HTMLElement).focus();
    await home.trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(document.body);

    document.body.insertAdjacentHTML('beforeend', '<div data-tv-row><button id="card">c</button></div>');
    (home.element as HTMLElement).focus();
    await home.trigger('click');
    await flushPromises();
    expect(document.activeElement?.id).toBe('card');
    document.body.innerHTML = '';
  });

  describe('shows the page of the entry the arrows stop on', () => {
    async function open(path: string) {
      const wrapper = await mountAt(path);
      document.body.append(wrapper.element);
      vi.useFakeTimers();
      const links = wrapper.findAll('a').map((a) => a.element as HTMLElement);
      const router = wrapper.vm.$router;
      const wait = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); };
      return { wrapper, links, router, wait, path: () => router.currentRoute.value.path };
    }
    afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

    it('once it stays there, and keeps the menu open', async () => {
      const { links, wait, path } = await open('/libraries');
      links[1].focus();
      await wait(1000);
      expect(path()).toBe('/libraries');
      links[2].focus();
      await wait(100);
      links[3].focus();
      await wait(250);
      expect(path()).toBe('/libraries');
      await wait(200);
      expect(path()).toBe('/libraryItem/S%C3%A9ries/l3');
      expect(document.activeElement).toBe(links[3]);
    });

    it('but not the entry the menu opens on', async () => {
      const { links, wait, path } = await open('/libraryItem/Films/l1');
      links[0].focus();
      await wait(1000);
      expect(path()).toBe('/libraryItem/Films/l1');
    });

    it('nor once the menu is left', async () => {
      const { links, wait, path } = await open('/libraries');
      links[1].focus();
      links[2].focus();
      links[2].blur();
      await wait(1000);
      expect(path()).toBe('/libraries');
    });

    it('and Back returns where the menu was opened, not to each entry', async () => {
      const { links, router, wait, path } = await open('/libraries');
      links[1].focus();
      for (const link of [links[2], links[3], links[4]]) { link.focus(); await wait(400); }
      expect(path()).toBe('/settings');
      router.back();
      await wait(10);
      expect(path()).toBe('/libraries');
    });

    /** Pages opened so far, the current one last. */
    async function trail(router: { back(): void }, wait: (ms: number) => Promise<void>, path: () => string) {
      const seen = [path()];
      for (;;) {
        router.back();
        await wait(10);
        if (path() === seen[0]) return seen;
        seen.unshift(path());
      }
    }
    const FILMS = '/libraryItem/Films/l1';
    const SERIES = '/libraryItem/S%C3%A9ries/l3';
    const card = () => {
      document.body.insertAdjacentHTML('beforeend', '<div data-tv-row><button id="card">c</button></div>');
      return document.getElementById('card')!;
    };

    it('keeps the page it was left on when the menu is opened again', async () => {
      const { links, router, wait, path } = await open('/libraries');
      const content = card();
      links[1].focus();
      links[2].focus();
      await wait(400);
      content.focus();
      links[2].focus();
      links[3].focus();
      await wait(400);
      expect(await trail(router, wait, path)).toEqual(['/libraries', FILMS, SERIES]);
    });

    it('goes back to the page the menu was opened on instead of opening it twice', async () => {
      const { links, router, wait, path } = await open('/libraries');
      const push = vi.spyOn(router, 'push');
      links[1].focus();
      links[2].focus();
      await wait(400);
      expect(menuMoved()).toBe(true);
      links[1].focus();
      await wait(400);
      expect(path()).toBe('/libraries');
      expect(menuMoved()).toBe(false);
      expect(push).toHaveBeenCalledTimes(1);
      links[2].focus();
      await wait(400);
      expect(await trail(router, wait, path)).toEqual(['/libraries', FILMS]);
    });

    it('opens at once the entry left with Right or OK, in place of the one it followed', async () => {
      const { links, router, wait, path } = await open('/libraries');
      const content = card();
      links[1].focus();
      links[2].focus();
      await wait(400);
      links[3].focus();
      content.focus();
      await wait(0);
      expect(path()).toBe(SERIES);
      links[3].focus();
      links[2].focus();
      links[2].click();
      await wait(0);
      expect(path()).toBe(FILMS);
      expect(document.activeElement).toBe(content);
      expect(await trail(router, wait, path)).toEqual(['/libraries', SERIES, FILMS]);
    });

    it('replaces the page it followed when OK comes before the delay', async () => {
      const { links, router, wait, path } = await open('/libraries');
      links[1].focus();
      links[2].focus();
      await wait(400);
      links[3].focus();
      links[3].click();
      await wait(0);
      expect(await trail(router, wait, path)).toEqual(['/libraries', SERIES]);
    });

    it('keeps the search in progress', async () => {
      const { links, router, wait } = await open('/search?q=dune');
      links[0].focus();
      links[1].focus();
      links[0].focus();
      await wait(400);
      expect(router.currentRoute.value.fullPath).toBe('/search?q=dune');
      links[0].click();
      await wait(0);
      expect(router.currentRoute.value.fullPath).toBe('/search?q=dune');
    });

    /** Settings takes a while to load, as on the first opening on a slow box. */
    function slowSettings(router: { addRoute(route: object): unknown }) {
      const load = () => new Promise((resolve) => { setTimeout(() => resolve({ template: '<div />' }), 1000); });
      router.addRoute({ path: '/settings', name: 'settings', component: load });
    }

    it('opens nothing after Back, even when a page was still loading', async () => {
      const { links, router, wait, path } = await open(FILMS);
      await router.push(SERIES);
      slowSettings(router);
      links[3].focus();
      links[4].focus();
      await wait(400);
      links[1].focus();
      await wait(400);
      links[1].blur();
      router.back();
      await wait(2000);
      expect(path()).toBe(FILMS);
    });

    it('opens only the last entry when the previous ones are still loading', async () => {
      const { links, router, wait, path } = await open('/libraries');
      slowSettings(router);
      const replace = vi.spyOn(router, 'replace');
      links[1].focus();
      for (const link of [links[4], links[0], links[2]]) { link.focus(); await wait(310); }
      await wait(2000);
      expect(path()).toBe(FILMS);
      expect(replace).toHaveBeenCalledTimes(1);
    });

    it('does not take an open dialog for the end of the visit', async () => {
      const { links, router, wait, path } = await open('/libraries');
      document.body.insertAdjacentHTML('beforeend', '<div role="dialog"><button id="later">Later</button></div>');
      links[1].focus();
      links[2].focus();
      await wait(400);
      links[3].focus();
      document.getElementById('later')!.focus();
      await wait(1000);
      expect(path()).toBe(FILMS);
      links[2].focus();
      links[3].focus();
      await wait(400);
      expect(await trail(router, wait, path)).toEqual(['/libraries', SERIES]);
    });

    it('stays where it is when a page cannot be loaded, and still follows the next entry', async () => {
      const { links, router, wait, path } = await open('/libraries');
      router.addRoute({ path: '/settings', name: 'settings', component: () => Promise.reject(new Error('offline')) });
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      links[1].focus();
      links[4].focus();
      await wait(400);
      expect(path()).toBe('/libraries');
      expect(menuMoved()).toBe(false);
      links[3].focus();
      await wait(400);
      expect(path()).toBe(SERIES);
    });
  });

  it('is the menu of the remote navigation', async () => {
    const wrapper = await mountAt('/libraries');
    expect(wrapper.get('nav').attributes()).toHaveProperty('data-tv-menu');
  });
});
