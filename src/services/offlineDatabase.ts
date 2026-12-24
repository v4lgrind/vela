import type { Marker, MediaItem } from '@/domain';
import { logger } from '@/utils/logger';

/**
 * Offline Database Service
 *
 * IndexedDB wrapper for storing downloaded media metadata and watch progress.
 * Provides a structured interface for offline content management.
 */

/** A downloaded item as the app uses it: always a domain snapshot and its server. */
export interface DownloadedMedia {
  itemId: string; // Primary key, with serverId
  /** Storage tag kept from the first schema ("Movie" | "Episode" | "MusicAlbum" | "Audio"). */
  type: "Movie" | "Episode" | "MusicAlbum" | "Audio";
  name: string;
  filePath: string;
  fileSize: number;
  downloadDate: number; // timestamp

  // Organization metadata
  seriesId?: string; // For episodes
  seriesName?: string;
  seasonId?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  albumId?: string; // For music tracks
  albumName?: string;
  libraryId?: string; // Library holding the item; backfilled while online

  /** Server the item was downloaded from (ids are only unique within a server). */
  serverId: string;
  /** Domain snapshot for offline pages and playback. */
  item: MediaItem;

  // Sidecar subtitle file for transcoded downloads
  subtitleFilePath?: string;
  subtitleLabel?: string;
  subtitleLanguage?: string;

  /** Intro/credits markers for offline skip-intro. */
  markers: Marker[];
}

/** A download: item ids are only unique within a server (Plex counts 1, 2, 3… on each). */
export type DownloadKey = Pick<DownloadedMedia, 'serverId' | 'itemId'>;

/** The key as one string, for maps, native download ids and saved metadata. */
export const downloadId = ({ serverId, itemId }: DownloadKey): string => `${serverId}:${itemId}`;

/**
 * A record as stored in IndexedDB. Records written before the multi-backend
 * model only have the Jellyfin DTO and its segments; `normalizeDownload`
 * (utils/offlineRecords) turns any record into a `DownloadedMedia`.
 */
export interface StoredDownload extends Omit<DownloadedMedia, 'serverId' | 'item' | 'markers'> {
  serverId?: string;
  item?: MediaItem;
  markers?: Marker[];
  /** @deprecated pre-domain records: Jellyfin BaseItemDto, kept until a later release. */
  jellyfinItem?: any;
  /** @deprecated pre-domain records: Jellyfin media segments in ticks. */
  introSegments?: Array<{ Type: string; StartTicks: number; EndTicks: number }>;
}

const STORAGE_TYPE: Partial<Record<MediaItem['kind'], DownloadedMedia['type']>> = {
  movie: 'Movie', episode: 'Episode', track: 'Audio', album: 'MusicAlbum',
};

/**
 * Build a download record from a domain item, filling in the series/album
 * organization fields for episodes and music tracks.
 * Shared by the download service and the native-download reconciliation.
 */
export function buildDownloadedMedia(
  item: MediaItem,
  serverId: string,
  filePath: string,
  fileSize: number,
  markers: Marker[] = [],
): DownloadedMedia {
  const media: DownloadedMedia = {
    itemId: item.id,
    type: STORAGE_TYPE[item.kind] ?? 'Movie',
    name: item.title || 'Unknown',
    filePath,
    fileSize,
    downloadDate: Date.now(),
    serverId,
    item,
    markers,
  };
  if (item.kind === 'episode') {
    Object.assign(media, {
      seriesId: item.seriesId, seriesName: item.seriesTitle, seasonId: item.seasonId,
      seasonNumber: item.seasonNumber, episodeNumber: item.episodeNumber,
    });
  } else if (item.kind === 'track') {
    Object.assign(media, { albumId: item.albumId, albumName: item.albumTitle });
  }
  return media;
}

/** Whose progress it is: an account (`ServerConnection.tokenKey`), on the server the item comes from. */
export interface ProgressOwner {
  accountKey: string;
  serverId: string;
}

export interface WatchProgress extends ProgressOwner {
  itemId: string; // Primary key, with its owner
  position: number; // seconds
  duration: number;
  percentage: number;
  completed: boolean;
  lastWatched: number; // timestamp
  synced: boolean; // Pushed to the server?
}

/** Stands for the server or account of a record written before they were stored: IndexedDB keys cannot be undefined. */
const UNKNOWN = '';

function createDownloads(db: IDBDatabase): IDBObjectStore {
  const store = db.createObjectStore("downloads", { keyPath: ["serverId", "itemId"] });
  for (const index of ["type", "seriesId", "seasonId", "downloadDate", "albumId"]) store.createIndex(index, index, { unique: false });
  return store;
}

function createWatchProgress(db: IDBDatabase): IDBObjectStore {
  const store = db.createObjectStore("watchProgress", { keyPath: ["accountKey", "serverId", "itemId"] });
  for (const index of ["synced", "lastWatched"]) store.createIndex(index, index, { unique: false });
  return store;
}

