import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

import { findUpdate, latestReleaseNotes } from '@/services/appUpdate';

import { useAppUpdateStore } from './app-update-store';

vi.mock('@capacitor/app', () => ({ App: { getInfo: vi.fn(), addListener: vi.fn() } }));
vi.mock('@/plugins/AppUpdatePlugin', () => ({ AppUpdate: {} }));
vi.mock('@/composables/usePlatform', () => ({
  usePlatform: () => ({ isAndroid: false, isDesktop: true, platform: 'linux' }),
}));
vi.mock('@/services/appUpdate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/appUpdate')>()),
  findUpdate: vi.fn(),
  latestReleaseNotes: vi.fn(async () => ['feat: one']),
}));

let progress: ((p: { transferred: number; total: number }) => void) | undefined;
const unsubscribe = vi.fn();
const runtime = {
  info: vi.fn(async () => ({ enabled: true, version: '1.6.1', canAutoUpdate: true })),
  check: vi.fn(async (): Promise<DesktopUpdateResult<{ version: string; size: number } | null>> => ({
    ok: true,
    value: { version: '1.7.0', size: 120 },
  })),
  download: vi.fn(async (): Promise<DesktopUpdateResult<null>> => {
    progress?.({ transferred: 5, total: 10 });
    return { ok: true, value: null };
  }),
  cancel: vi.fn(async () => {}),
  install: vi.fn(async (): Promise<DesktopUpdateResult<null>> => ({ ok: true, value: null })),
  openRelease: vi.fn(async () => {}),
  onProgress: vi.fn((callback: typeof progress) => {
    progress = callback;
    return unsubscribe;
  }),
};

describe('app update store on desktop', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    Object.defineProperty(window, 'desktopRuntime', { value: { update: runtime }, configurable: true });
  });

  it('finds an update at startup with the notes of that release', async () => {
    const store = useAppUpdateStore();
    await store.init();
    expect(store.supported).toBe(true);
    expect(store.installedVersion).toBe('1.6.1');
    expect(store.status).toBe('available');
    expect(store.update).toMatchObject({ version: '1.7.0', versionCode: 1_070_000, size: 120, notes: ['feat: one'] });
    expect(store.shouldPrompt).toBe(true);
    expect(latestReleaseNotes).toHaveBeenCalledWith('1.7.0');
    expect(findUpdate).not.toHaveBeenCalled();
  });

  it('prompts without notes when GitHub has none for that version', async () => {
    vi.mocked(latestReleaseNotes).mockResolvedValueOnce([]);
    const store = useAppUpdateStore();
    await store.init();
    expect(store.status).toBe('available');
    expect(store.update?.notes).toEqual([]);
  });

  it('stays hidden and silent when updates are off', async () => {
    runtime.info.mockResolvedValueOnce({ enabled: false, version: '0.1.0', canAutoUpdate: false });
    const store = useAppUpdateStore();
    await store.init();
    expect(store.supported).toBe(false);
    expect(runtime.check).not.toHaveBeenCalled();
    expect(findUpdate).not.toHaveBeenCalled();
  });

  it('stays silent when the startup check fails, and reports a forced one', async () => {
    runtime.check.mockResolvedValue({ ok: false, code: 'check_failed' });
    const store = useAppUpdateStore();
    await store.init();
    expect(store.status).toBe('idle');
    expect(store.error).toBeNull();
    await store.checkForUpdate({ force: true });
    expect(store.status).toBe('error');
    expect(store.error).toBe('check_failed');
    runtime.check.mockReset();
    runtime.check.mockResolvedValue({ ok: true, value: { version: '1.7.0', size: 120 } });
  });

  it('downloads with progress, then restarts into the update', async () => {
    const store = useAppUpdateStore();
    await store.init();
    await store.startUpdate();
    expect(store.progress).toBe(0.5);
    expect(unsubscribe).toHaveBeenCalled();
    expect(runtime.install).toHaveBeenCalled();
    expect(store.status).toBe('installing');
  });

  it('goes back to available after a cancel', async () => {
    runtime.download.mockResolvedValueOnce({ ok: false, code: 'cancelled' });
    const store = useAppUpdateStore();
    await store.init();
    await store.startUpdate();
    expect(store.status).toBe('available');
    expect(store.error).toBeNull();
    expect(runtime.install).not.toHaveBeenCalled();
  });

  it('shows download_failed when the download fails', async () => {
    runtime.download.mockResolvedValueOnce({ ok: false, code: 'download_failed' });
    const store = useAppUpdateStore();
    await store.init();
    await store.startUpdate();
    expect(store.status).toBe('error');
    expect(store.error).toBe('download_failed');
  });

  it('reports a failed install instead of waiting on "Restarting…"', async () => {
    runtime.install.mockResolvedValueOnce({ ok: false, code: 'install_failed' });
    const store = useAppUpdateStore();
    await store.init();
    await store.startUpdate();
    expect(store.status).toBe('error');
    expect(store.error).toBe('install_failed');
    // The button now opens the release page, as the message says.
    expect(store.canAutoUpdate).toBe(false);
  });

  it('asks GitHub and opens the releases page when it cannot update itself', async () => {
    runtime.info.mockResolvedValueOnce({ enabled: true, version: '1.6.1', canAutoUpdate: false });
    vi.mocked(findUpdate).mockResolvedValueOnce({ version: '1.7.0', versionCode: 1_070_000, size: 120, notes: [] });
    const store = useAppUpdateStore();
    await store.init();
    expect(findUpdate).toHaveBeenCalledWith(1_060_100, undefined, 'linux');
    expect(runtime.check).not.toHaveBeenCalled();
    expect(store.canAutoUpdate).toBe(false);
    expect(store.status).toBe('available');
    await store.startUpdate();
    expect(runtime.openRelease).toHaveBeenCalled();
    expect(runtime.download).not.toHaveBeenCalled();
  });
});
