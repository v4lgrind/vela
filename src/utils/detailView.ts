import type { Album, Episode, MediaItem, Season } from '@/domain';

const SQUARE_KINDS = new Set<MediaItem['kind']>(['album', 'track', 'artist', 'playlist']);

/** What sits left of the info in the desktop detail hero. */
export function heroCover(kind: MediaItem['kind']): 'poster' | 'square' | 'none' {
  if (kind === 'episode') return 'none';
  return SQUARE_KINDS.has(kind) ? 'square' : 'poster';
}

/** « Depuis le début » sits next to « Reprendre » for a started movie or episode. */
export function fromStartAvailable(kind: MediaItem['kind'], resumeMs: number): boolean {
  return (kind === 'movie' || kind === 'episode') && resumeMs > 0;
}

/** PlayerPage side of `playerQuery`: `startMs=0` means start from 0, even offline where the local position would win. */
export function fromStartRequested(startMs: unknown): boolean {
  return startMs === '0';
}

/** Player route query: resume at the saved position, or `startMs=0` (see `fromStartRequested`). */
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

/** Series page (desktop): the season tab to open first — the next-up episode's, else the first one. */
export function initialSeasonId(seasons: Season[], nextUp: Episode | null): string | undefined {
  if (nextUp?.seasonId && seasons.some((s) => s.id === nextUp.seasonId)) return nextUp.seasonId;
  return seasons[0]?.id;
}

/** « Autres albums de <artiste> »: the artist's albums without the one open. */
export function otherAlbums(albums: Album[], currentId: string): Album[] {
  return albums.filter((album) => album.id !== currentId);
}
