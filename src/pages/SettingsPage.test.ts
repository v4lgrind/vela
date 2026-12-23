import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';

import SettingsPage from './SettingsPage.vue';

const platform = vi.hoisted(() => ({ isTv: true }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));

enableAutoUnmount(afterEach);
beforeEach(() => setActivePinia(createPinia()));

describe('SettingsPage', () => {
  it.each([[true, false], [false, true]])('has no music option on television, but the next episode one (television: %s)', async (isTv, shown) => {
    platform.isTv = isTv;
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: SettingsPage }, { path: '/login', name: 'login', component: SettingsPage }] });
    await router.push('/');
    const text = mount(SettingsPage, { global: { plugins: [router, i18n] } }).text();
    expect(text).toContain(i18n.global.t('settings.maxResolution'));
    expect(text.includes(i18n.global.t('settings.musicQuality'))).toBe(shown);
    expect(text.includes(i18n.global.t('settings.loudnessLeveling'))).toBe(shown);
    expect(text.includes(i18n.global.t('settings.autoplayNextEpisode'))).toBe(isTv);
  });
});
