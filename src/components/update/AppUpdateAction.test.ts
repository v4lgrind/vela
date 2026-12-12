import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { i18n, setLocale } from '@/i18n';
import { useAppUpdateStore } from '@/store/app-update-store';

import AppUpdateAction from './AppUpdateAction.vue';

vi.mock('@/composables/usePlatform', () => ({
  usePlatform: () => ({ isAndroid: false, isDesktop: true, platform: 'linux' }),
}));

const update = { version: '1.7.0', versionCode: 1_070_000, size: 120, notes: [] };

function mountAction() {
  return mount(AppUpdateAction, { global: { plugins: [i18n] } });
}

describe('AppUpdateAction on desktop', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    setLocale('en');
  });

  it('offers the releases page when the app cannot update itself', async () => {
    const store = useAppUpdateStore();
    store.$patch({ update, status: 'available', canAutoUpdate: false });
    const startUpdate = vi.spyOn(store, 'startUpdate').mockResolvedValue();
    const wrapper = mountAction();
    const button = wrapper.get('button');
    expect(button.text()).toBe('Download');
    await button.trigger('click');
    expect(startUpdate).toHaveBeenCalled();
  });

  it('says it restarts while installing on desktop', () => {
    useAppUpdateStore().$patch({ update, status: 'installing' });
    expect(mountAction().get('button').text()).toBe('Restarting…');
  });
});
