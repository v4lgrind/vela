import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthError } from '@/domain';
import type { AuthStep, ServerConnection } from '@/domain';
import { i18n } from '@/i18n';
import { useSessionStore } from '@/store/session-store';

import LoginPage from './LoginPage.vue';

const push = vi.fn();
vi.mock('vue-router', () => ({ useRouter: () => ({ push }), useRoute: () => ({ query: {} }) }));
vi.mock('@/services/tokenStorage', () => ({ readToken: async () => 'tok', writeToken: async () => {}, readLegacyPreference: async () => null }));

const account = (id: string, needsPin?: boolean): ServerConnection => ({
  serverId: 'm1', kind: 'plex', serverName: 'Salon', user: { id, name: id, needsPin: !!needsPin },
  baseUrl: 'https://plex.example', candidateUrls: [], tokenKey: `plex:m1:${id}`, deviceId: 'd', accountKey: 'plex-account:a1',
});

function open() {
  const session = useSessionStore();
  session.connections = [account('kid'), account('adult', true)];
  const switchTo = vi.spyOn(session, 'switchTo').mockResolvedValue(true);
  const unlock = vi.spyOn(session, 'unlock');
  const wrapper = mount(LoginPage, { global: { plugins: [i18n] } });
  const choose = async (name: string) => {
    await wrapper.findAll('button').find((button) => button.text().includes(name))!.trigger('click');
    await flushPromises();
  };
  const typePin = async (pin: string) => {
    await wrapper.find('#profilePin').setValue(pin);
    await wrapper.find('form').trigger('submit');
    await flushPromises();
  };
  return { wrapper, switchTo, unlock, choose, typePin };
}

beforeEach(() => {
  setActivePinia(createPinia());
  push.mockClear();
});

describe('saved accounts', () => {
  it('opens an unprotected profile at once', async () => {
    const { choose, switchTo } = open();
    await choose('kid');
    expect(switchTo).toHaveBeenCalledWith('plex:m1:kid');
    expect(push).toHaveBeenCalledWith({ name: 'libraries' });
  });

  it('asks for the PIN of a protected profile, and enters only once Plex accepts it', async () => {
    const { wrapper, choose, typePin, switchTo, unlock } = open();
    await choose('adult');
    expect(switchTo).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(wrapper.find('#profilePin').exists()).toBe(true);

    unlock.mockRejectedValueOnce(new AuthError('invalid-credentials', 'no'));
    await typePin('0000');
    expect(push).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain(i18n.global.t('login.wrongPin'));

    unlock.mockResolvedValueOnce({ step: 'connected', connection: account('adult', true), token: 'new' } as AuthStep);
    await typePin('1234');
    expect(unlock).toHaveBeenLastCalledWith(expect.objectContaining({ tokenKey: 'plex:m1:adult' }), '1234');
    expect(switchTo).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith({ name: 'libraries' });
  });

  it('asks to sign in again when the saved Plex account is no longer valid', async () => {
    const { wrapper, choose, typePin, unlock } = open();
    await choose('adult');
    unlock.mockRejectedValueOnce(new AuthError('expired', 'gone'));
    await typePin('1234');
    expect(push).not.toHaveBeenCalled();
    expect(wrapper.find('#profilePin').exists()).toBe(false);
    expect(wrapper.text()).toContain(i18n.global.t('login.kind.plex'));
    expect(wrapper.text()).toContain(i18n.global.t('login.signInAgain'));
  });
});
