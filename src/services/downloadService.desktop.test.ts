import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DownloadPlan, MediaItem } from '@/domain';

import { deleteDesktopMedia, downloadDesktopMedia } from './desktopMedia';
import { downloadService } from './downloadService';
import { offlineDatabase } from './offlineDatabase';

vi.mock('@/composables/usePlatform', () => ({ usePlatform: () => ({ isDesktop: true }) }));
vi.mock('./desktopMedia', () => ({
  downloadDesktopMedia: vi.fn(async () => 1), deleteDesktopMedia: vi.fn(async () => {}),
  statDesktopMedia: vi.fn(async () => ({ exists: true, size: 5 })), cancelDesktopMediaDownload: vi.fn(async () => true), getDesktopMediaUrl: () => '',
}));

const dune = (id: string): MediaItem => ({
  id, kind: 'movie', title: 'Dune', year: 2021, genres: [], studios: [], images: {}, versions: [], credits: [], user: { played: false, playCount: 0, favorite: false },
});
const plan: DownloadPlan = { url: 'https://s/f', headers: {}, fileExtension: 'mkv', isTranscoded: false, sidecars: [], markers: [] };
const save = (id: string, serverId: string) => downloadService.downloadForOffline(dune(id), serverId, plan, () => ({ url: '', headers: {} }));

beforeEach(async () => { await offlineDatabase.clearAll(); vi.clearAllMocks(); });

describe('the same film from two servers', () => {
  it('has two files, and deleting one leaves the other', async () => {
    await save('42', 'a');
    await save('42', 'b');
    const [first, second] = await offlineDatabase.getAllDownloads();
    expect(first.filePath).toBe('Vela/Movies/Dune/Dune (2021).mkv');
    expect(second.filePath).toBe('Vela/Movies/Dune/Dune (2021) [b-42].mkv');

    await downloadService.deleteOfflineFile({ serverId: 'b', itemId: '42' });
    expect(deleteDesktopMedia).toHaveBeenCalledExactlyOnceWith(second.filePath);
    expect(await offlineDatabase.getAllDownloads()).toEqual([first]);
  });

  it('downloads again to the same file', async () => {
    await save('42', 'a');
    await save('42', 'a');
    expect(vi.mocked(downloadDesktopMedia).mock.calls.map(([options]) => options.relativePath)).toEqual(Array(2).fill('Vela/Movies/Dune/Dune (2021).mkv'));
  });
});
