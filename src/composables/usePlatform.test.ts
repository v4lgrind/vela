import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ android: true, isTelevision: vi.fn() }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => platform.android, getPlatform: () => (platform.android ? 'android' : 'web') },
  registerPlugin: () => ({ isTelevision: platform.isTelevision }),
}));

async function detect() {
  vi.resetModules();
  const { detectTelevision, usePlatform } = await import('./usePlatform');
  await detectTelevision();
  return usePlatform().isTv;
}

beforeEach(() => {
  platform.android = true;
  platform.isTelevision.mockReset();
  window.history.replaceState(null, '', '/');
});

describe('television detection', () => {
  it('widens the page on a television only', async () => {
    document.head.innerHTML = '<meta name="viewport" content="width=device-width">';
    const viewport = () => document.querySelector('meta')!.content;
    platform.isTelevision.mockResolvedValue({ value: false });
    await detect();
    expect(viewport()).toBe('width=device-width');
    platform.isTelevision.mockResolvedValue({ value: true });
    await detect();
    expect(viewport()).toContain('width=1280');
  });

  it('follows what Android says about the device', async () => {
    platform.isTelevision.mockResolvedValue({ value: true });
    expect(await detect()).toBe(true);
    platform.isTelevision.mockResolvedValue({ value: false });
    expect(await detect()).toBe(false);
  });

  it('starts with the regular interface when the check fails', async () => {
    platform.isTelevision.mockRejectedValue(new Error('no plugin'));
    expect(await detect()).toBe(false);
  });

  it('can be forced with ?tv=1 in the dev browser, never on a device', async () => {
    window.history.replaceState(null, '', '/?tv=1');
    platform.isTelevision.mockResolvedValue({ value: false });
    expect(await detect()).toBe(false);
    platform.android = false;
    expect(await detect()).toBe(true);
    vi.stubEnv('DEV', false);
    expect(await detect()).toBe(false);
    vi.unstubAllEnvs();
  });
});
