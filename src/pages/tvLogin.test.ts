import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useDpadNavigation } from '@/composables/useDpadNavigation';
import { AuthError } from '@/domain';
import type { AuthStep, DeviceCodeStatus, ServerConnection } from '@/domain';
import { i18n } from '@/i18n';
import type { FoundServer } from '@/plugins/ServerDiscoveryPlugin';
import { useSessionStore } from '@/store/session-store';

import TvLoginPage from './TvLoginPage.vue';

vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => ({ isTv: true }) }));
vi.mock('@/services/tokenStorage', () => ({ readToken: async () => 'tok', writeToken: async () => undefined, readLegacyPreference: async () => null }));

const discovery = vi.hoisted(() => ({ found: [] as object[], endSearch: () => {} }));
vi.mock('@/plugins/ServerDiscoveryPlugin', () => ({
  ServerDiscovery: {
    addListener: async (_: string, add: (server: object) => void) => {
      setTimeout(() => discovery.found.forEach(add), 100);
      return { remove: async () => undefined };
    },
    search: () => new Promise<void>((resolve) => { setTimeout(resolve, 3000); }),
  },
}));

const HOME: FoundServer = { id: 'srv', name: 'Home', address: 'http://192.168.0.20:8096' };
const account = (id: string, extra: Partial<ServerConnection> = {}): ServerConnection => ({
  serverId: 'srv', kind: 'jellyfin', serverName: 'Home', user: { id, name: `User ${id}` }, baseUrl: HOME.address, candidateUrls: [], tokenKey: id, deviceId: 'd', ...extra,
});
const connected = (id = 'a'): AuthStep => ({ step: 'connected', connection: account(id), token: 'tok' });
const { t } = i18n.global;

let codes: { code: string; answers: DeviceCodeStatus[]; cancel: ReturnType<typeof vi.fn> }[];
function giveCodes(...answers: DeviceCodeStatus[][]) {
  codes = [];
  return vi.spyOn(useSessionStore(), 'startDeviceCode').mockImplementation(async () => {
    const given = { code: `12345${codes.length}`, answers: answers[codes.length] ?? [], cancel: vi.fn() };
    codes.push(given);
    return {
      challenge: { code: given.code, expiresAtMs: 0, verificationUrl: 'https://plex.tv/link' },
      poll: async () => given.answers.shift() ?? { status: 'pending' },
      cancel: given.cancel,
    };
  });
}

