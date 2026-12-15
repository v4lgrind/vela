import { describe, expect, it } from 'vitest';

import { heroBackdrop, heroCover, playerQuery } from './detailView';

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
