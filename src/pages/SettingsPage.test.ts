import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';

import SettingsPage from './SettingsPage.vue';

enableAutoUnmount(afterEach);
beforeEach(() => setActivePinia(createPinia()));

describe('SettingsPage', () => {
  it('has the music options, and not the television ones', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: SettingsPage }, { path: '/login', name: 'login', component: SettingsPage }] });
    await router.push('/');
    const text = mount(SettingsPage, { global: { plugins: [router, i18n] } }).text();
    expect(text).toContain(i18n.global.t('settings.maxResolution'));
    expect(text).toContain(i18n.global.t('settings.musicQuality'));
    expect(text).not.toContain(i18n.global.t('settings.autoplayNextEpisode'));
  });
});
