/**
 * In-app updates for the packaged desktop app, driven by the renderer's update
 * sheet: electron-updater never checks, downloads or installs on its own.
 *
 * Every method resolves to a plain result instead of throwing, because errors
 * lose their properties on their way through IPC.
 */

const fs = require("node:fs");
const path = require("node:path");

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

function isWritable(dir) {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Windows always; Linux only from an AppImage (the one Linux format we can
 * replace) whose folder we may write to, e.g. not a root-owned /opt.
 */
function canAutoUpdateOn(platform, env, canWrite) {
  if (platform === "win32") return true;
  return platform === "linux" && Boolean(env.APPIMAGE) && canWrite(path.dirname(env.APPIMAGE));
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
  canWrite = isWritable,
  createCancellationToken = defaultCancellationToken,
}) {
  const enabled = app.isPackaged;
  const canAutoUpdate = canAutoUpdateOn(platform, env, canWrite);
  let checked = false;
  let downloaded = false;
  let token = null;
  let pending = null;
  let progressListener = null;
  let installError = null;

  if (enabled) configure(autoUpdater, channel);
  autoUpdater.on("download-progress", ({ transferred, total }) => progressListener?.({ transferred, total }));
  // electron-updater reports install failures (and others) as "error" events:
  // without a listener they throw instead.
  autoUpdater.on("error", (error) => {
    installError = error;
    console.warn("[update] electron-updater error:", error);
  });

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

  /** quitAndInstall returns nothing: a failure only shows as an "error" event (or a throw). */
  function install() {
    if (!downloaded) return failure("install_failed");
    installError = null;
    try {
      autoUpdater.quitAndInstall(true, true);
    } catch (error) {
      installError = error;
    }
    return installError ? failure("install_failed") : ok(null);
  }

  return {
    info: () => ({ enabled, version: app.getVersion(), canAutoUpdate }),
    check,
    download,
    cancel: () => token?.cancel(),
    install,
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
