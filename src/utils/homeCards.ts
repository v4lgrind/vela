import type { RouteLocationRaw } from 'vue-router';

import { remainingMs } from '@/domain';
import type { MediaItem } from '@/domain';
import { formatRemaining } from '@/i18n/format';

const MIN_REMAINING_MS = 60_000;

/** Episodes go by their series' name in the home rows. */
export function resumeTitle(item: MediaItem): string {
  return item.kind === 'episode' ? item.seriesTitle || item.title : item.title;
}

export function remainingTime(item: MediaItem): string {
  const left = remainingMs(item);
  return left < MIN_REMAINING_MS ? '' : formatRemaining(Math.floor(left / 1000));
}

/** Plays from where the item was left. */
export function resumeRoute(item: MediaItem): RouteLocationRaw {
  const startMs = item.user.resumePositionMs;
  return { name: 'Player', params: { id: item.id }, query: startMs ? { startMs: String(startMs) } : {} };
}

/** "S1E2 · Pilot"; empty for anything but an episode. */
export function episodeLabel(item: MediaItem): string {
  return item.kind === 'episode' ? `S${item.seasonNumber}E${item.episodeNumber} · ${item.title}` : '';
}
