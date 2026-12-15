import { describe, expect, it } from 'vitest';

import { genresLabel, letterOnLayout, showAlphaIndex, SONG_SORTS, sortForView, sortLabel, sortOptions } from './libraryView';

describe('sortForView', () => {
  it('keeps song-only sorts on the songs tab and falls back to the title elsewhere', () => {
    expect(SONG_SORTS).toEqual(['title', 'album', 'duration']);
    expect(sortForView('songs', 'album')).toBe('album');
    expect(sortForView('other', 'album')).toBe('title');
    expect(sortForView('albums', 'duration')).toBe('title');
    expect(sortForView('other', 'dateAdded')).toBe('dateAdded');
  });

  it('keeps the album-artist sort on the albums tab only', () => {
    expect(sortForView('albums', 'artist')).toBe('artist');
    expect(sortForView('songs', 'artist')).toBe('title');
    expect(sortForView('other', 'artist')).toBe('title');
  });
});

describe('genresLabel', () => {
  it('names the first picked genre and counts the others', () => {
    expect(genresLabel([])).toBeNull();
    expect(genresLabel(['Thriller'])).toEqual({ first: 'Thriller', more: 0 });
    expect(genresLabel(['Thriller', 'Drame', 'Action'])).toEqual({ first: 'Thriller', more: 2 });
  });
});

describe('showAlphaIndex', () => {
  const long = { desktop: false, charts: false, sortBy: 'title' as const, count: 50, hasMore: true, letter: '' };
  it('keeps the phone rule: title sort and a long list, or a letter applied', () => {
    expect(showAlphaIndex(long)).toBe(true);
    expect(showAlphaIndex({ ...long, count: 10, hasMore: false })).toBe(false);
    expect(showAlphaIndex({ ...long, count: 10, hasMore: false, letter: 'B' })).toBe(true);
    expect(showAlphaIndex({ ...long, sortBy: 'dateAdded' })).toBe(false);
    expect(showAlphaIndex({ ...long, charts: true })).toBe(false);
  });

  it('never shows on desktop', () => {
    expect(showAlphaIndex({ ...long, desktop: true })).toBe(false);
  });
});

describe('sort labels and options', () => {
  it('names every sort, the song-only ones included', () => {
    expect(sortLabel('dateAdded')).toBe('library.sort.dateAdded');
    expect(sortLabel('album')).toBe('library.table.album');
    expect(sortLabel('duration')).toBe('library.table.duration');
    expect(sortLabel('artist')).toBe('library.sort.albumArtist');
  });

  it('offers the song sorts in the phone sheet on the songs tab only', () => {
    expect(sortOptions('other').map((o) => o.value)).not.toContain('album');
    expect(sortOptions('songs').map((o) => o.value)).toEqual(expect.arrayContaining(['album', 'duration', 'dateAdded']));
  });

  it('offers « Artiste » (album artist) on the albums tab only, right after the name', () => {
    expect(sortOptions('albums').map((o) => o.value).slice(0, 2)).toEqual(['title', 'artist']);
    expect(sortOptions('songs').map((o) => o.value)).not.toContain('artist');
    expect(sortOptions('other').map((o) => o.value)).not.toContain('artist');
  });
});

describe('letterOnLayout', () => {
  it('drops the A–Z letter on desktop, where the index is hidden', () => {
    expect(letterOnLayout(true, 'M')).toBe('');
    expect(letterOnLayout(false, 'M')).toBe('M');
  });
});
