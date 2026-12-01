import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { onServerReachability, type ServerConnection } from '@/domain';

import { PlexClient } from './client';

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
  it('Plex: a dead address the client moves away from is not reported', async () => {
    const LAN = 'https://192-168-1-10.abc.plex.direct:32400';
    const WAN = 'https://203-0-113-7.abc.plex.direct:32400';
    const connection = {
      kind: 'plex', serverId: 'machine-1', serverName: 'S', user: { id: 'u', name: 'U' }, baseUrl: LAN,
      candidateUrls: [LAN, WAN], tokenKey: 'k', deviceId: 'c',
    } as ServerConnection;
    down.add(LAN);
    await new PlexClient(connection, 'tok', identity).get('/library/sections');
    expect(noAnswer).not.toHaveBeenCalled();
    expect(answered).toHaveBeenCalled();

    down.add(WAN);
    await expect(new PlexClient(connection, 'tok', identity).get('/library/sections')).rejects.toThrow();
    expect(noAnswer).toHaveBeenCalledTimes(1);
  });
});
