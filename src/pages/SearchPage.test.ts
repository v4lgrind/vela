import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';

import SearchPage from './SearchPage.vue';

const platform = vi.hoisted(() => ({ isTv: true }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));
vi.mock('@/composables/useBackend', () => ({
  useBackend: () => ({ value: { catalog: { search: async () => [] } } }),
  useImageUrl: () => () => '',
}));

async function open() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/search', name: 'search', component: SearchPage }] });
  await router.push('/search');
  const wrapper = mount(SearchPage, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  return wrapper;
}

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  platform.isTv = true;
  document.body.innerHTML = '';
});

describe('SearchPage on television', () => {
  it('types at once, unless it opens behind the menu', async () => {
    await open();
    expect(document.activeElement?.matches('input')).toBe(true);
    document.body.innerHTML = '<nav data-tv-menu><a href="#" id="menu">m</a></nav>';
    document.getElementById('menu')!.focus();
    await open();
    expect(document.activeElement?.id).toBe('menu');
  });

  it.each([[true, false], [false, true]])('has a Cancel button only without a remote (television: %s)', async (isTv, shown) => {
    platform.isTv = isTv;
    expect((await open()).text().includes(i18n.global.t('common.cancel'))).toBe(shown);
  });

  it.each([[true, 'on'], [false, 'off']])('applies the filter the arrows reach (television: %s)', async (isTv, state) => {
    platform.isTv = isTv;
    const wrapper = await open();
    const movies = wrapper.findAll('[data-reka-collection-item]')[1];
    (movies.element as HTMLElement).focus();
    await flushPromises();
    expect(movies.attributes('data-state')).toBe(state);
  });
});
