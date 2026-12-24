import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

import { downloadService } from '@/services/downloadService';
import { offlineDatabase, type StoredDownload } from '@/services/offlineDatabase';
import { syncService } from '@/services/syncService';

import { useOfflineStore } from './offline-store';
import { usePreferencesStore } from './preferences-store';

const getPendingCompletions = vi.hoisted(() => vi.fn());
vi.mock('@/plugins/DownloadPlugin', () => ({ DownloadPlugin: { getPendingCompletions } }));
const network = vi.hoisted(() => ({ isFullyOnline: true, isOnline: { value: true } }));
vi.mock('@/services/offlineDetection', () => ({ offlineDetection: network }));
vi.mock('@/services/syncService', () => ({ syncService: { syncWatchProgress: vi.fn(async () => ({ synced: 0, failed: 0, kept: 0 })) } }));
vi.mock('@/services/downloadService', () => ({ artworkResolverFor: vi.fn(), downloadService: { cacheArtwork: vi.fn(), cacheArtworkById: vi.fn(), cacheArtworkForMetadata: vi.fn() } }));
const platform = vi.hoisted(() => ({ isTv: false }));
vi.mock('@/composables/usePlatform', () => ({ usePlatform: () => platform }));
const libraryOf = vi.fn();
const ME = { serverId: 'srv', tokenKey: 'plex:srv:me' };
const KID = { serverId: 'srv', tokenKey: 'plex:srv:kid' };
const ELSEWHERE = { serverId: 'other', tokenKey: 'plex:other:me' };
const session = reactive({
  backend: { catalog: { libraryOf, items: vi.fn(async () => []) } },
  active: ME,
  connections: [ME],
  decodeStoredItem: (raw: { Id: string }) => ({ id: raw.Id, kind: 'track', title: raw.Id, genres: [], studios: [], images: {}, user: {} }),
});
vi.mock('./session-store', () => ({ useSessionStore: () => session }));
vi.mock('./libraries-store', () => ({ useLibrariesStore: () => ({ libraries: [] }) }));

const track = (itemId: string, over: Partial<StoredDownload> = {}): StoredDownload => ({
  itemId, type: 'Audio', name: itemId, filePath: `content://${itemId}`, fileSize: 1, downloadDate: 0, jellyfinItem: { Id: itemId }, ...over,
});
const storedIds = async () => (await offlineDatabase.getAllDownloads()).map((d) => `${d.serverId}:${d.itemId}`);

async function openWith(...records: StoredDownload[]) {
  for (const record of records) await offlineDatabase.addDownload(record);
  const store = useOfflineStore();
  store.initialized = true;
  await store.loadDownloads();
  return store;
}

beforeEach(async () => {
  localStorage.clear();
  setActivePinia(createPinia());
  await offlineDatabase.clearAll();
  network.isFullyOnline = true;
  session.active = ME;
  session.connections = [ME];
  vi.clearAllMocks();
});

describe('offline store background work', () => {
  it('does not bring back a download deleted during a backfill', async () => {
    const store = await openWith(track('a'));
    let answer!: (id: string) => void;
    libraryOf.mockReturnValue(new Promise((resolve) => { answer = resolve; }));

    const backfill = store.backfillLibraryIds();
    await store.removeDownload({ serverId: 'srv', itemId: 'a' });
    answer('music');
    await backfill;

    expect(await storedIds()).toEqual([]);
  });

  it('runs one library backfill at a time', async () => {
    const store = await openWith(track('a'));
    libraryOf.mockResolvedValue('music');

    await Promise.all([store.backfillLibraryIds(), store.backfillLibraryIds()]);

    expect(libraryOf).toHaveBeenCalledTimes(1);
    expect((await offlineDatabase.getDownload({ serverId: 'srv', itemId: 'a' }))?.libraryId).toBe('music');
  });

  it('pushes offline progress when the app starts online', async () => {
    const store = useOfflineStore();
    await store.init();
    await vi.waitFor(() => expect(syncService.syncWatchProgress).toHaveBeenCalled());
  });
});

describe('forced offline mode', () => {
  it('sends no progress, although the network is there', async () => {
    usePreferencesStore().forceOfflineMode = true;
    const store = await openWith();
    await store.syncWatchProgress();
    expect(syncService.syncWatchProgress).not.toHaveBeenCalled();
  });
});

