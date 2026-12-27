import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as platform from '@/composables/usePlatform';
import type { ServerConnection } from '@/domain';
import { readToken, writeToken } from '@/services/tokenStorage';

import { useSessionStore } from './session-store';

vi.mock('@/services/tokenStorage', () => {
  const tokens = new Map<string, string>();
  const legacy = new Map<string, string>();
  return {
    readToken: vi.fn(async (key: string) => tokens.get(key) ?? null),
    writeToken: vi.fn(async (key: string, token: string | null) => {
      if (token) tokens.set(key, token);
      else tokens.delete(key);
    }),
    readLegacyPreference: vi.fn(async (key: string) => legacy.get(key) ?? null),
    __legacy: legacy,
    __tokens: tokens,
  };
});

function connection(overrides: Partial<ServerConnection> = {}): ServerConnection {
  return {
    kind: 'jellyfin',
    serverId: 'srv-1',
    serverName: 'Maison',
    user: { id: 'u1', name: 'demo' },
    baseUrl: 'https://jf.home',
    candidateUrls: [],
    tokenKey: 'jellyfin:srv-1:u1',
    deviceId: 'dev-1',
    ...overrides,
  };
}

async function legacyStore() {
  return (await import('@/services/tokenStorage')) as unknown as { __legacy: Map<string, string>; __tokens: Map<string, string> };
}

