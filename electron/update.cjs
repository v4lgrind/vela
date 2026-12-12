/**
 * In-app updates for the packaged desktop app, driven by the renderer's update
 * sheet: electron-updater never checks, downloads or installs on its own.
 *
 * Every method resolves to a plain result instead of throwing, because errors
 * lose their properties on their way through IPC.
 */

const RELEASES_URL = "https://github.com/v4lgrind/vela/releases/latest";

const PLATFORM_FILE = { win32: ".exe", linux: ".AppImage" };

function ok(value) {
  return { ok: true, value };
}

function failure(code) {
  return { ok: false, code };
}

function defaultCancellationToken() {
  const { CancellationToken } = require("electron-updater");
  return new CancellationToken();
}

/** Windows always; Linux only from an AppImage, the one Linux format we can replace. */
function canAutoUpdateOn(platform, env) {
  if (platform === "win32") return true;
  return platform === "linux" && Boolean(env.APPIMAGE);
}

function fileSize(updateInfo, platform) {
  const files = updateInfo.files ?? [];
  const suffix = PLATFORM_FILE[platform];
  const file = files.find((entry) => suffix && entry.url.endsWith(suffix)) ?? files[0];
  return file?.size ?? 0;
}

function configure(autoUpdater, channel) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = channel === "prerelease";
  autoUpdater.logger = console;
}

function createUpdateController({
  autoUpdater,
  app,
  shell,
  env = process.env,
  platform = process.platform,
  channel,
  createCancellationToken = defaultCancellationToken,
}) {
  const enabled = app.isPackaged;
  const canAutoUpdate = canAutoUpdateOn(platform, env);
  let checked = false;
  let downloaded = false;
  let token = null;
  let pending = null;
  let progressListener = null;

  if (enabled) configure(autoUpdater, channel);
  autoUpdater.on("download-progress", ({ transferred, total }) => progressListener?.({ transferred, total }));

  async function check() {
    // Outside an AppImage electron-updater skips the check and reports nothing:
    // the renderer then asks GitHub itself and offers the release page.
    if (!enabled || !canAutoUpdate) return failure("unsupported");
    try {
      const result = await autoUpdater.checkForUpdates();
      checked = true;
      if (!result?.isUpdateAvailable) return ok(null);
      const { version } = result.updateInfo;
      return ok({ version, size: fileSize(result.updateInfo, platform) });
    } catch (error) {
      console.warn("[update] check failed:", error);
      return failure("check_failed");
    }
  }

  async function runDownload() {
    if (!checked) {
      const checkResult = await check();
      if (!checkResult.ok) return checkResult;
    }
    token = createCancellationToken();
    const ownToken = token;
    try {
      await autoUpdater.downloadUpdate(ownToken);
      downloaded = true;
      return ok(null);
    } catch (error) {
      if (ownToken.cancelled) return failure("cancelled");
      console.warn("[update] download failed:", error);
      return failure("download_failed");
    }
  }

  function download(onProgress) {
    progressListener = onProgress;
    if (!enabled || !canAutoUpdate) return Promise.resolve(failure("unsupported"));
    if (!pending) {
      pending = runDownload().finally(() => {
        pending = null;
        token = null;
      });
    }
    return pending;
  }

  return {
    info: () => ({ enabled, version: app.getVersion(), canAutoUpdate }),
    check,
    download,
    cancel: () => token?.cancel(),
    install() {
      if (downloaded) autoUpdater.quitAndInstall(true, true);
    },
    openRelease: () => shell.openExternal(RELEASES_URL),
  };
}

/** Exposes the controller to the renderer (see electron/preload.cjs). */
function registerUpdateIpc(ipcMain, controller, getWebContents) {
  const sendProgress = (progress) => getWebContents()?.send("update:progress", progress);
  ipcMain.handle("update:info", () => controller.info());
  ipcMain.handle("update:check", () => controller.check());
  ipcMain.handle("update:download", () => controller.download(sendProgress));
  ipcMain.handle("update:cancel", () => controller.cancel());
  ipcMain.handle("update:install", () => controller.install());
  ipcMain.handle("update:open-release", () => controller.openRelease());
}

module.exports = { createUpdateController, registerUpdateIpc, RELEASES_URL };
