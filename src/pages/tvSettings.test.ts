import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';
import { useAppUpdateStore } from '@/store/app-update-store';
import { usePreferencesStore } from '@/store/preferences-store';
import { useSessionStore } from '@/store/session-store';

import TvSettingsPage from './TvSettingsPage.vue';

const locale = vi.hoisted(() => ({ getChoice: vi.fn(async () => ({ locale: 'fr-FR' })), setChoice: vi.fn(async () => undefined) }));
vi.mock('@/plugins/AppLocalePlugin', () => ({ AppLocale: locale }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => ({ isTv: true, isAndroid: true }) }));

const { t } = i18n.global;
async function open() {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: TvSettingsPage }, { path: '/login', name: 'login', component: Blank }, { path: '/logs', name: 'logs', component: Blank }],
  });
  await router.push('/');
  mount(TvSettingsPage, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  return router;
}
const line = (key: string) => document.querySelector<HTMLElement>(`[data-focus-key="${key}"]`)!;
const text = (key: string) => line(key).textContent!;
async function choose(key: string, label: string) {
  line(key).click();
  await flushPromises();
  [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find((b) => b.textContent!.trim() === label)!.click();
  await flushPromises();
}

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  Element.prototype.scrollIntoView = vi.fn();
  document.body.innerHTML = '';
  useSessionStore().$patch({
    connections: [{ serverId: 's', kind: 'jellyfin', serverName: 'Home', user: { id: 'u', name: 'Sam' }, baseUrl: 'http://x', candidateUrls: [], tokenKey: 'u', deviceId: 'd' }],
    activeKey: 'u', token: 'tok',
  });
});

describe('settings on television', () => {
  it('picks a value in a list and keeps it as the player expects it', async () => {
    await open();
    await choose('resolution', '1080p');
    await choose('subtitleSize', t('settings.size.large'));
    await choose('audio', t('settings.lang.fra'));
    expect(usePreferencesStore()).toMatchObject({ preferredBitrate: 20_000_000, subtitleSize: 1.25, preferredAudioLanguage: 'fra' });
    expect(text('resolution')).toContain('1080p');
    expect(text('audio')).toContain(t('settings.lang.fra'));
  });

  it('shows a subtitle size picked in the player', async () => {
    usePreferencesStore().subtitleSize = 1.75;
    await open();
    expect(text('subtitleSize')).toContain('175 %');
  });

  it('gives the language of Vela to Android, and gives it back to the television', async () => {
    await open();
    expect(text('appLanguage')).toContain('Français');
    await choose('appLanguage', t('tv.settings.sameAsTv'));
    expect(locale.setChoice).toHaveBeenCalledWith({ locale: '' });
    expect(text('appLanguage')).toContain(t('tv.settings.sameAsTv'));
  });

  it('turns the next episode on and off with OK', async () => {
    await open();
    line('nextEpisode').click();
    await flushPromises();
    expect(usePreferencesStore().autoplayNextEpisode).toBe(false);
    expect(text('nextEpisode')).toContain(t('tv.settings.off'));
  });

  it('explains the line under the focus, with a preview of the subtitles', async () => {
    await open();
    line('account').focus();
    await flushPromises();
    expect(document.querySelector('aside')!.textContent).toContain(t('tv.settings.accountHelp', { server: 'Home' }));
    line('subtitleSize').focus();
    await flushPromises();
    expect(document.querySelector('aside')!.textContent).toContain(t('tv.settings.subtitleSample'));
  });

  it('looks for an update, or shows again the one put off', async () => {
    const updates = useAppUpdateStore();
    const check = vi.spyOn(updates, 'checkForUpdate').mockResolvedValue();
    await open();
    line('update').click();
    expect(check).toHaveBeenCalledWith({ force: true });
    updates.$patch({ update: { version: '9.0.0' } as never, status: 'available', dismissedVersion: '9.0.0' });
    await flushPromises();
    expect(updates.shouldPrompt).toBe(false);
    line('update').click();
    expect(updates.shouldPrompt).toBe(true);
  });

  it('leads to the accounts, and signs out without forgetting the account', async () => {
    const router = await open();
    line('account').click();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/login?switch=server');
    await router.push('/');
    line('signOut').click();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/login');
    expect(useSessionStore()).toMatchObject({ isAuthenticated: false, connections: [{ tokenKey: 'u' }] });
  });
});
