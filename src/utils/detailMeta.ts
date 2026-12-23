import type { Episode, MediaItem, MediaVersion, VideoRange, VideoStream } from '@/domain';
import { formatDuration } from '@/i18n/format';

type Translate = (key: string, plural: number) => string;

const MS_PER_SECOND = 1000;

function itemYear(item: MediaItem): number | null {
  if (item.year) return item.year;
  return item.premiereDate ? new Date(item.premiereDate).getFullYear() : null;
}

/** Meta line under a detail title: year, then episode count (season) or runtime; never twice the same entry. */
export function metaParts(item: MediaItem, t: Translate, episodeCount?: number): string[] {
  const parts: string[] = [];
  const year = itemYear(item);
  if (year) parts.push(String(year));
  if (item.kind === 'season') {
    const count = episodeCount ?? item.episodeCount ?? 0;
    if (count) parts.push(t('detail.episodes', count));
  } else if (item.durationMs) {
    parts.push(formatDuration(Math.floor(item.durationMs / MS_PER_SECOND)));
  }
  return [...new Set(parts)];
}

type Resolution = Pick<VideoStream, 'width' | 'height'>;

/** Short resolution class for a video stream ("4K", "1080p"…), judged on width first so cropped scope films keep their class. */
export function resolutionLabel(video: Resolution | null | undefined): string | null {
  const w = video?.width ?? 0;
  const h = video?.height ?? 0;
  if (!w && !h) return null;
  if (w >= 3200 || h >= 2000) return '4K';
  if (w >= 1800 || h >= 1000) return '1080p';
  if (w >= 1200 || h >= 700) return '720p';
  return 'SD';
}

const HDR_LABELS: Partial<Record<VideoRange, string>> = {
  hdr10: 'HDR10',
  'hdr10+': 'HDR10+',
  hlg: 'HLG',
  'dolby-vision': 'Dolby Vision',
};

/** HDR format worth showing next to the resolution, or null for SDR / unknown. */
export function hdrLabel(video: Pick<VideoStream, 'range'> | null | undefined): string | null {
  return (video && HDR_LABELS[video.range]) ?? null;
}

/** The episode a season's main button plays: one in progress, else the first unwatched, else the first. */
export function nextEpisodeOf(episodes: Episode[]): Episode | null {
  const sorted = [...episodes].sort((a, b) => (a.episodeNumber ?? 0) - (b.episodeNumber ?? 0));
  const inProgress = sorted.find((ep) => !ep.user.played && (ep.user.resumePositionMs ?? 0) > 0);
  return inProgress ?? sorted.find((ep) => !ep.user.played) ?? sorted[0] ?? null;
}

const LANGUAGE_LIMIT = 3;
/** Codes that name no language. */
const NO_LANGUAGE = new Set(['und', 'zxx', 'mis', 'mul', 'root']);
const SURROUND: Partial<Record<number, string>> = { 6: '5.1', 8: '7.1' };

function languageName(code: string | undefined, locale: string): string | null {
  if (!code || NO_LANGUAGE.has(code)) return null;
  try {
    const name = new Intl.DisplayNames(locale, { type: 'language' }).of(code) ?? code;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return code;
  }
}

function shortList(names: (string | null)[]): string {
  const known = [...new Set(names.filter((name) => name !== null))];
  const more = known.length - LANGUAGE_LIMIT;
  return known.slice(0, LANGUAGE_LIMIT).join(', ') + (more > 0 ? ` +${more}` : '');
}

/** "4K", "HDR10", then the languages of the audio and of the subtitles (empty when unknown). */
export function streamFacts(version: MediaVersion | undefined, locale: string): { video: string[]; audio: string; subtitles: string } {
  const video = version?.video[0];
  return {
    video: [resolutionLabel(video), hdrLabel(video)].filter((label) => label !== null),
    audio: shortList((version?.audio ?? []).map(({ language, channels }) => {
      const name = languageName(language, locale);
      return name && [name, SURROUND[channels ?? 0]].filter(Boolean).join(' ');
    })),
    subtitles: shortList((version?.subtitles ?? []).map(({ language }) => languageName(language, locale))),
  };
}
