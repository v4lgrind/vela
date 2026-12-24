import { afterEach, describe, expect, it, vi } from 'vitest';

import { blockServerRequests, onServerReachability, watchedFetch } from './reachability';

const SERVER = 'https://jf.example';

describe('watchedFetch', () => {
  const noAnswer = vi.fn();
  const answered = vi.fn();
  onServerReachability({ noAnswer, answered });
  afterEach(() => { vi.unstubAllGlobals(); noAnswer.mockReset(); answered.mockReset(); });

  it('reports a server that does not answer at all', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(watchedFetch(SERVER, `${SERVER}/Items`)).rejects.toThrow('Failed to fetch');
    expect(noAnswer).toHaveBeenCalledWith(SERVER);
    expect(answered).not.toHaveBeenCalled();
  });

  it('counts any HTTP answer, errors included, as reachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 500 })));
    expect((await watchedFetch(SERVER, `${SERVER}/Items`)).status).toBe(500);
    expect(answered).toHaveBeenCalled();
    expect(noAnswer).not.toHaveBeenCalled();
  });

  it('sends nothing while offline mode is forced, and does not call the server down', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    blockServerRequests(() => true);
    await expect(watchedFetch(SERVER, `${SERVER}/Items`)).rejects.toThrow('Offline mode');
    blockServerRequests(() => false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(noAnswer).not.toHaveBeenCalled();
  });

  it('ignores requests the caller cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('aborted', 'AbortError'); }));
    await expect(watchedFetch(SERVER, `${SERVER}/Items`, { signal: controller.signal })).rejects.toThrow();
    expect(noAnswer).not.toHaveBeenCalled();
  });
});
