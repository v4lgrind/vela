import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';
import type { Library } from '@/domain';

import DesktopSidebar from './DesktopSidebar.vue';

const libs = reactive({ libraries: [] as Library[] });
vi.mock('@/store/libraries-store', () => ({ useLibrariesStore: () => libs }));

const FILMS = { id: 'lib1', title: 'Films', kind: 'movies' } as Library;
const MUSIC = { id: 'lib2', title: 'Musique', kind: 'music' } as Library;

function stubWidth(width: number) {
  vi.stubGlobal('matchMedia', vi.fn((q: string) => ({
    matches: width >= Number(/(\d+)px/.exec(q)?.[1] ?? 0), addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
}

async function mountAt(path: string) {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...['libraries', 'libraryList', 'search', 'offline', 'settings'].map((name) => ({ path: `/${name}`, name, component: Blank })),
      { path: '/libraryItem/:name/:id', name: 'libraryItem', component: Blank },
    ],
  });
  router.push(path);
  await router.isReady();
  const wrapper = mount(DesktopSidebar, { attachTo: document.body, global: { plugins: [router, i18n] } });
  return { wrapper, router };
}

beforeEach(() => {
  setActivePinia(createPinia());
  libs.libraries = [FILMS, MUSIC];
  stubWidth(1600);
});
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('DesktopSidebar', () => {
  it('lists the four sections then one link per library', async () => {
    const { wrapper } = await mountAt('/libraries');
    const links = wrapper.findAll('a');
    expect(links).toHaveLength(6);
    expect(links[0].text()).toContain(i18n.global.t('nav.home'));
    expect(links[4].text()).toContain('Films');
    expect(links[4].attributes('href')).toBe('/libraryItem/Films/lib1');
  });

  it('sorts the libraries alphabetically, ignoring case and accents', async () => {
    libs.libraries = [
      MUSIC, { id: 'l3', title: 'anime', kind: 'shows' } as Library, FILMS,
      { id: 'l4', title: 'Émissions', kind: 'shows' } as Library, { id: 'l5', title: 'Collections', kind: 'other' } as Library,
    ];
    const { wrapper } = await mountAt('/libraries');
    expect(wrapper.findAll('a').slice(4).map((a) => a.text())).toEqual(['anime', 'Collections', 'Émissions', 'Films', 'Musique']);
  });

  it('highlights only the open library inside a library grid', async () => {
    const { wrapper } = await mountAt('/libraryItem/Films/lib1');
    const current = wrapper.findAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].text()).toContain('Films');
  });

  it('highlights nothing inside a collection, which opens as a library grid too', async () => {
    const { wrapper } = await mountAt('/libraryItem/Saga/collection1');
    expect(wrapper.findAll('[aria-current="page"]')).toHaveLength(0);
  });

  it('highlights the section on a section page', async () => {
    const { wrapper } = await mountAt('/settings');
    const current = wrapper.findAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].text()).toContain(i18n.global.t('nav.settings'));
  });

  it('shows the libraries group title when there are libraries', async () => {
    const { wrapper } = await mountAt('/libraries');
    expect(wrapper.text()).toContain(i18n.global.t('desktop.myLibraries'));
  });

  it('hides the libraries group when there are none', async () => {
    libs.libraries = [];
    const { wrapper } = await mountAt('/libraries');
    expect(wrapper.text()).not.toContain(i18n.global.t('desktop.myLibraries'));
  });

  it('searches on Enter', async () => {
    const { wrapper, router } = await mountAt('/libraries');
    const input = wrapper.get('input[type="search"]');
    await input.setValue('dune');
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('search');
    expect(router.currentRoute.value.query.q).toBe('dune');
  });

  it('focuses the search field on Ctrl+K and Meta+K', async () => {
    const { wrapper } = await mountAt('/libraries');
    const input = wrapper.get('input[type="search"]').element;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    expect(document.activeElement).toBe(input);
    (input as HTMLInputElement).blur();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
    expect(document.activeElement).toBe(input);
  });

  it('ignores Ctrl+K while a modal dialog is open (full-screen player, sheets)', async () => {
    const { wrapper, router } = await mountAt('/libraries');
    const push = vi.spyOn(router, 'push');
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.appendChild(dialog);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    expect(document.activeElement).not.toBe(wrapper.get('input[type="search"]').element);
    expect(push).not.toHaveBeenCalled();
    dialog.remove();
    wrapper.unmount();
  });

  it('collapse button switches to icons and back', async () => {
    const { wrapper } = await mountAt('/libraries');
    await wrapper.get('[data-sidebar-toggle]').trigger('click');
    expect(wrapper.find('input[type="search"]').exists()).toBe(false);
    expect(wrapper.find('a').text()).toBe('');
    expect(wrapper.find('a').attributes('title')).toBe(i18n.global.t('nav.home'));
    await wrapper.get('[data-sidebar-toggle]').trigger('click');
    expect(wrapper.find('input[type="search"]').exists()).toBe(true);
  });
});
