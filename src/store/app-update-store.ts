import { defineStore } from 'pinia';

import { App } from '@capacitor/app';

import { usePlatform } from '@/composables/usePlatform';
import type { AvailableUpdate } from '@/services/appUpdate';
import { platformUpdater, type Updater } from '@/services/updaters';
import { logger } from '@/utils/logger';

/** Background checks run at most this often; the Settings button always checks. */
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** Created by `init()`; not state, so it is neither reactive nor persisted. */
let updater: Updater | null = null;

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'available'
  | 'needsPermission'
  | 'downloading'
  | 'installing'
  | 'error';

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown })?.code;
  return typeof code === 'string' ? code : 'download_failed';
}

export const useAppUpdateStore = defineStore('appUpdate', {
  state: () => ({
    status: 'idle' as UpdateStatus,
    update: null as AvailableUpdate | null,
    /** Download progress, 0 to 1 (0 while the size is unknown). */
    progress: 0,
    error: null as string | null,
    installedVersion: '',
    installedCode: 0,
    /** The APK of `update` is in the cache: installing again needs no download. */
    downloaded: false,
    lastCheckedAt: 0,
    dismissedVersion: '',
    resumeListening: false,
    /** Desktop: updates are on for this build (packaged app). */
    enabled: false,
    /** false: the app cannot replace itself here, "Download" opens the release page. */
    canAutoUpdate: true,
  }),

  getters: {
    supported: (state) => {
      const { isAndroid, isDesktop } = usePlatform();
      return isAndroid || Boolean(isDesktop && state.enabled);
    },
    /** Show the startup sheet: an update the user hasn't put off yet. */
    shouldPrompt: (state) =>
      Boolean(state.update) && state.status !== 'idle' && state.update?.version !== state.dismissedVersion,
  },

  actions: {
    /** Reads the installed version, drops a stale update and checks GitHub if due. */
    async init() {
      updater = platformUpdater();
      const installed = await updater?.installed();
      if (!updater || !installed) return;
      this.enabled = true;
      this.canAutoUpdate = updater.canAutoUpdate;
      this.installedVersion = installed.version;
      this.installedCode = installed.code;
      if (this.update && this.update.versionCode <= this.installedCode) this.update = null;
      if (this.update) this.status = 'available';
      if (usePlatform().isAndroid) this.listenForResume();
      await this.checkForUpdate();
    },

    /** Background checks fail silently; a forced check (Settings) reports errors. */
    async checkForUpdate({ force = false } = {}) {
      if (!updater || !this.supported || this.status === 'checking' || this.status === 'downloading') return;
      if (!force && Date.now() - this.lastCheckedAt < CHECK_INTERVAL_MS) return;
      this.status = 'checking';
      this.error = null;
      try {
        const update = await updater.find(this.installedCode);
        if (update?.version !== this.update?.version) this.downloaded = false;
        this.update = update;
        this.lastCheckedAt = Date.now();
        this.status = update ? 'available' : 'upToDate';
      } catch (error) {
        logger.warn('[AppUpdate] Release check failed:', error);
        this.status = this.update ? 'available' : force ? 'error' : 'idle';
        if (force) this.error = 'check_failed';
      }
    },

    /** Asks for the install permission if needed, then downloads and installs. */
    async startUpdate() {
      if (!this.update || !updater) return;
      if (!this.canAutoUpdate) {
        await updater.openRelease();
        return;
      }
      if (!(await updater.hasInstallPermission())) {
        this.status = 'needsPermission';
        await updater.openPermissionSettings();
        return;
      }
      if (this.downloaded) await this.install();
      else await this.downloadAndInstall();
    },

    async downloadAndInstall() {
      if (!this.update || !updater) return;
      this.status = 'downloading';
      this.progress = 0;
      this.error = null;
      try {
        await updater.download(this.update, (fraction) => {
          this.progress = fraction;
        });
        this.downloaded = true;
        await this.install();
      } catch (error) {
        const code = errorCode(error);
        logger.warn('[AppUpdate] Download failed:', code, error);
        this.status = code === 'cancelled' ? 'available' : 'error';
        this.error = code === 'cancelled' ? null : code;
      }
    },

    async install() {
      this.status = 'installing';
      try {
        await updater?.install();
      } catch (error) {
        logger.warn('[AppUpdate] Install failed:', error);
        this.status = 'error';
        this.error = errorCode(error);
        // It will not install here: offer the release page instead.
        if (this.error === 'install_failed') this.canAutoUpdate = false;
      }
    },

    async cancel() {
      await updater?.cancel();
    },

    /** "Later": no more startup sheet for this version (Settings still offers it). */
    dismiss() {
      if (this.update) this.dismissedVersion = this.update.version;
    },

    /**
     * Back from the permission screen or a cancelled installer: continue if
     * the permission is now granted, otherwise offer the update again.
     */
    async onResume() {
      if (this.status === 'installing') this.status = 'available';
      if (this.status !== 'needsPermission' || !updater) return;
      if (await updater.hasInstallPermission()) await this.startUpdate();
      else this.status = 'available';
    },

    listenForResume() {
      if (this.resumeListening) return;
      this.resumeListening = true;
      void App.addListener('resume', () => void this.onResume());
    },
  },

  persist: { pick: ['update', 'lastCheckedAt', 'dismissedVersion'] },
});
