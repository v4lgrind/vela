import { describe, expect, it } from 'vitest';

import { heroCover } from './detailView';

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
