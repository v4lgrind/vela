import type { SortField } from '@/domain';

/** Sorts the songs tab offers (its table headers). */
export const SONG_SORTS: SortField[] = ['title', 'album', 'duration'];

const SONG_ONLY = new Set<SortField>(['album', 'duration']);

/** A song-only sort never reaches a tab that lists albums, artists or videos. */
export function sortForView(songs: boolean, by: SortField): SortField {
  return !songs && SONG_ONLY.has(by) ? 'title' : by;
}
