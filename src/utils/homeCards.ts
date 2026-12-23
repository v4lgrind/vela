import type { RouteLocationRaw } from 'vue-router';

import { remainingMs } from '@/domain';
import type { MediaItem } from '@/domain';
import { formatRemaining } from '@/i18n/format';
import { playerQuery } from '@/utils/detailView';

const MIN_REMAINING_MS = 60_000;

/** Episodes go by their series' name in the home rows. */
export function resumeTitle(item: MediaItem): string {
  return item.kind === 'episode' ? item.seriesTitle || item.title : item.title;
}

export function remainingTime(item: MediaItem): string {
  const left = remainingMs(item);
  return left < MIN_REMAINING_MS ? '' : formatRemaining(Math.floor(left / 1000));
}

/** Plays from where the item was left, or from the start. */
export function resumeRoute(item: MediaItem, fromStart = false): RouteLocationRaw {
  return { name: 'Player', params: { id: item.id }, query: playerQuery(item.user.resumePositionMs ?? 0, fromStart) };
}

/** "S1E2 · Pilot"; empty for anything but an episode. */
export function episodeLabel(item: MediaItem): string {
  if (item.kind !== 'episode') return '';
  const { seasonNumber: season, episodeNumber: episode, title } = item;
  return season != null && episode != null ? `S${season}E${episode} · ${title}` : title;
}