describe('session store', () => {
  beforeEach(async () => {
    setActivePinia(createPinia());
    localStorage.clear();
    const mocks = await legacyStore();
    mocks.__legacy.clear();
    mocks.__tokens.clear();
  });

  it('stores a finished sign-in and becomes authenticated', async () => {
    const session = useSessionStore();
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    expect(session.isAuthenticated).toBe(true);
    expect(session.active?.serverName).toBe('Maison');
    expect(writeToken).toHaveBeenCalledWith('jellyfin:srv-1:u1', 'tok');
  });

  it.each([[401, true], [500, false], ['network', false], ['silent', false]])('tells an account its server refuses from one it cannot check (%s)', async (answer, refused) => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => {
      if (answer === 'silent') return new Promise(() => {});
      return answer === 'network' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(new Response('{}', { status: answer as number }));
    });
    vi.stubGlobal('fetch', fetch);
    const session = useSessionStore();
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    const outcome = session.isRefused('jellyfin:srv-1:u1');
    await vi.advanceTimersByTimeAsync(3000);
    expect(await outcome).toBe(refused);
    expect(fetch).toHaveBeenCalled();
    expect(await session.isRefused('unknown')).toBe(true);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('replaces a migrated entry when the same account signs in again', async () => {
    const session = useSessionStore();
    session.connections = [connection({ serverId: 'url:https://jf.home', tokenKey: 'jellyfin:url:https://jf.home:u1' })];
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    expect(session.connections.map((c) => c.tokenKey)).toEqual(['jellyfin:srv-1:u1']);
  });

  it('signs out without forgetting the account, then switches back without a password', async () => {
    const session = useSessionStore();
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    session.signOut();
    expect(session.isAuthenticated).toBe(false);
    expect(session.connections).toHaveLength(1);
    expect(await session.switchTo('jellyfin:srv-1:u1')).toBe(true);
    expect(session.token).toBe('tok');
  });

  it('signs out for good in a browser: no account left, token dropped by the server', async () => {
    vi.spyOn(platform, 'usePlatform').mockReturnValue({ ...platform.usePlatform(), isHostedWeb: true });
    const request = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('server down'));
    const session = useSessionStore();
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    await session.signOut();
    expect(session.connections).toEqual([]);
    expect(await readToken('jellyfin:srv-1:u1')).toBeNull();
    expect(String(request.mock.calls[0][0])).toBe('https://jf.home/Sessions/Logout');
    vi.restoreAllMocks();
  });

  it('forgets an account and its token', async () => {
    const session = useSessionStore();
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    await session.forget('jellyfin:srv-1:u1');
    expect(session.connections).toEqual([]);
    expect(session.isAuthenticated).toBe(false);
    expect(await readToken('jellyfin:srv-1:u1')).toBeNull();
  });

  it('keeps the Plex account token while one of its profiles is saved', async () => {
    const session = useSessionStore();
    const plex = (user: string) => connection({
      kind: 'plex', serverId: 'm1', user: { id: user, name: user }, tokenKey: `plex:m1:${user}`, accountKey: 'plex-account:a1',
    });
    const account = { key: 'plex-account:a1', token: 'account-tok' };
    await session.settle({ step: 'connected', connection: plex('kid'), token: 'kid-tok', account });
    await session.settle({ step: 'connected', connection: plex('adult'), token: 'adult-tok', account });
    expect(await readToken('plex-account:a1')).toBe('account-tok');
    await session.forget('plex:m1:kid');
    expect(await readToken('plex-account:a1')).toBe('account-tok');
    await session.forget('plex:m1:adult');
    expect(await readToken('plex-account:a1')).toBeNull();
  });

  it('reuses the Plex client id of this install', async () => {
    const session = useSessionStore();
    expect(session.deviceIdFor('plex')).not.toBe(session.deviceIdFor('plex'));
    session.connections = [connection({ kind: 'plex', deviceId: 'plex-dev' })];
    expect(session.deviceIdFor('plex')).toBe('plex-dev');
    expect(session.deviceIdFor('jellyfin')).not.toBe('plex-dev');
  });

  it('picks the Plex address again when the network comes back', async () => {
    const LAN = 'https://192-168-1-10.abc.plex.direct:32400';
    const WAN = 'https://203-0-113-7.abc.plex.direct:32400';
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      if (new URL(input).origin === LAN) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ MediaContainer: { machineIdentifier: 'm1' } }));
    }));
    const session = useSessionStore();
    await session.settle({ step: 'connected', token: 'tok', connection: connection({
      kind: 'plex', serverId: 'm1', tokenKey: 'plex:m1:u1', baseUrl: LAN, candidateUrls: [LAN, WAN],
    }) });
    session.watchNetwork();
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(session.active?.baseUrl).toBe(WAN));
    vi.unstubAllGlobals();
  });

  it('keeps the current account when the switch is given up while the server is looked for', async () => {
    const session = useSessionStore();
    await session.settle({ step: 'connected', connection: connection({ user: { id: 'u2', name: 'other' }, tokenKey: 'other' }), token: 'other-tok' });
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    expect(await session.switchTo('other', () => false)).toBe(false);
    expect(session.activeKey).toBe('jellyfin:srv-1:u1');
    expect(session.token).toBe('tok');
    expect(await session.switchTo('other')).toBe(true);
    expect(session.token).toBe('other-tok');
    await session.settle({ step: 'connected', connection: connection({ user: { id: 'u2', name: 'other' }, tokenKey: 'other' }), token: 'new-tok' });
    expect(session.connections.map((c) => c.user.id)).toEqual(['u2', 'u1']);
  });

  it('has Plex check the PIN of a saved profile, and tells a wrong PIN from an account to sign in again', async () => {
    const session = useSessionStore();
    const saved = connection({ kind: 'plex', serverId: 'm1', user: { id: 'adult', name: 'Sam', needsPin: true }, tokenKey: 'plex:m1:adult', accountKey: 'plex-account:a1' });
    await session.settle({ step: 'connected', connection: saved, token: 'adult-tok', account: { key: 'plex-account:a1', token: 'account-tok' } });
    let accountStatus = 200;
    let homeStatus = 200;
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const url = new URL(input);
      if (url.pathname.endsWith('/switch')) {
        return url.searchParams.get('pin') === '1234'
          ? new Response(JSON.stringify({ uuid: 'adult', title: 'Sam', authToken: 'new-tok' }))
          : new Response('{}', { status: 401 });
      }
      if (accountStatus !== 200) return new Response('{}', { status: accountStatus });
      if (url.pathname.endsWith('/home/users')) return new Response(JSON.stringify({ users: [{ uuid: 'adult', title: 'Sam', protected: true }, { uuid: 'kid', title: 'Kid' }] }), { status: homeStatus });
      const server = (id: string) => ({ name: id, clientIdentifier: id, provides: 'server', accessToken: `${id}-tok`, owned: true, presence: true,
        connections: [{ uri: 'https://lan.example', local: true, relay: false, protocol: 'https' }] });
      if (url.pathname.endsWith('/resources')) return new Response(JSON.stringify([server('m2'), server('m1')]));
      if (url.pathname.endsWith('/user')) return new Response(JSON.stringify({ uuid: 'a1', title: 'Sam' }));
      return new Response(JSON.stringify({ MediaContainer: { machineIdentifier: 'm1' } }));
    }));
    await expect(session.unlock(saved, '0000')).rejects.toMatchObject({ reason: 'invalid-credentials' });
    await expect(session.unlock(saved, '1234')).resolves.toMatchObject({
      step: 'connected', token: 'm1-tok', connection: { serverId: 'm1', user: { id: 'adult', needsPin: true } },
    });
    await expect(session.unlock({ ...saved, serverId: 'gone' }, '1234')).rejects.toMatchObject({ reason: 'no-access' });
    homeStatus = 500;
    await expect(session.unlock(saved, '0000')).rejects.toMatchObject({ reason: 'unknown' });
    await expect(session.switchProfile()).rejects.toMatchObject({ reason: 'unknown' });
    homeStatus = 404;
    await expect(session.unlock(saved, '0000')).rejects.toMatchObject({ reason: 'expired' });
    accountStatus = 401;
    await expect(session.unlock(saved, '1234')).rejects.toMatchObject({ reason: 'expired' });
    await expect(session.unlock({ ...saved, accountKey: 'gone' }, '1234')).rejects.toMatchObject({ reason: 'expired' });
    vi.unstubAllGlobals();
  });

  it('asks Plex once whether a profile saved before the PIN was remembered is protected', async () => {
    const session = useSessionStore();
    const saved = (id: string) => connection({ kind: 'plex', serverId: 'm1', user: { id, name: id }, tokenKey: `plex:m1:${id}`, accountKey: 'plex-account:a1' });
    await session.settle({ step: 'connected', connection: saved('kid'), token: 't', account: { key: 'plex-account:a1', token: 'account-tok' } });
    await session.settle({ step: 'connected', connection: saved('adult'), token: 't' });
    const fetchSpy = vi.fn(async (input: string) => new Response(JSON.stringify(new URL(input).pathname.endsWith('/home/users')
      ? { users: [{ uuid: 'adult', title: 'Sam', protected: true }, { uuid: 'kid', title: 'Kid' }] }
      : { uuid: 'a1', title: 'Sam' })));
    vi.stubGlobal('fetch', fetchSpy);
    expect(await session.needsPin(session.connections[1])).toBe(true);
    expect(await session.needsPin(session.connections[0])).toBe(false);
    expect(session.connections.map((c) => c.user.needsPin)).toEqual([false, true]);
    fetchSpy.mockClear();
    expect(await session.needsPin(session.connections[1])).toBe(true);
    expect(await session.needsPin(connection())).toBe(false); // Jellyfin has no PIN
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('cannot switch profile on a Jellyfin account', async () => {
    const session = useSessionStore();
    await session.settle({ step: 'connected', connection: connection(), token: 'tok' });
    expect(await session.switchProfile()).toBeNull();
  });

  it('imports the old Jellyfin accounts once, on first restore', async () => {
    localStorage.setItem('jellyfin', JSON.stringify({
      serverUrl: 'https://jf.home',
      _qcDeviceId: 'jellyfin-android-old',
      savedServers: [{ serverUrl: 'https://jf.home', userId: 'u1', userName: 'demo', serverName: 'Maison' }],
    }));
    const mocks = await legacyStore();
    mocks.__legacy.set('jellyfin_user_id', 'u1');
    mocks.__legacy.set('jellyfin_access_token', 'legacy-tok');

    const session = useSessionStore();
    await session.restore();
    expect(session.isAuthenticated).toBe(true);
    expect(session.active).toMatchObject({ baseUrl: 'https://jf.home', deviceId: 'jellyfin-android-old' });
    expect(session.token).toBe('legacy-tok');
    expect(session.legacyMigrated).toBe(true);

    session.signOut();
    await session.restore();
    expect(session.connections).toHaveLength(1);
  });
});
