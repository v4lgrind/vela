import { EventEmitter } from 'node:events';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createUpdateController, RELEASES_URL } from './update.cjs';

interface FakeToken {
  cancelled: boolean;
  cancel(): void;
}

class FakeUpdater extends EventEmitter {
  autoDownload = true;
  autoInstallOnAppQuit = true;
  allowPrerelease = false;
  logger: unknown = null;
  checkForUpdates = vi.fn(async () => ({
    isUpdateAvailable: true,
    updateInfo: {
      version: '1.7.0',
      files: [
        { url: 'Vela-1.7.0-windows-x64.exe', size: 90 },
        { url: 'Vela-1.7.0-linux-x86_64.AppImage', size: 120 },
      ],
    },
  }));
  downloadUpdate = vi.fn(async (_token: FakeToken) => ['/tmp/update']);
  quitAndInstall = vi.fn();
}

let updater: FakeUpdater;
let tokens: FakeToken[];
const shell = { openExternal: vi.fn(async () => {}) };

function controller(overrides: Record<string, unknown> = {}) {
  return createUpdateController({
    autoUpdater: updater,
    app: { isPackaged: true, getVersion: () => '1.6.1' },
    shell,
    env: { APPIMAGE: '/home/me/Vela.AppImage' },
    platform: 'linux',
    channel: undefined,
    canWrite: () => true,
    createCancellationToken: () => {
      const token = { cancelled: false, cancel: () => { token.cancelled = true; } };
      tokens.push(token);
      return token;
    },
    ...overrides,
  });
}

/** A download that only settles when the test says so, failing if its token was cancelled. */
function pendingDownload() {
  let finish: () => void = () => {};
  updater.downloadUpdate.mockImplementation(
    (token: FakeToken) =>
      new Promise((resolve, reject) => {
        finish = () => (token.cancelled ? reject(new Error('cancelled')) : resolve(['/tmp/update']));
        const original = token.cancel;
        token.cancel = () => { original(); finish(); };
      }),
  );
  return { finish: () => finish() };
}

