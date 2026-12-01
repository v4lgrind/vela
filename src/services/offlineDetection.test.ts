import { afterEach, describe, it, expect, vi } from 'vitest';

import { offlineDetection } from './offlineDetection';

const SERVER = 'https://jf.example';

describe('offlineDetection', () => {
  afterEach(() => {
    offlineDetection.serverAnswered();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('follows the device connectivity events', () => {
    window.dispatchEvent(new Event('offline'));
    expect(offlineDetection.isFullyOnline).toBe(false);

    window.dispatchEvent(new Event('online'));
    expect(offlineDetection.isFullyOnline).toBe(true);
  });

  it('never pings the server while it answers', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    window.dispatchEvent(new Event('online'));
    offlineDetection.serverAnswered();

    expect(await offlineDetection.checkNow()).toBe(navigator.onLine);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('goes offline when a request and a second check both get no answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await offlineDetection.serverNoAnswer(SERVER);
    expect(offlineDetection.isFullyOnline).toBe(false);
    expect(offlineDetection.isServerReachable.value).toBe(false);
  });

  it('stays online when the second check gets an answer, even an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    await offlineDetection.serverNoAnswer(SERVER);
    expect(offlineDetection.isFullyOnline).toBe(true);
  });

  it('keeps an answer that arrived during a failing check', async () => {
    let fail: (e: Error) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise((_resolve, reject) => { fail = reject; })));
    const check = offlineDetection.serverNoAnswer(SERVER);
    offlineDetection.serverAnswered();
    fail(new TypeError('Failed to fetch'));
    await check;
    expect(offlineDetection.isFullyOnline).toBe(true);
  });

  it('comes back online when a later check gets an answer', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<() => Promise<Response>>(async () => { throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', fetchMock);
    await offlineDetection.serverNoAnswer(SERVER);
    expect(offlineDetection.isFullyOnline).toBe(false);

    fetchMock.mockImplementation(async () => new Response(null, { status: 200 }));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(offlineDetection.isFullyOnline).toBe(true);
  });
});
