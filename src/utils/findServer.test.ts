import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { findServer, serverCandidates } from './findServer';

describe('serverCandidates', () => {
  it.each([
    ['jf.example', ['https://jf.example', 'http://jf.example:8096', 'http://jf.example']],
    ['192.168.0.20:8097', ['https://192.168.0.20:8097', 'http://192.168.0.20:8097']],
    ['jf.example/jellyfin/', ['https://jf.example/jellyfin', 'http://jf.example:8096/jellyfin', 'http://jf.example/jellyfin']],
    [' http://jf.example:8096/ ', ['http://jf.example:8096']],
    ['HTTPS://jf.example', ['https://jf.example']],
    ['', []],
    ['not an address', []],
    ['ftp://jf.example', []],
  ])('%s', (typed, expected) => expect(serverCandidates(typed)).toEqual(expected));
});

describe('findServer', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** Each address answers after its delay; the others never do. */
  const probe = (delays: Record<string, number>) => (url: string) => new Promise<string>((resolve, reject) => {
    setTimeout(() => (url in delays ? resolve(`at ${url}`) : reject(new Error('unreachable'))), delays[url] ?? 15_000);
  });
  async function find(typed: string, delays: Record<string, number>, afterMs: number) {
    const outcome = findServer(typed, probe(delays)).then((found) => found?.address ?? null);
    await vi.advanceTimersByTimeAsync(afterMs);
    return Promise.race([outcome, Promise.resolve('waiting')]);
  }

  it('does not wait for the addresses that stay silent', async () => {
    expect(await find('192.168.0.20', { 'http://192.168.0.20:8096': 50 }, 1100)).toBe('http://192.168.0.20:8096');
  });

  it('prefers https when it answers a little later', async () => {
    expect(await find('jf.example', { 'http://jf.example': 50, 'https://jf.example': 4000 }, 5100)).toBe('https://jf.example');
  });

  it('finds nothing when nobody answers, or when it is not an address', async () => {
    expect(await find('jf.example', {}, 15_000)).toBeNull();
    expect(await find('not an address', {}, 0)).toBeNull();
  });
});