describe('desktop update controller', () => {
  beforeEach(() => {
    updater = new FakeUpdater();
    tokens = [];
    vi.clearAllMocks();
  });

  it('configures electron-updater to do nothing on its own', () => {
    controller();
    expect(updater.autoDownload).toBe(false);
    expect(updater.autoInstallOnAppQuit).toBe(false);
    expect(updater.allowPrerelease).toBe(false);

    const prereleaseUpdater = new FakeUpdater();
    controller({ autoUpdater: prereleaseUpdater, channel: 'prerelease' });
    expect(prereleaseUpdater.allowPrerelease).toBe(true);
  });

  it('is off outside a packaged build', async () => {
    const update = controller({ app: { isPackaged: false, getVersion: () => '0.1.0' } });
    expect(update.info().enabled).toBe(false);
    expect(await update.check()).toEqual({ ok: false, code: 'unsupported' });
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
  });

  it('auto-updates on Windows, and on Linux only from an AppImage', () => {
    expect(controller({ platform: 'win32', env: {} }).info().canAutoUpdate).toBe(true);
    expect(controller({ platform: 'linux' }).info().canAutoUpdate).toBe(true);
    expect(controller({ platform: 'linux', env: {} }).info().canAutoUpdate).toBe(false);
    expect(controller().info()).toEqual({ enabled: true, version: '1.6.1', canAutoUpdate: true });
  });

  /** electron-updater skips the check outside an AppImage and would report "up to date". */
  it('leaves the check to the renderer when it cannot update this install', async () => {
    expect(await controller({ env: {} }).check()).toEqual({ ok: false, code: 'unsupported' });
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
  });

  it("reports the newer version and the size of this platform's file", async () => {
    expect(await controller().check()).toEqual({ ok: true, value: { version: '1.7.0', size: 120 } });
    expect(await controller({ platform: 'win32' }).check()).toEqual({ ok: true, value: { version: '1.7.0', size: 90 } });
  });

  it('reports no update when up to date', async () => {
    updater.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: false, updateInfo: { version: '1.6.1', files: [] } });
    expect(await controller().check()).toEqual({ ok: true, value: null });
  });

  it('turns a failed check into check_failed', async () => {
    updater.checkForUpdates.mockRejectedValueOnce(new Error('404 latest-linux.yml'));
    expect(await controller().check()).toEqual({ ok: false, code: 'check_failed' });
  });

  it('downloads with progress', async () => {
    const onProgress = vi.fn();
    updater.downloadUpdate.mockImplementationOnce(async () => {
      updater.emit('download-progress', { transferred: 5, total: 10, percent: 50 });
      return ['/tmp/update'];
    });
    const update = controller();
    await update.check();
    expect(await update.download(onProgress)).toEqual({ ok: true, value: null });
    expect(updater.downloadUpdate).toHaveBeenCalledWith(tokens[0]);
    expect(onProgress).toHaveBeenCalledWith({ transferred: 5, total: 10 });
  });

  it('checks first when download is called without a check', async () => {
    await controller().download(vi.fn());
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(updater.checkForUpdates.mock.invocationCallOrder[0]).toBeLessThan(
      updater.downloadUpdate.mock.invocationCallOrder[0],
    );
  });

  it('shares one download between two clicks', async () => {
    const update = controller();
    await update.check();
    const download = pendingDownload();
    const first = update.download(vi.fn());
    const second = update.download(vi.fn());
    await vi.waitFor(() => expect(updater.downloadUpdate).toHaveBeenCalled());
    download.finish();
    expect(await first).toEqual({ ok: true, value: null });
    expect(await second).toEqual({ ok: true, value: null });
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
  });

  it('reports a cancelled download as cancelled, and can start again', async () => {
    const update = controller();
    await update.check();
    pendingDownload();
    const first = update.download(vi.fn());
    await vi.waitFor(() => expect(updater.downloadUpdate).toHaveBeenCalled());
    update.cancel();
    expect(await first).toEqual({ ok: false, code: 'cancelled' });

    updater.downloadUpdate.mockResolvedValueOnce(['/tmp/update']);
    expect(await update.download(vi.fn())).toEqual({ ok: true, value: null });
    expect(tokens).toHaveLength(2);
    expect(updater.downloadUpdate).toHaveBeenLastCalledWith(tokens[1]);
  });

  it('turns other download failures into download_failed', async () => {
    updater.downloadUpdate.mockRejectedValueOnce(new Error('sha512 checksum mismatch'));
    expect(await controller().download(vi.fn())).toEqual({ ok: false, code: 'download_failed' });
  });

  it('installs silently and relaunches, only after a finished download', async () => {
    updater.quitAndInstall.mockReturnValue(true);
    const update = controller();
    expect(update.install()).toEqual({ ok: false, code: 'install_failed' });
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    await update.download(vi.fn());
    expect(update.install()).toEqual({ ok: true, value: null });
    expect(updater.quitAndInstall).toHaveBeenCalledWith(true, true);
  });

  /** electron-updater emits "error" when it cannot install: unheard, that throws through IPC. */
  it('reports an install that fails or is refused as install_failed', async () => {
    const update = controller();
    await update.download(vi.fn());
    updater.quitAndInstall.mockImplementationOnce(() => {
      updater.emit('error', new Error('EACCES: permission denied, unlink /opt/Vela.AppImage'));
      return false;
    });
    expect(update.install()).toEqual({ ok: false, code: 'install_failed' });
    updater.quitAndInstall.mockImplementationOnce(() => {
      throw new Error('EACCES');
    });
    expect(update.install()).toEqual({ ok: false, code: 'install_failed' });
  });

  it('falls back to the releases page when the AppImage folder is read-only', () => {
    const canWrite = vi.fn(() => false);
    expect(controller({ canWrite }).info().canAutoUpdate).toBe(false);
    expect(canWrite).toHaveBeenCalledWith('/home/me');
  });

  it('opens only the fixed releases page', async () => {
    await controller().openRelease();
    expect(RELEASES_URL).toBe('https://github.com/v4lgrind/vela/releases/latest');
    expect(shell.openExternal).toHaveBeenCalledWith(RELEASES_URL);
  });
});
