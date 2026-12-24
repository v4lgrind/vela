import { defineStore } from 'pinia';
import { offlineDetection } from '../services/offlineDetection';
import { usePreferencesStore } from './preferences-store';
import { buildDownloadedMedia, offlineDatabase } from '../services/offlineDatabase';
import type { DownloadedMedia, DownloadKey, ProgressOwner, WatchProgress } from '../services/offlineDatabase';
import { artworkResolverFor, buildOfflineArtworkTargets, downloadService } from '../services/downloadService';
import { syncService } from '../services/syncService';
import { usePlatform } from '@/composables/usePlatform';
import type { Marker, MediaBackend, MediaItem } from '@/domain';
import { needsNormalizing, normalizeDownload } from '@/utils/offlineRecords';
import { useLibrariesStore } from './libraries-store';
import { useSessionStore } from './session-store';
import { useMetadataCacheStore } from './metadata-cache-store';
import { Capacitor } from '@capacitor/core';
import { DownloadPlugin } from '@/plugins/DownloadPlugin';
import { logger } from '@/utils/logger';

/** Background jobs in flight: a second call joins the running one instead of racing it. */
const running = new Map<string, Promise<void>>();
function once(key: string, job: () => Promise<void>): Promise<void> {
  const current = running.get(key);
  if (current) return current;
  const started = job().finally(() => running.delete(key));
  running.set(key, started);
  return started;
}

interface DownloadedSeries {
  seriesId: string;
  seriesName: string;
  seasons: { seasonId: string; seasonNumber?: number; episodes: DownloadedMedia[] }[];
}

interface State {
  downloads: DownloadedMedia[];
  syncInProgress: boolean;
  lastSyncTime: number;
  initialized: boolean;
  offlineAssetsRefreshInProgress: boolean;
  offlineAssetsRefreshed: boolean;
}

