import { describe, expect, it } from 'vitest';

import type { Album, Episode, Season } from '@/domain';

import { fromStartAvailable, fromStartRequested, heroBackdrop, heroCover, initialSeasonId, moreFromArtistSource, otherAlbums, playerQuery } from './detailView';

describe('heroCover', () => {
  it('episodes have no cover: the info sits on the gutter', () => {
    expect(heroCover('episode')).toBe('none');
  });

  it('music has a square cover', () => {
    for (const kind of ['album', 'track', 'artist', 'playlist'] as const) expect(heroCover(kind)).toBe('square');
  });

  it('movies, series, seasons and collections have a 2:3 poster', () => {
    for (const kind of ['movie', 'series', 'season', 'collection'] as const) expect(heroCover(kind)).toBe('poster');
  });
});

describe('playerQuery', () => {
  it('resumes at the saved position, rounded to the millisecond', () => {
    expect(playerQuery(62_134.6, false)).toEqual({ startMs: '62135' });
  });

  it('« Depuis le début » asks for 0, which the player reads as "do not resume"', () => {
    expect(playerQuery(62_134, true)).toEqual({ startMs: '0' });
  });

  it('nothing to resume: no start position', () => {
    expect(playerQuery(0, false)).toEqual({});
  });
});

describe('heroBackdrop', () => {
  it('fan art wins, sharp', () => {
    expect(heroBackdrop({ backdrop: 'bd', cover: 'cv', fallback: 'fb' })).toEqual({ src: 'bd', blur: false });
  });

  it('no fan art: the cover, blurred into a colour wash', () => {
    expect(heroBackdrop({ backdrop: '', cover: 'cv', fallback: 'fb' })).toEqual({ src: 'cv', blur: true });
  });

  it('no fan art and no cover (episodes): their still, sharp — it is the only picture', () => {
    expect(heroBackdrop({ backdrop: '', cover: '', fallback: 'still' })).toEqual({ src: 'still', blur: false });
  });
});

describe('« Depuis le début »', () => {
  it('is offered for a started movie or episode only', () => {
    expect(fromStartAvailable('movie', 62_000)).toBe(true);
    expect(fromStartAvailable('episode', 1)).toBe(true);
    expect(fromStartAvailable('movie', 0)).toBe(false);
    expect(fromStartAvailable('track', 62_000)).toBe(false);
    expect(fromStartAvailable('series', 62_000)).toBe(false);
  });

  it('the player reads startMs=0 back as a request to start from 0 (offline included)', () => {
    expect(fromStartRequested(playerQuery(62_000, true).startMs)).toBe(true);
    expect(fromStartRequested(playerQuery(62_000, false).startMs)).toBe(false);
    expect(fromStartRequested(undefined)).toBe(false);
  });
});

describe('initialSeasonId', () => {
  const seasons = [{ id: 's1' }, { id: 's2' }] as Season[];

  it("opens on the next-up episode's season", () => {
    expect(initialSeasonId(seasons, { seasonId: 's2' } as Episode)).toBe('s2');
  });

  it('otherwise (no next-up, or its season is not listed) the first season', () => {
    expect(initialSeasonId(seasons, null)).toBe('s1');
    expect(initialSeasonId(seasons, { seasonId: 'gone' } as Episode)).toBe('s1');
  });

  it('no seasons: nothing to open', () => {
    expect(initialSeasonId([], null)).toBeUndefined();
  });
});

describe('otherAlbums', () => {
  it("lists the artist's other albums, without the one open", () => {
    const albums = [{ id: 'a1' }, { id: 'ram' }, { id: 'a3' }] as Album[];
    expect(otherAlbums(albums, 'ram').map((a) => a.id)).toEqual(['a1', 'a3']);
    expect(otherAlbums([{ id: 'ram' }] as Album[], 'ram')).toEqual([]);
  });

  it('keeps at most 20 (an album by « Various Artists » would list hundreds)', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `a${i}` })) as Album[];
    expect(otherAlbums(many, 'a0')).toHaveLength(20);
    expect(otherAlbums(many, 'a0')[0].id).toBe('a1');
  });
});

describe('moreFromArtistSource', () => {
  const album = (artists: { id?: string; name: string }[]) => ({ id: 'ram', kind: 'album', artists }) as unknown as Album;

  it('the first album artist the server knows (with an id)', () => {
    expect(moreFromArtistSource(album([{ name: 'Inconnu' }, { id: 'dp', name: 'Daft Punk' }, { id: 'x', name: 'X' }])))
      .toEqual({ id: 'dp', name: 'Daft Punk' });
  });

  it('no artist with an id: no rail', () => {
    expect(moreFromArtistSource(album([{ name: 'Inconnu' }]))).toBeUndefined();
    expect(moreFromArtistSource(album([]))).toBeUndefined();
  });
});