describe('two servers using the same item ids', () => {
  const mine = track('42', { serverId: 'srv', name: 'mine' });
  const theirs = track('42', { serverId: 'other', name: 'theirs' });

  it("does not take another server's download for this one's", async () => {
    const store = await openWith(theirs);
    expect(store.downloads).toHaveLength(1);
    expect(store.isItemDownloaded('42')).toBe(false);
  });

  it('still opens it offline, unless this server has its own', async () => {
    network.isFullyOnline = false;
    const store = await openWith(theirs);
    expect(store.getDownload('42')?.name).toBe('theirs');
    await store.addDownload({ ...store.downloads[0], serverId: 'srv', name: 'mine' });
    expect(store.getDownload('42')?.name).toBe('mine');
    expect(store.reachableDownloads).toHaveLength(1);
  });

  it('removes only the one asked for', async () => {
    const store = await openWith(mine, theirs);
    await store.removeDownload({ serverId: 'other', itemId: '42' });
    expect(await storedIds()).toEqual(['srv:42']);
  });
});

describe('progress owner', () => {
  const position = { position: 30, duration: 100, percentage: 30, completed: false };

  it('is the profile signed in: another one of the same server neither sees nor sends it', async () => {
    const store = await openWith(track('42', { serverId: 'srv' }));
    const [download] = store.downloads;
    await store.saveProgress(download, position);
    expect((await store.progressOf(download))?.position).toBe(30);

    session.connections = [ME, KID];
    session.active = KID;
    expect(await store.progressOf(download)).toBeNull();
    await store.syncWatchProgress();
    expect(syncService.syncWatchProgress).toHaveBeenCalledWith(session.backend, { accountKey: KID.tokenKey, serverId: 'srv' });
  });

  it("is the only account of the download's server when it is another server", async () => {
    session.connections = [ME, ELSEWHERE];
    const store = await openWith(track('42', { serverId: 'other' }));
    await store.saveProgress(store.downloads[0], position);
    expect(await offlineDatabase.getUnsyncedProgress({ accountKey: ELSEWHERE.tokenKey, serverId: 'other' })).toHaveLength(1);
  });

  it('is nobody to send it for when several accounts of that server could be', async () => {
    session.connections = [ME, ELSEWHERE, { ...ELSEWHERE, tokenKey: 'plex:other:kid' }];
    const store = await openWith(track('42', { serverId: 'other' }));
    await store.saveProgress(store.downloads[0], position);
    for (const { serverId, tokenKey } of session.connections) {
      expect(await offlineDatabase.getUnsyncedProgress({ accountKey: tokenKey, serverId })).toEqual([]);
    }
    expect((await store.progressOf(store.downloads[0]))?.position).toBe(30);
  });

  it('is the account in use after the update for progress saved before, unless its server is unknown', async () => {
    const old = { itemId: '42', duration: 100, percentage: 30, completed: false, position: 30, lastWatched: 1, synced: false, accountKey: '', serverId: '' };
    session.connections = [ME, ELSEWHERE];
    await offlineDatabase.addDownload(track('42'));
    await offlineDatabase.saveWatchProgress(old);
    await offlineDatabase.saveWatchProgress({ ...old, itemId: 'deleted' });
    await useOfflineStore().init();
    expect((await offlineDatabase.getUnsyncedProgress({ accountKey: ME.tokenKey, serverId: 'srv' })).map((p) => p.itemId)).toEqual(['42']);
  });
});

describe('downloads finished while the app was closed', () => {
  const item = { id: '42', kind: 'movie', title: 'Dune', genres: [], studios: [], images: {}, versions: [], credits: [], user: {} };
  const finished = (itemId: string) => ({ itemId, filePath: `content://${itemId}`, fileSize: 5 });

  it('are filed under their server, those started before the update too', async () => {
    const isNative = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    localStorage.setItem('dl_meta_other:42', JSON.stringify({ item, serverId: 'other', filePath: 'f' }));
    localStorage.setItem('dl_meta_42', JSON.stringify({ item, serverId: 'srv', filePath: 'f' }));
    getPendingCompletions.mockResolvedValue({ items: [finished('other:42'), finished('42'), finished('srv:known')] });
    await openWith();
    await useOfflineStore().reconcileNativeDownloads();
    isNative.mockRestore();
    expect((await storedIds()).sort()).toEqual(['other:42', 'srv:42']);
    expect(localStorage.getItem('dl_meta_other:42')).toBeNull();
  });
});

describe('library artwork', () => {
  it('is not stored on a television, which has no offline mode', async () => {
    await useOfflineStore().cacheLibraryArtwork();
    expect(downloadService.cacheArtwork).toHaveBeenCalledOnce();
    platform.isTv = true;
    await useOfflineStore().cacheLibraryArtwork();
    expect(downloadService.cacheArtwork).toHaveBeenCalledOnce();
    platform.isTv = false;
  });
});