/**
 * First schema → current: both stores were keyed by item id alone. A key path
 * cannot change, so each store is read, then created again with its records.
 * One upgrade transaction: if anything fails, the old database stays as it was.
 */
function rekeyFirstSchema(db: IDBDatabase, transaction: IDBTransaction): void {
  const rekey = (name: string, create: (db: IDBDatabase) => IDBObjectStore, defaults: object) => {
    const read = transaction.objectStore(name).getAll();
    read.onsuccess = () => {
      db.deleteObjectStore(name);
      const store = create(db);
      for (const record of read.result) store.put({ ...defaults, ...record });
    };
  };
  rekey("downloads", createDownloads, { serverId: UNKNOWN });
  rekey("watchProgress", createWatchProgress, { accountKey: UNKNOWN, serverId: UNKNOWN });
}

class OfflineDatabase {
  private static instance: OfflineDatabase;
  private db: IDBDatabase | null = null;
  private _initPromise: Promise<void> | null = null;
  private readonly DB_NAME = "JellyfinOffline";
  private readonly DB_VERSION = 2;

  private constructor() {}

  public static getInstance(): OfflineDatabase {
    if (!OfflineDatabase.instance) {
      OfflineDatabase.instance = new OfflineDatabase();
    }
    return OfflineDatabase.instance;
  }

