import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';

import SearchPage from './SearchPage.vue';

vi.mock('@/composables/useBackend', () => ({
  useBackend: () => ({ value: { catalog: { search: async () => [] } } }),
  useImageUrl: () => () => '',
}));

enableAutoUnmount(afterEach);

it('has a Cancel button, and filters that wait for a click', async () => {
  setActivePinia(createPinia());
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/search', name: 'search', component: SearchPage }] });
  await router.push('/search');
  const wrapper = mount(SearchPage, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  expect(wrapper.text()).toContain(i18n.global.t('common.cancel'));
  const movies = wrapper.findAll('[data-reka-collection-item]')[1];
  (movies.element as HTMLElement).focus();
  await flushPromises();
  expect(movies.attributes('data-state')).toBe('off');
});
