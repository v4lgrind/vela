import { describe, expect, it } from 'vitest';

import { SONG_SORTS, sortForView } from './libraryView';

describe('sortForView', () => {
  it('keeps song-only sorts on the songs tab and falls back to the title elsewhere', () => {
    expect(SONG_SORTS).toEqual(['title', 'album', 'duration']);
    expect(sortForView(true, 'album')).toBe('album');
    expect(sortForView(false, 'album')).toBe('title');
    expect(sortForView(false, 'duration')).toBe('title');
    expect(sortForView(false, 'dateAdded')).toBe('dateAdded');
  });
});