  /**
   * Initialize the database. Idempotent — safe to call multiple times or
   * concurrently; the underlying IDBDatabase is only opened once.
   */
  public async init(): Promise<void> {
    if (this.db) return;
    if (this._initPromise) return this._initPromise;

    if (typeof indexedDB === "undefined") {
      logger.warn("[OfflineDB] IndexedDB not available on this platform");
      return;
    }

    this._initPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.DB_NAME, this.DB_VERSION);

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to open database:", request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        logger.log("[OfflineDB] Database initialized");
        resolve();
      };

      request.onupgradeneeded = (event) => {
        if (event.oldVersion === 1) {
          rekeyFirstSchema(request.result, request.transaction!);
          return;
        }
        createDownloads(request.result);
        createWatchProgress(request.result);
      };
    });

    return this._initPromise;
  }

  /**
   * Lazily initialises the database and returns it.
   * Every public method calls this — no explicit init() needed by callers.
   */
  private async ensureDB(): Promise<IDBDatabase> {
    await this.init();
    if (!this.db) throw new Error("IndexedDB unavailable");
    return this.db;
  }

  // ==================== Downloads ====================

  public async addDownload(media: StoredDownload): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["downloads"], "readwrite");
      const store = transaction.objectStore("downloads");

      // Plain copy: records taken from the Pinia store carry reactive proxies
      // (item, markers) that IndexedDB cannot clone.
      const request = store.put(JSON.parse(JSON.stringify({ ...media, serverId: media.serverId ?? UNKNOWN })));

      request.onsuccess = () => {
        logger.log("[OfflineDB] Added download:", media.itemId);
        resolve();
      };

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to add download:", request.error);
        reject(request.error);
      };
    });
  }

  /**
   * Merge `patch` into a stored record in one transaction. Does nothing (false)
   * when the record is gone, so background updates never bring back a
   * download deleted meanwhile. A patch with another serverId moves the record.
   */
  public async patchDownload(key: DownloadKey, patch: Partial<StoredDownload>): Promise<boolean> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["downloads"], "readwrite");
      const store = transaction.objectStore("downloads");
      const read = store.get([key.serverId, key.itemId]);
      read.onsuccess = () => {
        if (!read.result) {
          resolve(false);
          return;
        }
        const next = { ...read.result, ...JSON.parse(JSON.stringify(patch)) };
        if (next.serverId !== key.serverId) store.delete([key.serverId, key.itemId]);
        const write = store.put(next);
        write.onsuccess = () => resolve(true);
        write.onerror = () => reject(write.error);
      };
      read.onerror = () => reject(read.error);
    });
  }

  public async getDownload(key: DownloadKey): Promise<StoredDownload | null> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["downloads"], "readonly");
      const store = transaction.objectStore("downloads");
      const request = store.get([key.serverId, key.itemId]);

      request.onsuccess = () => {
        resolve(request.result || null);
      };

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to get download:", request.error);
        reject(request.error);
      };
    });
  }

  public async getAllDownloads(): Promise<StoredDownload[]> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["downloads"], "readonly");
      const store = transaction.objectStore("downloads");
      const request = store.getAll();

      request.onsuccess = () => {
        resolve(request.result || []);
      };

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to get all downloads:", request.error);
        reject(request.error);
      };
    });
  }

  /** Shared reader for all "downloads by <index>" queries. */
  private async getDownloadsByIndex(
    indexName: "type" | "seriesId" | "seasonId" | "albumId",
    value: string,
  ): Promise<StoredDownload[]> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["downloads"], "readonly");
      const store = transaction.objectStore("downloads");
      const request = store.index(indexName).getAll(value);

      request.onsuccess = () => {
        resolve(request.result || []);
      };

      request.onerror = () => {
        logger.error(`[OfflineDB] Failed to get downloads by ${indexName}:`, request.error);
        reject(request.error);
      };
    });
  }

  public async getDownloadsByType(
    type: DownloadedMedia["type"],
  ): Promise<StoredDownload[]> {
    return this.getDownloadsByIndex("type", type);
  }

  public async getDownloadsBySeries(
    seriesId: string,
  ): Promise<StoredDownload[]> {
    return this.getDownloadsByIndex("seriesId", seriesId);
  }

  public async getDownloadsBySeason(
    seasonId: string,
  ): Promise<StoredDownload[]> {
    return this.getDownloadsByIndex("seasonId", seasonId);
  }

  public async getDownloadsByAlbum(
    albumId: string,
  ): Promise<StoredDownload[]> {
    return this.getDownloadsByIndex("albumId", albumId);
  }

  public async deleteDownload(key: DownloadKey): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["downloads"], "readwrite");
      const store = transaction.objectStore("downloads");
      const request = store.delete([key.serverId, key.itemId]);

      request.onsuccess = () => {
        logger.log("[OfflineDB] Deleted download:", downloadId(key));
        resolve();
      };

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to delete download:", request.error);
        reject(request.error);
      };
    });
  }

  // ==================== Watch Progress ====================

  public async saveWatchProgress(progress: WatchProgress): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["watchProgress"], "readwrite");
      const store = transaction.objectStore("watchProgress");
      const request = store.put(progress);

      request.onsuccess = () => {
        logger.log("[OfflineDB] Saved watch progress:", progress.itemId);
        resolve();
      };

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to save watch progress:", request.error);
        reject(request.error);
      };
    });
  }

  public async getWatchProgress(key: ProgressOwner & { itemId: string }): Promise<WatchProgress | null> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["watchProgress"], "readonly");
      const store = transaction.objectStore("watchProgress");
      const request = store.get([key.accountKey, key.serverId, key.itemId]);

      request.onsuccess = () => {
        resolve(request.result || null);
      };

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to get watch progress:", request.error);
        reject(request.error);
      };
    });
  }

  /** Progress of this account the server does not have yet. */
  public async getUnsyncedProgress(owner: ProgressOwner): Promise<WatchProgress[]> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["watchProgress"], "readonly");
      const store = transaction.objectStore("watchProgress");
      const request = store.getAll();

      request.onsuccess = () => {
        const all: WatchProgress[] = request.result || [];
        resolve(all.filter(p => !p.synced && p.accountKey === owner.accountKey && p.serverId === owner.serverId));
      };

      request.onerror = () => {
        logger.error("[OfflineDB] Failed to get unsynced progress:", request.error);
        reject(request.error);
      };
    });
  }

  /**
   * The server has `sent`. Read and written in one transaction, and left alone
   * when playback moved on during the request: the newer position is still to send.
   */
  public async markProgressSynced(sent: WatchProgress): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["watchProgress"], "readwrite");
      const store = transaction.objectStore("watchProgress");
      const read = store.get([sent.accountKey, sent.serverId, sent.itemId]);
      read.onsuccess = () => {
        if (read.result?.lastWatched === sent.lastWatched) store.put({ ...read.result, synced: true });
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Gives progress saved before accounts were stored to its owner. Without one
   * (`ownerOf` returns null) it stays aside, never sent: it could be anyone's.
   */
  public async adoptProgress(ownerOf: (itemId: string) => ProgressOwner | null): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["watchProgress"], "readwrite");
      const store = transaction.objectStore("watchProgress");
      const read = store.getAll();
      read.onsuccess = () => {
        const all: WatchProgress[] = read.result || [];
        for (const old of all.filter((p) => p.accountKey === UNKNOWN)) {
          const owner = ownerOf(old.itemId);
          if (!owner) continue;
          const next = { ...old, ...owner };
          const known = all.find((p) => p.accountKey === next.accountKey && p.serverId === next.serverId && p.itemId === next.itemId);
          store.delete([old.accountKey, old.serverId, old.itemId]);
          if (!known || known.lastWatched < next.lastWatched) store.put(next);
        }
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  public async clearAll(): Promise<void> {
    const db = await this.ensureDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(
        ["downloads", "watchProgress"],
        "readwrite",
      );

      transaction.objectStore("downloads").clear();
      transaction.objectStore("watchProgress").clear();

      transaction.oncomplete = () => {
        logger.log("[OfflineDB] Cleared all data");
        resolve();
      };

      transaction.onerror = () => {
        logger.error("[OfflineDB] Failed to clear data:", transaction.error);
        reject(transaction.error);
      };
    });
  }
}

// Export singleton instance
export const offlineDatabase = OfflineDatabase.getInstance();
