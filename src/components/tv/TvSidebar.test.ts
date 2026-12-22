import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Library } from '@/domain';
import { i18n } from '@/i18n';

import TvSidebar from './TvSidebar.vue';

const libs = reactive({ libraries: [] as Library[] });
vi.mock('@/store/libraries-store', () => ({ useLibrariesStore: () => libs }));
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ active: { user: { name: 'salon' } } }) }));

const library = (id: string, title: string, kind: string) => ({ id, title, kind }) as Library;

async function mountAt(path: string) {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...['libraries', 'libraryList', 'search', 'settings'].map((name) => ({ path: `/${name}`, name, component: Blank })),
      { path: '/libraryItem/:name/:id', name: 'libraryItem', component: Blank },
    ],
  });
  router.push(path);
  await router.isReady();
  return mount(TvSidebar, { global: { plugins: [router, i18n] } });
}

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

  it('closes once an entry is chosen, back on the card in use when there is one', async () => {
    const wrapper = await mountAt('/libraries');
    document.body.append(wrapper.element.parentElement ?? wrapper.element);
    const home = wrapper.findAll('a')[1];
    (home.element as HTMLElement).focus();
    await home.trigger('click');
    expect(document.activeElement).toBe(document.body);

    document.body.insertAdjacentHTML('beforeend', '<div data-tv-row><button id="card">c</button></div>');
    (home.element as HTMLElement).focus();
    await home.trigger('click');
    expect(document.activeElement?.id).toBe('card');
    document.body.innerHTML = '';
  });

  it('is the menu of the remote navigation', async () => {
    const wrapper = await mountAt('/libraries');
    expect(wrapper.get('nav').attributes()).toHaveProperty('data-tv-menu');
  });
});
