import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { onServerReachability, type ServerConnection } from '@/domain';

import { createJellyfinAuthenticator } from './auth';
import { createJellyfinBackend } from './index';

const JF = 'https://jf.example';
const identity = { product: 'Vela', version: '1', deviceName: 'P', platform: 'Android' };
const noAnswer = vi.fn();
const answered = vi.fn();
let down: Set<string>;

beforeEach(() => {
  onServerReachability({ noAnswer, answered });
  down = new Set();
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    if (down.has(url.origin)) throw new TypeError('Failed to fetch');
    if (url.pathname === '/identity') return new Response(JSON.stringify({ MediaContainer: { machineIdentifier: 'machine-1' } }));
    return new Response(JSON.stringify({ Items: [], MediaContainer: { size: 0 } }));
  }));
});
afterEach(() => { vi.unstubAllGlobals(); noAnswer.mockReset(); answered.mockReset(); });

describe('server reachability signals', () => {
  it('Jellyfin: the signed-in server that does not answer is reported', async () => {
    const connection = {
      kind: 'jellyfin', serverId: 's', serverName: 'S', user: { id: 'u1', name: 'U' }, baseUrl: JF,
      candidateUrls: [], tokenKey: 'k', deviceId: 'd',
    } as ServerConnection;
    down.add(JF);
    await expect(createJellyfinBackend(connection, 'tok', identity).userData.setPlayed('m1', true)).rejects.toThrow();
    expect(noAnswer).toHaveBeenCalledWith(JF);
    down.clear();
    await createJellyfinBackend(connection, 'tok', identity).userData.setPlayed('m1', true);
    expect(answered).toHaveBeenCalled();
  });

  it('Jellyfin: a sign-in attempt on another address is not the session server', async () => {
    down.add('https://typo.example');
    await expect(createJellyfinAuthenticator(identity).signInWithPassword!({
      serverUrl: 'https://typo.example', username: 'u', password: 'p', deviceId: 'd',
    })).rejects.toThrow();
    expect(noAnswer).not.toHaveBeenCalled();
  });
});
