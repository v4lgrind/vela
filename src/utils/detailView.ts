import type { MediaItem } from '@/domain';

const SQUARE_KINDS = new Set<MediaItem['kind']>(['album', 'track', 'artist', 'playlist']);

/** What sits left of the info in the desktop detail hero. */
export function heroCover(kind: MediaItem['kind']): 'poster' | 'square' | 'none' {
  if (kind === 'episode') return 'none';
  return SQUARE_KINDS.has(kind) ? 'square' : 'poster';
}