async function open(path = '/login') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/login', name: 'login', component: TvLoginPage }, { path: '/libraries', name: 'libraries', component: { template: '<main>home</main>' } }],
  });
  await router.push(path);
  const App = { template: '<router-view />', setup: () => useDpadNavigation() };
  mount(App, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  return router;
}
const wait = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await flushPromises(); };
const press = async (...keys: string[]) => {
  for (const key of keys) {
    for (const kind of ['keydown', 'keyup']) document.activeElement!.dispatchEvent(new KeyboardEvent(kind, { key, bubbles: true, cancelable: true }));
    // The environment does not turn Enter into a click on plain buttons.
    const el = document.activeElement as HTMLElement;
    if (key === 'Enter' && el.matches('button:not([data-tv-card])')) el.click();
    await wait(10);
  }
};
const hold = async () => {
  for (const kind of ['keydown', 'keydown', 'keyup']) document.activeElement!.dispatchEvent(new KeyboardEvent(kind, { key: 'Enter', bubbles: true, cancelable: true }));
  await wait(10);
};
const type = async (text: string) => {
  const input = document.activeElement as HTMLInputElement;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  await wait(10);
};
const focused = () => document.activeElement!.textContent!.trim();
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!;
const text = () => document.body.textContent!;

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  vi.useFakeTimers();
  discovery.found = [];
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({ position: 1, forward: null }, '');
  document.body.innerHTML = '';
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('sign-in on television', () => {
  it('starts on the first server found, then only needs its code approved', async () => {
    discovery.found = [HOME];
    const start = giveCodes([{ status: 'pending' }, { status: 'approved', next: connected() }]);
    const router = await open();
    expect(text()).toContain(t('tv.signIn.searching'));
    expect(document.activeElement).toBe(document.body);
    await wait(150);
    expect(focused()).toContain('Home');

    await press('Enter');
    expect(start).toHaveBeenCalledWith('jellyfin', HOME.address);
    expect(document.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('123450');
    await wait(4100);
    expect(router.currentRoute.value.name).toBe('libraries');
    expect(useSessionStore().active?.tokenKey).toBe('a');
  });

  it('says when no server is found, and offers the address', async () => {
    await open();
    await wait(3100);
    expect(text()).toContain(t('tv.signIn.noneFound'));
    expect(focused()).toBe(t('tv.signIn.typeAddress'));
  });

  it('looks for the typed address, and explains when nothing answers', async () => {
    const find = vi.spyOn(useSessionStore(), 'findJellyfin').mockResolvedValueOnce(null).mockResolvedValueOnce({ address: 'https://jf.example', name: 'Cabin' });
    const start = giveCodes();
    await open('/login?step=address');
    await press('Enter');
    expect(text()).toContain(t('login.urlInvalid'));
    await type('jf.example');
    await press('Enter');
    expect(find).toHaveBeenCalledWith('jf.example');
    expect(text()).toContain(t('tv.signIn.notFound'));
    await press('Enter');
    expect(text()).toContain('Cabin');
    expect(start).toHaveBeenCalledWith('jellyfin', 'https://jf.example');
  });

  it('offers a new code once the first one has expired, and the password when codes are off', async () => {
    giveCodes([{ status: 'expired' }]);
    const router = await open(`/login?step=code&server=${HOME.address}&name=Home`);
    await wait(2100);
    expect(text()).toContain(t('login.qcTimeout'));
    button(t('tv.signIn.newCode')).click();
    await wait(10);
    expect(document.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('123451');

    vi.spyOn(useSessionStore(), 'startDeviceCode').mockRejectedValue(new AuthError('device-code-disabled', 'off'));
    await router.push(`/login?step=code&server=${HOME.address}&name=Cabin`);
    await wait(10);
    expect(text()).toContain(t('login.qcDisabled'));
    expect(text()).toContain(t('tv.signIn.usePassword'));
  });

  it('forgets a code it no longer waits for', async () => {
    let answer = (_: unknown) => {};
    const cancel = vi.fn();
    vi.spyOn(useSessionStore(), 'startDeviceCode').mockReturnValue(new Promise((resolve) => { answer = resolve as typeof answer; }));
    const router = await open(`/login?step=code&server=${HOME.address}&name=Home`);
    await router.push('/login?step=address');
    const poll = vi.fn();
    answer({ challenge: { code: '1', expiresAtMs: 0 }, poll, cancel });
    await wait(5000);
    expect(cancel).toHaveBeenCalled();
    expect(poll).not.toHaveBeenCalled();
  });

  it('signs in with a password, the keyboard going from one field to the next', async () => {
    const signIn = vi.spyOn(useSessionStore(), 'signInWithPassword')
      .mockRejectedValueOnce(new AuthError('invalid-credentials', 'no')).mockResolvedValueOnce(connected());
    const router = await open(`/login?step=password&server=${HOME.address}&name=Home`);
    await type('vela');
    await press('Enter');
    expect((document.activeElement as HTMLInputElement).type).toBe('password');
    await type('pw');
    await press('Enter');
    expect(text()).toContain(t('login.failed'));
    await press('Enter');
    expect(signIn).toHaveBeenLastCalledWith('jellyfin', HOME.address, 'vela', 'pw');
    expect(router.currentRoute.value.name).toBe('libraries');
  });

  it('goes through the Plex profile, its PIN and the server', async () => {
    const chooseServer = vi.fn(async () => connected('p'));
    const servers: AuthStep = { step: 'choose-server', servers: [{ id: 's1', name: 'Attic', isOwned: true, isOnline: true }], choose: chooseServer };
    const chooseProfile = vi.fn(async (_: string, pin?: string) => {
      if (pin !== '1234') throw new AuthError('invalid-credentials', 'no');
      return servers;
    });
    const profiles: AuthStep = { step: 'choose-profile', profiles: [{ id: 'u1', name: 'Sam', isAdmin: true, needsPin: true }], choose: chooseProfile };
    giveCodes([{ status: 'approved', next: profiles }]);
    const router = await open('/login?step=plex');
    expect(text()).toContain('plex.tv/link');
    await wait(2100);
    expect(focused()).toContain('Sam');
    await press('Enter');
    await wait(50);
    await type('0000');
    expect(text()).toContain(t('login.wrongPin'));
    await type('1234');
    expect(focused()).toBe('Attic');
    await press('Enter');
    expect(chooseServer).toHaveBeenCalledWith('s1');
    expect(router.currentRoute.value.name).toBe('libraries');
  });
});

describe('leaving a step', () => {
  /** Where the browser's history is: the memory one of these tests does not say. */
  const at = (position: number, forward: string | null = null) => window.history.replaceState({ position, forward }, '');

  it('finds the same server again after Back, at once', async () => {
    discovery.found = [HOME, { id: 'cabin', name: 'Cabin', address: 'http://192.168.0.31:8096' }];
    giveCodes();
    const router = await open();
    await wait(150);
    await press('ArrowDown');
    expect(focused()).toContain('Cabin');
    at(2);
    await press('Enter');
    discovery.found = [];
    at(1, '/login?step=code');
    router.back();
    await wait(20);
    expect(focused()).toContain('Cabin');
  });

  it('does not sign in with a password sent before Back', async () => {
    let answer = (_: AuthStep) => {};
    vi.spyOn(useSessionStore(), 'signInWithPassword').mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const router = await open(`/login?step=password&server=${HOME.address}&name=Home`);
    await type('vela');
    await press('Enter');
    await press('Enter');
    await router.push('/login?step=address');
    answer(connected());
    await wait(10);
    expect(useSessionStore().connections).toEqual([]);
    expect(router.currentRoute.value.query.step).toBe('address');
  });

  it('ignores the answer to a PIN whose window was closed', async () => {
    let answer = (_: AuthStep) => {};
    const choose = vi.fn(() => new Promise<AuthStep>((resolve) => { answer = resolve; }));
    vi.spyOn(useSessionStore(), 'switchProfile').mockResolvedValue({
      step: 'choose-profile', profiles: [{ id: 'u1', name: 'Sam', isAdmin: true, needsPin: true }], choose,
    });
    const router = await open('/login?switch=profile');
    expect(focused()).toContain('Sam');
    await press('Enter');
    await wait(50);
    await type('1234');
    expect(choose).toHaveBeenCalledWith('u1', '1234');
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await wait(300);
    answer(connected());
    await wait(10);
    expect(useSessionStore().connections).toEqual([]);
    expect(router.currentRoute.value.query.step).toBe('choose');
  });

  it('stays where the user went when the Plex profiles come too late', async () => {
    let answer = (_: AuthStep) => {};
    vi.spyOn(useSessionStore(), 'switchProfile').mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const router = await open('/login?switch=profile');
    await router.push('/libraries');
    answer({ step: 'choose-profile', profiles: [], choose: vi.fn() });
    await wait(10);
    expect(router.currentRoute.value.name).toBe('libraries');
  });

  it('goes to the accounts when the Plex profiles cannot be read', async () => {
    useSessionStore().$patch({ connections: [account('a')], activeKey: 'a', token: 'tok' });
    vi.spyOn(useSessionStore(), 'switchProfile').mockRejectedValue(new AuthError('unreachable', 'no'));
    await open('/login?switch=profile');
    expect(text()).toContain(t('login.unreachable'));
    expect(focused()).toContain('User a');
  });
});

describe('« Who’s watching? »', () => {
  const setUp = (...accounts: ServerConnection[]) => useSessionStore().$patch({ connections: accounts, activeKey: accounts[1]?.tokenKey ?? null, token: 'tok' });

  it('starts on the last account used, and opens the one picked', async () => {
    setUp(account('a'), account('b'));
    vi.spyOn(useSessionStore(), 'isRefused').mockResolvedValue(false);
    const router = await open('/login?switch=launch');
    expect(focused()).toContain('User b');
    await press('ArrowLeft', 'Enter');
    expect(useSessionStore().activeKey).toBe('a');
    expect(router.currentRoute.value.name).toBe('libraries');
  });

  it('sends an account its server refuses back to the code of that server', async () => {
    setUp(account('a'), account('b'));
    vi.spyOn(useSessionStore(), 'isRefused').mockResolvedValue(true);
    const start = giveCodes();
    const router = await open('/login?switch=launch');
    await press('Enter');
    expect(router.currentRoute.value.query).toMatchObject({ step: 'code', server: HOME.address, name: 'Home' });
    expect(start).toHaveBeenCalledWith('jellyfin', HOME.address);
    // The account in use still works.
    expect(useSessionStore()).toMatchObject({ isAuthenticated: true, activeKey: 'b' });
  });

  it.each([true, false])('changes nothing when Back is pressed during the check (refused: %s)', async (refused) => {
    setUp(account('a'), account('b'));
    let answer = (_: boolean) => {};
    vi.spyOn(useSessionStore(), 'isRefused').mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const router = await open('/login?switch=server');
    await press('ArrowLeft', 'Enter');
    await router.push('/libraries');
    answer(refused);
    await wait(10);
    expect(useSessionStore()).toMatchObject({ isAuthenticated: true, activeKey: 'b' });
    expect(router.currentRoute.value.name).toBe('libraries');
  });

  it('stays on the current account when Back is pressed while the other one looks for its server', async () => {
    setUp(account('a'), account('b'));
    vi.spyOn(useSessionStore(), 'isRefused').mockResolvedValue(false);
    let found = () => {};
    vi.spyOn(useSessionStore(), 'reconnect').mockReturnValue(new Promise((resolve) => { found = resolve; }));
    const router = await open('/login?switch=server');
    await press('ArrowLeft', 'Enter');
    await router.push('/libraries');
    found();
    await wait(10);
    expect(useSessionStore().activeKey).toBe('b');
  });

  it('asks for the PIN of a protected Plex profile, and for a new code when Plex refuses the account', async () => {
    const parent = account('p', { kind: 'plex', serverName: 'Attic', user: { id: 'u1', name: 'Sam', needsPin: true }, accountKey: 'k' });
    setUp(parent, account('b'));
    const switchTo = vi.spyOn(useSessionStore(), 'switchTo');
    const unlock = vi.spyOn(useSessionStore(), 'unlock').mockRejectedValueOnce(new AuthError('invalid-credentials', 'no')).mockResolvedValueOnce(connected('p'));
    const router = await open('/login?switch=launch');
    expect(document.querySelectorAll(`[aria-label="${t('login.pinProtected')}"]`)).toHaveLength(1);
    await press('ArrowLeft', 'Enter');
    await wait(50);
    await type('0000');
    expect(text()).toContain(t('login.wrongPin'));
    expect(useSessionStore().activeKey).toBe('b');
    await type('1234');
    expect(unlock).toHaveBeenLastCalledWith(expect.objectContaining({ tokenKey: 'p' }), '1234');
    expect(switchTo).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe('libraries');

    setUp(parent, account('b'));
    giveCodes();
    unlock.mockRejectedValueOnce(new AuthError('expired', 'gone'));
    await router.push('/login?switch=server');
    await wait(1100);
    await press('ArrowLeft', 'Enter');
    await wait(50);
    await type('1234');
    expect(router.currentRoute.value.query.step).toBe('plex');
  });

  it('removes an account held with OK, once confirmed', async () => {
    setUp(account('a'), account('b'));
    await open('/login?switch=server');
    await hold();
    expect(text()).toContain(t('tv.signIn.remove', { name: 'User b', server: 'Home' }));
    // Lists follow the layout, which does not exist here: picked directly.
    button(t('tv.signIn.confirmRemove')).click();
    await wait(10);
    expect(useSessionStore().connections.map(({ tokenKey }) => tokenKey)).toEqual(['a']);
  });

  it('does not remove an account while one is being opened', async () => {
    setUp(account('a'), account('b'));
    vi.spyOn(useSessionStore(), 'isRefused').mockReturnValue(new Promise(() => {}));
    await open('/login?switch=server');
    await press('Enter');
    await hold();
    expect(text()).not.toContain(t('tv.signIn.remove', { name: 'User b', server: 'Home' }));
  });

  it('offers the servers once the last account is gone', async () => {
    setUp(account('a'));
    await open();
    await useSessionStore().forget('a');
    await wait(10);
    expect(text()).toContain(t('tv.signIn.title'));
  });
});
