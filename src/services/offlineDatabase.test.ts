import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { StoredDownload, WatchProgress } from './offlineDatabase';

const ME = { accountKey: 'plex:s1:me', serverId: 's1' };
const download = (serverId: string, itemId: string, over: Partial<StoredDownload> = {}): StoredDownload =>
  ({ serverId, itemId, type: 'Movie', name: `${serverId}-${itemId}`, filePath: `${serverId}/${itemId}.mkv`, fileSize: 1, downloadDate: 0, ...over });
const progress = (over: Partial<WatchProgress> = {}): WatchProgress =>
  ({ ...ME, itemId: '42', position: 10, duration: 100, percentage: 10, completed: false, lastWatched: 1000, synced: false, ...over });

/** The database as every version before this one left it. */
function createV1(downloads: object[], watchProgress: object[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('JellyfinOffline', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('downloads', { keyPath: 'itemId' });
      for (const index of ['type', 'seriesId', 'seasonId', 'downloadDate', 'albumId']) store.createIndex(index, index);
      downloads.forEach((record) => store.put(record));
      const progressStore = request.result.createObjectStore('watchProgress', { keyPath: 'itemId' });
      progressStore.createIndex('synced', 'synced');
      progressStore.createIndex('lastWatched', 'lastWatched');
      watchProgress.forEach((record) => progressStore.put(record));
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
}

/** A fresh start of the app on the current database. */
async function openApp() {
  vi.resetModules();
  return (await import('./offlineDatabase')).offlineDatabase;
}

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); });

describe('downloads', () => {
  it('keeps the same id of two servers apart', async () => {
    const db = await openApp();
    await db.addDownload(download('s1', '42'));
    await db.addDownload(download('s2', '42'));
    await db.patchDownload({ serverId: 's1', itemId: '42' }, { fileSize: 7 });
    expect((await db.getAllDownloads()).map((d) => [d.serverId, d.fileSize])).toEqual([['s1', 7], ['s2', 1]]);

    await db.deleteDownload({ serverId: 's2', itemId: '42' });
    expect(await db.getDownload({ serverId: 's2', itemId: '42' })).toBeNull();
    expect((await db.getDownload({ serverId: 's1', itemId: '42' }))?.name).toBe('s1-42');
  });
});

describe('update from the first schema', () => {
  it('keeps every download, and files one without a server once it is known', async () => {
    const { serverId: _none, ...old } = download('', 'old', { jellyfinItem: { Id: 'old' } });
    await createV1([download('s1', '42'), old], []);
    let db = await openApp();
    expect(await db.getAllDownloads()).toHaveLength(2);

    expect(await db.patchDownload({ serverId: '', itemId: 'old' }, { serverId: 's1' })).toBe(true);
    db = await openApp();
    const all = await db.getAllDownloads();
    expect(all).toHaveLength(2);
    expect(await db.getDownload({ serverId: 's1', itemId: 'old' })).toMatchObject({ filePath: '/old.mkv', jellyfinItem: { Id: 'old' } });
  });

  it('gives old progress to its account, and keeps what belongs to nobody without sending it', async () => {
    const { accountKey: _a, serverId: _s, ...old } = progress();
    await createV1([], [old, { ...old, itemId: 'unknown' }]);
    const db = await openApp();
    expect(await db.getUnsyncedProgress(ME)).toEqual([]);

    await db.adoptProgress((itemId) => (itemId === '42' ? ME : null));
    expect(await db.getUnsyncedProgress(ME)).toEqual([progress()]);
    // The owner of the other one can become known later.
    await db.adoptProgress(() => ME);
    expect((await db.getUnsyncedProgress(ME)).map((p) => p.itemId)).toEqual(['42', 'unknown']);
  });

  it('does not replace newer progress with the old one', async () => {
    const { accountKey: _a, serverId: _s, ...old } = progress();
    await createV1([], [old]);
    const db = await openApp();
    await db.saveWatchProgress(progress({ position: 50, lastWatched: 2000 }));
    await db.adoptProgress(() => ME);
    expect((await db.getWatchProgress({ ...ME, itemId: '42' }))?.position).toBe(50);
  });
});

describe('watch progress', () => {
  it('is separate for two profiles of one server', async () => {
    const db = await openApp();
    const kid = { ...ME, accountKey: 'plex:s1:kid' };
    await db.saveWatchProgress(progress({ position: 10 }));
    await db.saveWatchProgress(progress({ ...kid, position: 80 }));
    expect((await db.getWatchProgress({ ...ME, itemId: '42' }))?.position).toBe(10);
    expect((await db.getUnsyncedProgress(kid)).map((p) => p.position)).toEqual([80]);
  });

  it('stays to be sent when it moved on during the request', async () => {
    const db = await openApp();
    const sent = progress();
    await db.saveWatchProgress(sent);
    await db.saveWatchProgress(progress({ position: 60, lastWatched: 2000 }));
    await db.markProgressSynced(sent);
    expect(await db.getUnsyncedProgress(ME)).toEqual([progress({ position: 60, lastWatched: 2000 })]);

    await db.markProgressSynced(progress({ position: 60, lastWatched: 2000 }));
    expect(await db.getUnsyncedProgress(ME)).toEqual([]);
  });
});
