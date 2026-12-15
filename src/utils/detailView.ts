import type { MediaItem } from '@/domain';

const SQUARE_KINDS = new Set<MediaItem['kind']>(['album', 'track', 'artist', 'playlist']);

/** What sits left of the info in the desktop detail hero. */
export function heroCover(kind: MediaItem['kind']): 'poster' | 'square' | 'none' {
  if (kind === 'episode') return 'none';
  return SQUARE_KINDS.has(kind) ? 'square' : 'poster';
}

/** Player route query: resume at the saved position, or `startMs=0` (PlayerPage reads it as "do not resume"). */
export function playerQuery(resumeMs: number, fromStart: boolean): { startMs?: string } {
  if (fromStart) return { startMs: '0' };
  return resumeMs > 0 ? { startMs: String(Math.round(resumeMs)) } : {};
}

/**
 * Desktop hero background: the fan art; without it the cover blurred into a colour wash; without a cover
 * (episodes) the fallback (their still) stays sharp, being the page's only picture.
 */
export function heroBackdrop(art: { backdrop: string; cover: string; fallback: string }): { src: string; blur: boolean } {
  if (art.backdrop) return { src: art.backdrop, blur: false };
  if (art.cover) return { src: art.cover, blur: true };
  return { src: art.fallback, blur: false };
}
