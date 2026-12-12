import { App } from '@capacitor/app';

import { usePlatform } from '@/composables/usePlatform';
import { AppUpdate } from '@/plugins/AppUpdatePlugin';
import { findUpdate, latestReleaseNotes, versionCodeOf, type AvailableUpdate } from '@/services/appUpdate';

/**
 * What the update store needs from a platform: Android installs APKs through
 * the AppUpdate plugin, the desktop app through electron-updater (see
 * electron/update.cjs). Failures reject with `{ code }`.
 */
export interface Updater {
  /** null: updates are off for this build. */
  installed(): Promise<{ version: string; code: number } | null>;
  find(installedCode: number): Promise<AvailableUpdate | null>;
  /** false: no in-app install, `openRelease` instead. Known after `installed()`. */
  readonly canAutoUpdate: boolean;
  hasInstallPermission(): Promise<boolean>;
  openPermissionSettings(): Promise<void>;
  download(update: AvailableUpdate, onProgress: (fraction: number) => void): Promise<void>;
  cancel(): Promise<void>;
  install(): Promise<void>;
  openRelease(): Promise<void>;
}

const fraction = (done: number, total: number) => (total > 0 ? Math.min(done / total, 1) : 0);

export function androidUpdater(): Updater {
  return {
    canAutoUpdate: true,
    async installed() {
      const info = await App.getInfo();
      return { version: info.version, code: Number(info.build) || 0 };
    },
    find: (installedCode) => findUpdate(installedCode),
    hasInstallPermission: async () => (await AppUpdate.canInstall()).allowed,
    openPermissionSettings: () => AppUpdate.openInstallSettings(),
    async download(update, onProgress) {
      const listener = await AppUpdate.addListener('downloadProgress', ({ received, total }) =>
        onProgress(fraction(received, total)),
      );
      try {
        await AppUpdate.download({ url: update.apkUrl ?? '' });
      } finally {
        await listener.remove();
      }
    },
    cancel: () => AppUpdate.cancelDownload(),
    install: () => AppUpdate.install(),
    openRelease: async () => {},
  };
}

function unwrap<T>(result: DesktopUpdateResult<T>): T {
  if (!result.ok) throw { code: result.code };
  return result.value;
}

export function desktopUpdater(runtime: DesktopUpdateRuntime, target: 'windows' | 'linux'): Updater {
  let canAutoUpdate = true;

  /** electron-updater decides (it installs); GitHub only provides the notes. */
  async function findWithElectronUpdater(): Promise<AvailableUpdate | null> {
    const candidate = unwrap(await runtime.check());
    if (!candidate) return null;
    return {
      version: candidate.version,
      versionCode: versionCodeOf(candidate.version) ?? 0,
      size: candidate.size,
      notes: await latestReleaseNotes(candidate.version),
    };
  }

  return {
    get canAutoUpdate() {
      return canAutoUpdate;
    },
    async installed() {
      const info = await runtime.info();
      if (!info.enabled) return null;
      canAutoUpdate = info.canAutoUpdate;
      return { version: info.version, code: versionCodeOf(info.version) ?? 0 };
    },
    // Without auto-update electron-updater cannot check either: ask GitHub.
    find: (installedCode) =>
      canAutoUpdate ? findWithElectronUpdater() : findUpdate(installedCode, undefined, target),
    hasInstallPermission: async () => true,
    openPermissionSettings: async () => {},
    async download(_update, onProgress) {
      const unsubscribe = runtime.onProgress(({ transferred, total }) => onProgress(fraction(transferred, total)));
      try {
        unwrap(await runtime.download());
      } finally {
        unsubscribe();
      }
    },
    cancel: () => runtime.cancel(),
    install: async () => {
      unwrap(await runtime.install());
    },
    openRelease: () => runtime.openRelease(),
  };
}

/** The updater of this platform, or null in a plain browser (dev server). */
export function platformUpdater(): Updater | null {
  const { isAndroid, isDesktop, platform } = usePlatform();
  if (isAndroid) return androidUpdater();
  const runtime = window.desktopRuntime?.update;
  if (isDesktop && runtime && (platform === 'windows' || platform === 'linux')) return desktopUpdater(runtime, platform);
  return null;
}
