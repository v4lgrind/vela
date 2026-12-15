import { Filesystem } from '@capacitor/filesystem';
import { describe, expect, it, vi } from 'vitest';

import type { MediaItem } from '@/domain';

import { buildOfflineArtworkTargets, downloadService, offlineFileName } from './downloadService';

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Filesystem: {
    stat: vi.fn(async () => { throw new Error('not cached'); }),
    mkdir: vi.fn(async () => undefined),
    downloadFile: vi.fn(async () => ({ path: 'p' })),
    getUri: vi.fn(async ({ path }: { path: string }) => ({ uri: `/DATA/${path}` })),
  },
}));

const user = { played: false, playCount: 0, favorite: false };
const base = { genres: [], studios: [], user, versions: [], credits: [] };

describe('buildOfflineArtworkTargets', () => {
  it('includes episode still, series art and cast portraits', () => {
    const episode = {
      ...base, id: 'episode-1', kind: 'episode', title: 'E', seriesId: 'series-1', seriesTitle: 'S', seasonId: 'season-1',
      images: { thumb: 'still', poster: 'series-poster', backdrop: 'series-backdrop' },
      credits: [
        { personId: 'actor-1', name: 'A', role: 'actor', image: 'portrait' },
        { personId: 'actor-without-image', name: 'B', role: 'actor' },
      ],
    } as MediaItem;

    expect(buildOfflineArtworkTargets(episode)).toEqual([
      { itemId: 'episode-1', imageType: 'Primary', ref: 'still', maxWidth: 960 },
      { itemId: 'series-1', imageType: 'Primary', ref: 'series-poster', maxWidth: 600 },
      { itemId: 'series-1', imageType: 'Backdrop', ref: 'series-backdrop', maxWidth: 1920 },
      { itemId: 'actor-1', imageType: 'Primary', ref: 'portrait', maxWidth: 400 },
    ]);
  });

  it('caches a movie poster and backdrop, skipping missing images', () => {
    const movie = { ...base, id: 'movie-1', kind: 'movie', title: 'M', images: { poster: 'p' } } as MediaItem;
    expect(buildOfflineArtworkTargets(movie)).toEqual([{ itemId: 'movie-1', imageType: 'Primary', ref: 'p', maxWidth: 600 }]);
  });

  it('caches the album cover of a track under the album id', () => {
    const track = { ...base, id: 't', kind: 'track', title: 'T', albumId: 'al', artists: [], albumArtists: [], images: { poster: 'cover' } } as MediaItem;
    expect(buildOfflineArtworkTargets(track)).toContainEqual({ itemId: 'al', imageType: 'Primary', ref: 'cover', maxWidth: 600 });
  });
});

describe('offlineFileName', () => {
  const track = (id: string, trackNumber?: number, discNumber?: number) =>
    ({ ...base, id, kind: 'track', title: 'Chapitre', artists: [], albumArtists: [], images: {}, trackNumber, discNumber }) as MediaItem;

  it('gives tracks with the same title different files (they used to overwrite each other)', () => {
    expect(offlineFileName(track('a', 1), 'mp3')).toBe('01 - Chapitre.mp3');
    expect(offlineFileName(track('b', 2), 'mp3')).toBe('02 - Chapitre.mp3');
    expect(offlineFileName(track('c', 1, 2), 'mp3')).toBe('2-01 - Chapitre.mp3');
    expect(offlineFileName(track('d'), 'mp3')).toBe('Chapitre (d).mp3');
  });

  it('numbers episodes and dates movies', () => {
    const episode = { ...base, id: 'e', kind: 'episode', title: 'Pilot', seriesId: 's', seriesTitle: 'S', seasonNumber: 1, episodeNumber: 2, images: {} } as MediaItem;
    expect(offlineFileName(episode, 'mkv')).toBe('S01E02 - Pilot.mkv');
    const movie = { ...base, id: 'm', kind: 'movie', title: 'Alien: Romulus', year: 2024, images: {} } as MediaItem;
    expect(offlineFileName(movie, 'mkv')).toBe('Alien- Romulus (2024).mkv');
  });
});

describe('cacheImage', () => {
  // Without a limit, a cover request stuck on a dead connection never settles and
  // every track of the album waits on it, holding the download at 99 %.
  it('gives up on a dead connection instead of waiting forever', async () => {
    await downloadService.cacheImage('album-1', 'Primary', 'https://pms.test/photo', {});
    const options = vi.mocked(Filesystem.downloadFile).mock.calls[0][0];
    expect(options.connectTimeout).toBeGreaterThan(0);
    expect(options.readTimeout).toBeGreaterThan(0);
  });
});

describe('getCachedImageUrl', () => {
  it('has no local copy to show in a plain browser: the web Filesystem has no file URL', async () => {
    vi.mocked(Filesystem.stat).mockResolvedValueOnce({} as never);
    expect(await downloadService.getCachedImageUrl('library-1')).toBeNull();
  });
});
