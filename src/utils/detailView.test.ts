import { describe, expect, it } from 'vitest';

import { heroCover, playerQuery } from './detailView';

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
