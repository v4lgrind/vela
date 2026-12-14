import type { RouteLocationRaw } from 'vue-router';

import type { MediaItem, SortField } from '@/domain';

/** Sorts the songs tab offers (its table headers). */
export const SONG_SORTS: SortField[] = ['title', 'album', 'duration'];

const SONG_ONLY = new Set<SortField>(['album', 'duration']);

/** A song-only sort never reaches a tab that lists albums, artists or videos. */
export function sortForView(songs: boolean, by: SortField): SortField {
  return !songs && SONG_ONLY.has(by) ? 'title' : by;
}

/** The sorts every library offers (sheet on phones, "Trier" menu on desktop). */
export const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: 'title', label: 'library.sort.name' },
  { value: 'releaseDate', label: 'library.sort.releaseDate' },
  { value: 'dateAdded', label: 'library.sort.dateAdded' },
  { value: 'rating', label: 'library.sort.rating' },
  { value: 'playCount', label: 'library.sort.playCount' },
  { value: 'random', label: 'library.sort.random' },
];

/** Desktop genres button: "Thriller", "Thriller +1"; null when no genre is picked. */
export function genresLabel(selected: string[]): { first: string; more: number } | null {
  return selected.length ? { first: selected[0], more: selected.length - 1 } : null;
}

/** The A–Z index: phones and tablets only, on a title-sorted long list (or while a letter is applied). */
export function showAlphaIndex(o: { desktop: boolean; charts: boolean; sortBy: SortField; count: number; hasMore: boolean; letter: string }): boolean {
  if (o.desktop || o.charts || o.sortBy !== 'title') return false;
  return o.count >= 30 || o.hasMore || o.letter !== '';
}

/** A collection opens as a listing; everything else opens its detail page. */
export function itemRoute(item: MediaItem): RouteLocationRaw {
  return item.kind === 'collection'
    ? { name: 'libraryItem', params: { id: item.id, name: item.title } }
    : { name: 'ItemDetails', params: { id: item.id } };
}

const SONG_SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: 'album', label: 'library.table.album' },
  { value: 'duration', label: 'library.table.duration' },
];

/** Label key of any sort, the songs-table ones included. */
export function sortLabel(by: SortField): string {
  return [...SORT_OPTIONS, ...SONG_SORT_OPTIONS].find((option) => option.value === by)?.label ?? 'library.sort.name';
}

/** Sorts the phone sheet offers: the songs tab adds Album and Duration (set from the desktop table). */
export function sortOptions(songs: boolean): { value: SortField; label: string }[] {
  return songs ? [...SORT_OPTIONS, ...SONG_SORT_OPTIONS] : SORT_OPTIONS;
}

/** The A–Z letter only filters where the index can show and clear it (not on desktop). */
export function letterOnLayout(desktop: boolean, letter: string): string {
  return desktop ? '' : letter;
}
