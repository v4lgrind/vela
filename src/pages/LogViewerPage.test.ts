import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';

import LogViewerPage from './LogViewerPage.vue';

const platform = vi.hoisted(() => ({ isTv: true }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));

enableAutoUnmount(afterEach);

describe('LogViewerPage', () => {
  it.each([[true, 'on'], [false, 'off']])('applies the filter the arrows reach (television: %s)', async (isTv, state) => {
    platform.isTv = isTv;
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: LogViewerPage }] });
    await router.push('/');
    const wrapper = mount(LogViewerPage, { attachTo: document.body, global: { plugins: [router, i18n] } });
    const filter = wrapper.findAll('[data-reka-collection-item]')[1];
    (filter.element as HTMLElement).focus();
    await flushPromises();
    expect(filter.attributes('data-state')).toBe(state);
  });
});