export const useOfflineStore = defineStore('offline', {
  state: (): State => ({
    downloads: [],
    syncInProgress: false,
    lastSyncTime: 0,
    initialized: false,
    offlineAssetsRefreshInProgress: false,
    offlineAssetsRefreshed: false,
  }),

  persist: {
    pick: ['lastSyncTime'],
  },

  getters: {
    /**
     * Get online status from offline detection service
     */
    isOnline: () => offlineDetection.isOnline.value,

    /**
     * Get fully online status (device online AND offline mode not forced)
     */
    isFullyOnline: (state) => {
      if (!state.initialized) return true;
      const prefs = usePreferencesStore();
      if (prefs.forceOfflineMode) return false;
      return offlineDetection.isFullyOnline;
    },

    /**
     * Get downloads count
     */
    downloadCount: (state) => state.downloads.length,

    /**
     * Get total storage used (in bytes)
     */
    totalStorageUsed: (state) => {
      return state.downloads.reduce((total, download) => total + download.fileSize, 0);
    },

    /**
     * Downloads an item id stands for. Ids are only unique within a server:
     * online they are the signed-in server's; offline, another server's
     * download opens too, unless this server has one with the same id.
     */
    reachableDownloads(state): DownloadedMedia[] {
      const serverId = useSessionStore().active?.serverId;
      if (!serverId) return state.downloads;
      const own = state.downloads.filter((d) => d.serverId === serverId);
      if (this.isFullyOnline) return own;
      const taken = new Set(own.map((d) => d.itemId));
      const others = state.downloads.filter((d) => {
        if (d.serverId === serverId || taken.has(d.itemId)) return false;
        taken.add(d.itemId);
        return true;
      });
      return [...own, ...others];
    },

    /**
     * Get TV shows organized by series
     */
    tvShowsGrouped(): DownloadedSeries[] {
      const episodes = this.reachableDownloads.filter((d) => d.type === 'Episode');
      const seriesMap = new Map<string, any>();

      episodes.forEach((episode) => {
        if (!episode.seriesId || !episode.seriesName) return;

        if (!seriesMap.has(episode.seriesId)) {
          seriesMap.set(episode.seriesId, {
            seriesId: episode.seriesId,
            seriesName: episode.seriesName,
            serverId: episode.serverId,
            seasons: new Map<string, any>(),
          });
        }

        const series = seriesMap.get(episode.seriesId)!;
        if (series.serverId !== episode.serverId) return; // another server's series, same id

        if (episode.seasonId) {
          if (!series.seasons.has(episode.seasonId)) {
            series.seasons.set(episode.seasonId, {
              seasonId: episode.seasonId,
              seasonNumber: episode.seasonNumber,
              episodes: [],
            });
          }

          const season = series.seasons.get(episode.seasonId)!;
          season.episodes.push(episode);
        }
      });

      // Convert Maps to arrays and sort
      const result = Array.from(seriesMap.values()).map((series) => ({
        seriesId: series.seriesId,
        seriesName: series.seriesName,
        seasons: Array.from(series.seasons.values())
          .sort((a: any, b: any) => (a.seasonNumber || 0) - (b.seasonNumber || 0))
          .map((season: any) => ({
            seasonId: season.seasonId,
            seasonNumber: season.seasonNumber,
            episodes: season.episodes.sort(
              (a: DownloadedMedia, b: DownloadedMedia) =>
                (a.episodeNumber || 0) - (b.episodeNumber || 0)
            ),
          })),
      }));

      return result.sort((a: any, b: any) => a.seriesName.localeCompare(b.seriesName));
    },
  },

  actions: {
    /**
     * Initialize the offline store
     */
    async init() {
      try {
        // Initialize the database
        try {
          await offlineDatabase.init();
          logger.log('[OfflineStore] Database initialized');
        } catch (dbError) {
          logger.error('[OfflineStore] IndexedDB init failed (continuing without offline):', dbError);
          this.initialized = true;
          return;
        }

        // Load downloads from IndexedDB
        try {
          await this.loadDownloads();
        } catch (loadError) {
          logger.error('[OfflineStore] Failed to load downloads:', loadError);
        }

        // Recover downloads that completed natively while the app was killed
        try {
          await this.reconcileNativeDownloads();
        } catch (reconcileError) {
          logger.error('[OfflineStore] Reconcile failed:', reconcileError);
        }

        // Progress saved before it was filed by account
        try {
          await this.adoptProgress();
        } catch (progressError) {
          logger.error('[OfflineStore] Could not file the saved progress:', progressError);
        }

        // Setup auto-sync when coming back online
        try {
          this.setupAutoSync();
        } catch (syncError) {
          logger.error('[OfflineStore] Auto-sync setup failed:', syncError);
        }

        // Mark as initialized
        this.initialized = true;

        // Records saved before sizes and library ids were stored: fix them in the background.
        this.backfillSizes()
          .then(() => this.backfillLibraryIds())
          // Progress watched offline before the app was closed goes out now (then user data is refreshed).
          .then(() => this.syncWatchProgress())
          .then(() => this.cacheLibraryArtwork())
          .catch((error) => logger.error('[OfflineStore] Backfill failed:', error));
      } catch (error) {
        logger.error('[OfflineStore] Failed to initialize:', error);
        // Mark as initialized even on error to prevent UI crashes
        this.initialized = true;
      }
    },

    /**
     * Load downloads from IndexedDB
     */
    async loadDownloads() {
      try {
        const session = useSessionStore();
        const fallbackServerId = session.active?.serverId ?? '';
        const stored = await offlineDatabase.getAllDownloads();
        this.downloads = stored.map((record) => normalizeDownload(record, session.decodeStoredItem, fallbackServerId));
        // Records from before the domain model are converted once and saved in the current format.
        if (fallbackServerId) {
          for (const [i, media] of this.downloads.entries()) {
            if (!needsNormalizing(stored[i])) continue;
            // Under its stored key: a record without a server moves to the one it is given here.
            const key = { serverId: stored[i].serverId ?? '', itemId: media.itemId };
            await offlineDatabase.patchDownload(key, { item: media.item, serverId: media.serverId, markers: media.markers });
          }
        }
        logger.log(`[OfflineStore] Loaded ${this.downloads.length} downloads`);
      } catch (error) {
        logger.error('[OfflineStore] Failed to load downloads:', error);
      }
    },

    /** The signed-in server, with the downloads that came from it. */
    activeServer(): { backend: MediaBackend; downloads: DownloadedMedia[] } | null {
      const session = useSessionStore();
      const serverId = session.active?.serverId;
      if (!session.backend || !serverId || !this.isFullyOnline) return null;
      return { backend: session.backend, downloads: this.downloads.filter((d) => d.serverId === serverId) };
    },

    /**
     * Backfill full metadata and every local image required by existing
     * downloads. New downloads already perform the same work before completion.
     */
    async refreshOfflineAssets() {
      if (this.offlineAssetsRefreshInProgress || this.offlineAssetsRefreshed) return;
      const server = this.activeServer();
      if (!server) return;
      const { backend } = server;
      const resolve = artworkResolverFor(backend);
      this.offlineAssetsRefreshInProgress = true;
      let complete = true;
      try {
        for (const download of server.downloads) {
          let item = download.item;
          try {
            item = await backend.catalog.item(download.itemId);
            await offlineDatabase.patchDownload(download, { item });
          } catch (error) {
            complete = false;
            logger.warn('[OfflineStore] Could not refresh downloaded metadata:', download.itemId, error);
          }
          await downloadService.cacheArtwork(buildOfflineArtworkTargets(item), resolve);
          if (item.kind === 'episode') complete = await this.refreshParents(item, backend) && complete;
        }
        await this.loadDownloads();
        this.offlineAssetsRefreshed = complete;
      } finally {
        this.offlineAssetsRefreshInProgress = false;
      }
    },

    /** Series and season of an episode, cached with their artwork for offline pages. */
    async refreshParents(episode: MediaItem & { kind: 'episode' }, backend: MediaBackend): Promise<boolean> {
      const metadataCache = useMetadataCacheStore();
      let complete = true;
      for (const parentId of [episode.seriesId, episode.seasonId].filter((id): id is string => !!id)) {
        let parent = metadataCache.get(parentId, true);
        if (!parent) {
          try {
            parent = await backend.catalog.item(parentId);
            metadataCache.set(parent);
          } catch (error) {
            complete = false;
            logger.warn('[OfflineStore] Could not refresh parent metadata:', parentId, error);
            continue;
          }
        }
        await downloadService.cacheArtwork(buildOfflineArtworkTargets(parent), artworkResolverFor(backend));
      }
      return complete;
    },

    /**
     * Recover downloads that completed natively (DownloadService) while the JS
     * layer was not running. The native service persists a "dl_done" list; we
     * drain it here, reconstruct the DB record from localStorage metadata saved
     * before the enqueue call, and save it to IndexedDB.
     */
    async reconcileNativeDownloads() {
      if (!Capacitor.isNativePlatform()) return;
      const { items } = await DownloadPlugin.getPendingCompletions();
      if (items.length === 0) return;
      logger.log(`[OfflineStore] Reconciling ${items.length} natively-completed download(s)`);
      for (const item of items) {
        try {
          const savedStr = localStorage.getItem(`dl_meta_${item.itemId}`);
          if (!savedStr) {
            // Removed once the download is recorded: nothing to recover.
            logger.log('[OfflineStore] Already recorded:', item.itemId);
            continue;
          }
          const saved = JSON.parse(savedStr) as {
            item?: MediaItem; serverId?: string; markers?: Marker[]; metadata?: unknown; filePath: string;
          };
          // Downloads started by a pre-domain version saved the Jellyfin DTO instead.
          const session = useSessionStore();
          const downloaded = saved.item ?? session.decodeStoredItem(saved.metadata);
          const serverId = saved.serverId ?? session.active?.serverId ?? '';
          const media = buildDownloadedMedia(downloaded, serverId, item.filePath || saved.filePath, item.fileSize, saved.markers ?? []);
          if (!await offlineDatabase.getDownload(media)) await offlineDatabase.addDownload(media);
          localStorage.removeItem(`dl_meta_${item.itemId}`);
          logger.log('[OfflineStore] Reconciled:', downloaded.title);
        } catch (e) {
          logger.error('[OfflineStore] Failed to reconcile item', item.itemId, e);
        }
      }
      await this.loadDownloads();
    },

    /**
     * Add a download
     */
    async addDownload(media: DownloadedMedia) {
      try {
        await offlineDatabase.addDownload(media);
        await this.loadDownloads(); // Refresh from database
        logger.log('[OfflineStore] Added download:', media.itemId);
      } catch (error) {
        logger.error('[OfflineStore] Failed to add download:', error);
        throw error;
      }
    },

    /**
     * Remove a download
     */
    async removeDownload(key: DownloadKey) {
      try {
        await offlineDatabase.deleteDownload(key);
        await this.loadDownloads(); // Refresh from database
        logger.log('[OfflineStore] Removed download:', key.itemId);
      } catch (error) {
        logger.error('[OfflineStore] Failed to remove download:', error);
        throw error;
      }
    },

    /**
     * Check if an item is downloaded
     */
    isItemDownloaded(itemId: string): boolean {
      return this.reachableDownloads.some((d) => d.itemId === itemId);
    },

    /**
     * Get a specific download
     */
    getDownload(itemId: string): DownloadedMedia | undefined {
      return this.reachableDownloads.find((d) => d.itemId === itemId);
    },

    /**
     * Whose progress a download of `serverId` is: the profile signed in or,
     * for another server, its only saved account. With several, nobody can
     * tell: it stays with the current account on this device, never sent.
     */
    progressOwner(serverId: string): ProgressOwner {
      const { active, connections } = useSessionStore();
      const accounts = active?.serverId === serverId ? [active] : connections.filter((c) => c.serverId === serverId);
      return { serverId, accountKey: (accounts.length === 1 ? accounts[0] : active)?.tokenKey ?? '' };
    },

    progressOf(download: DownloadKey): Promise<WatchProgress | null> {
      return offlineDatabase.getWatchProgress({ ...this.progressOwner(download.serverId), itemId: download.itemId });
    },

    saveProgress(download: DownloadKey, progress: Pick<WatchProgress, 'position' | 'duration' | 'percentage' | 'completed'>): Promise<void> {
      return offlineDatabase.saveWatchProgress({
        ...progress, ...this.progressOwner(download.serverId), itemId: download.itemId, lastWatched: Date.now(), synced: false,
      });
    },

    /** Progress saved by earlier versions had no account: it goes to the one in use, on the server of its download. */
    async adoptProgress() {
      const { active, connections } = useSessionStore();
      if (!active) return;
      const isOnlyServer = connections.every((c) => c.serverId === active.serverId);
      const serverOf = new Map(this.downloads.map((d) => [d.itemId, d.serverId]));
      await offlineDatabase.adoptProgress((itemId) => {
        const serverId = serverOf.get(itemId) ?? (isOnlyServer ? active.serverId : undefined);
        return serverId ? this.progressOwner(serverId) : null;
      });
    },

    /** Library tiles are cached so the library list still has its images offline. No offline mode on television. */
    async cacheLibraryArtwork() {
      if (usePlatform().isTv) return;
      const server = this.activeServer();
      if (!server) return;
      const targets = useLibrariesStore().libraries.flatMap((library) => (library.images.poster
        ? [{ itemId: library.id, imageType: 'Primary' as const, ref: library.images.poster, maxWidth: 800 }]
        : []));
      await downloadService.cacheArtwork(targets, artworkResolverFor(server.backend));
    },

    /** Library of each download, from its server, for records that lack it (online only). */
    backfillLibraryIds(): Promise<void> {
      return once('libraryIds', async () => {
        const server = this.activeServer();
        if (!server) return;
        const missing = server.downloads.filter((download) => !download.libraryId);
        if (!missing.length) return;
        for (const download of missing) {
          try {
            const libraryId = await server.backend.catalog.libraryOf(download.itemId);
            if (libraryId) await offlineDatabase.patchDownload(download, { libraryId });
          } catch (error) {
            logger.warn('[OfflineStore] Could not find the library of', download.itemId, error);
          }
        }
        await this.loadDownloads();
      });
    },

    /**
     * Fresh user data (position, played, last played date) for every download,
     * so progress made on another device shows offline too (online only).
     */
    async refreshDownloadedUserData() {
      const server = this.activeServer();
      if (!server?.downloads.length) return;
      try {
        const fresh = new Map((await server.backend.catalog.items(server.downloads.map((d) => d.itemId))).map((item) => [item.id, item.user]));
        for (const download of server.downloads) {
          const user = fresh.get(download.itemId);
          if (user) await offlineDatabase.patchDownload(download, { item: { ...download.item, user } });
        }
        await this.loadDownloads();
      } catch (error) {
        logger.warn('[OfflineStore] Could not refresh the user data of downloads:', error);
      }
    },

    /** Real size of Android downloads recorded as 0 B (content:// files can't be stat'ed). */
    async backfillSizes() {
      if (!Capacitor.isNativePlatform()) return;
      const missing = this.downloads.filter((download) => !download.fileSize && download.filePath.startsWith('content://'));
      if (!missing.length) return;
      for (const download of missing) {
        try {
          const { size } = await DownloadPlugin.size({ uri: download.filePath });
          await offlineDatabase.patchDownload(download, { fileSize: size });
        } catch (error) {
          logger.warn('[OfflineStore] Could not read the size of', download.itemId, error);
        }
      }
      await this.loadDownloads();
    },

    /**
     * Setup auto-sync when coming back online
     */
    setupAutoSync() {
      // Watch for online status changes
      let previousOnlineStatus = offlineDetection.isFullyOnline;

      setInterval(() => {
        const currentOnlineStatus = this.isFullyOnline;

        // Detect transition from offline to online
        if (!previousOnlineStatus && currentOnlineStatus) {
          logger.log('[OfflineStore] Back online, triggering sync...');
          this.syncWatchProgress();
          this.backfillLibraryIds();
        }

        previousOnlineStatus = currentOnlineStatus;
      }, 1000); // Check every second
    },

    /**
     * Send the signed-in account's watch progress to its server
     */
    async syncWatchProgress() {
      if (this.syncInProgress || !this.isFullyOnline || !offlineDetection.isFullyOnline) {
        logger.log('[OfflineStore] Skipping sync (already in progress or offline)');
        return;
      }
      const session = useSessionStore();
      if (!session.backend || !session.active) return;
      const { serverId, tokenKey } = session.active;
      this.syncInProgress = true;
      try {
        const result = await syncService.syncWatchProgress(session.backend, { accountKey: tokenKey, serverId });
        this.lastSyncTime = Date.now();
        logger.log(`[OfflineStore] Sync complete: ${result.synced} synced, ${result.kept} kept, ${result.failed} failed`);
        await this.refreshDownloadedUserData();
      } catch (error) {
        logger.error('[OfflineStore] Sync failed:', error);
      } finally {
        this.syncInProgress = false;
      }
    },

    /**
     * Clear all offline data
     */
    async clearAllData() {
      try {
        await offlineDatabase.clearAll();
        await this.loadDownloads();
        this.lastSyncTime = 0;
        logger.log('[OfflineStore] Cleared all offline data');
      } catch (error) {
        logger.error('[OfflineStore] Failed to clear data:', error);
        throw error;
      }
    },
  },
});
