import type { Movie, Track } from '@/domain';
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

import { downloadService } from '@/services/downloadService';
import { offlineDatabase } from '@/services/offlineDatabase';

import { useDownloadStore } from './download-store';

vi.mock('@/services/downloadService', () => ({
  artworkResolverFor: () => () => ({ url: '', headers: {} }),
  buildOfflineArtworkTargets: () => [],
  downloadService: {
    downloadForOffline: vi.fn(() => new Promise(() => {})),
    isDownloading: vi.fn(() => false),
  },
}));
const backend = {
  catalog: { libraryOf: async () => 'music', item: async () => { throw new Error('offline detail'); } },
  downloads: { plan: async () => ({ url: 'u', headers: {}, fileExtension: 'mkv', isTranscoded: false, sidecars: [], markers: [] }) },
  imageUrl: () => '',
  authHeaders: () => ({}),
};
const session = { backend, active: { serverId: 'srv' } };
vi.mock('./session-store', () => ({ useSessionStore: () => session }));
vi.mock('@/services/offlineDatabase', async (importActual) => ({
  ...(await importActual<typeof import('@/services/offlineDatabase')>()),
  offlineDatabase: { getAllDownloads: vi.fn(async () => []), patchDownload: vi.fn(async () => true) },
}));

const user = { played: false, playCount: 0, favorite: false };
const base = (id: string, title: string) => ({ id, title, genres: [], studios: [], images: {}, user });
const track = (id: string, title: string, extra: Partial<Track> = {}): Track =>
  ({ ...base(id, title), kind: 'track', artists: [], albumArtists: [], versions: [], ...extra });
const movie = (id: string, title: string): Movie => ({ ...base(id, title), kind: 'movie', versions: [], credits: [] });

describe('download queue', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('starts each queued download once, at most 3 at a time', async () => {
    const store = useDownloadStore();
    for (const id of ['a', 'b', 'c', 'd', 'e']) store.startDownload(id, track(id, id));
    const started = () => vi.mocked(downloadService.downloadForOffline).mock.calls.map((call) => call[0].id);
    await vi.waitFor(() => expect(started()).toEqual(['a', 'b', 'c']));
    expect(store.activeDownloads.map((task) => task.status)).toEqual(['downloading', 'downloading', 'downloading', 'queued', 'queued']);
  });
});

describe('a recording still under way', () => {
  it('cannot be downloaded: the copy would stop halfway', async () => {
    setActivePinia(createPinia());
    const store = useDownloadStore();
    await expect(store.startDownload('r1', { ...movie('r1', 'Le journal'), isRecording: true })).rejects.toThrow('recorded');
    expect(store.tasks.size).toBe(0);
  });
});

describe('download retry', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(downloadService.downloadForOffline).mockClear();
  });

  it('retries a failed download from its metadata', async () => {
    vi.mocked(downloadService.downloadForOffline).mockRejectedValueOnce(new Error('HTTP 500'));
    const store = useDownloadStore();
    store.startDownload('t1', track('t1', 'Adagio', { albumId: 'al1', albumTitle: 'Plague' }));
    await vi.waitFor(() => expect(store.getTask('t1')).toMatchObject({ status: 'failed', groupId: 'al1', groupName: 'Plague' }));

    await store.retry('srv:t1');
    await vi.waitFor(() => expect(vi.mocked(downloadService.downloadForOffline).mock.calls.map((call) => call[0].id)).toEqual(['t1', 't1']));
    expect(store.getTask('t1')?.status).toBe('downloading');
  });
});

describe('download bookkeeping', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(downloadService.downloadForOffline).mockClear();
  });

  it('retries with the transcode choices of the first attempt', async () => {
    vi.mocked(downloadService.downloadForOffline).mockRejectedValueOnce(new Error('HTTP 500'));
    const store = useDownloadStore();
    store.startDownload('m1', movie('m1', 'Dune'), { maxBitrate: 8_000_000, audioStreamId: '2' });
    await vi.waitFor(() => expect(store.getTask('m1')?.status).toBe('failed'));

    await store.retry('srv:m1');

    expect(store.getTask('m1')?.transcodeOptions).toEqual({ maxBitrate: 8_000_000, audioStreamId: '2' });
  });

  it('records the library of a finished download', async () => {
    vi.mocked(downloadService.downloadForOffline).mockResolvedValueOnce(undefined);
    const store = useDownloadStore();
    store.startDownload('t1', track('t1', 'Adagio'));

    await vi.waitFor(() => expect(offlineDatabase.patchDownload).toHaveBeenCalledWith({ serverId: 'srv', itemId: 't1' }, { libraryId: 'music' }));
  });

  it('downloads again an item deleted in the same session', async () => {
    vi.mocked(downloadService.downloadForOffline).mockResolvedValueOnce(undefined);
    const store = useDownloadStore();
    store.startDownload('t1', track('t1', 'Adagio'));
    await vi.waitFor(() => expect(store.getTask('t1')?.status).toBe('completed'));

    store.startDownload('t1', track('t1', 'Adagio')); // nothing on the device any more
    await vi.waitFor(() => expect(downloadService.downloadForOffline).toHaveBeenCalledTimes(2));
  });
});

describe('switching accounts with downloads waiting', () => {
  const elsewhere = { ...backend, downloads: { plan: vi.fn(backend.downloads.plan) } };
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(downloadService.downloadForOffline).mockReset().mockImplementation(() => new Promise(() => {}));
    elsewhere.downloads.plan.mockClear();
  });
  afterEach(() => Object.assign(session, { backend, active: { serverId: 'srv' } }));
  const serversAsked = () => vi.mocked(downloadService.downloadForOffline).mock.calls.map((call) => call[1]);

  it('keeps asking the server each download was started on', async () => {
    let finish!: () => void;
    vi.mocked(downloadService.downloadForOffline).mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve(undefined); }));
    const store = useDownloadStore();
    for (const id of ['1', '2', '3', '4']) store.startDownload(id, movie(id, id));
    await vi.waitFor(() => expect(serversAsked()).toHaveLength(3));

    Object.assign(session, { backend: elsewhere, active: { serverId: 'other' } });
    finish();
    await vi.waitFor(() => expect(serversAsked()).toEqual(['srv', 'srv', 'srv', 'srv']));
    expect(elsewhere.downloads.plan).not.toHaveBeenCalled();
  });

  it('retries on the first server, and keeps the same id of the new one apart', async () => {
    vi.mocked(downloadService.downloadForOffline).mockRejectedValueOnce(new Error('HTTP 500'));
    const store = useDownloadStore();
    store.startDownload('42', movie('42', 'Dune'));
    await vi.waitFor(() => expect(store.getTask('42')?.status).toBe('failed'));

    Object.assign(session, { backend: elsewhere, active: { serverId: 'other' } });
    expect(store.getTask('42')).toBeUndefined();
    store.startDownload('42', movie('42', 'Alien'));
    await store.retry('srv:42');
    await vi.waitFor(() => expect(serversAsked()).toEqual(['srv', 'other', 'srv']));
    expect([...store.tasks.values()].map((task) => task.name)).toEqual(['Alien', 'Dune']);
  });
});
