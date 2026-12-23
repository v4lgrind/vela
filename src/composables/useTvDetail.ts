import { computed, onBeforeUnmount, ref, toRaw, watch } from 'vue';

import type { Episode, MediaItem, Season } from '@/domain';
import { nextEpisodeOf } from '@/utils/detailMeta';
import { initialSeasonId } from '@/utils/detailView';
import { latestOnly } from '@/utils/latestOnly';
import { logger } from '@/utils/logger';

import { useBackend } from './useBackend';
import { useSeasonTabs } from './useSeasonTabs';

const entry = () => (window.history.state ?? {}) as { forward?: string | null; season?: string };

/** Television: a movie, an episode, or a series with its seasons. A season is shown on the page of its series. */
export function useTvDetail(id: string) {
  const backend = useBackend();
  const item = ref<MediaItem | null>(null);
  const seasons = ref<Season[]>([]);
  const nextUp = ref<Episode | null>(null);
  const similar = ref<MediaItem[]>([]);
  const loading = ref(true);
  const failed = ref(false);
  /** Shown in place of the episodes that could not be loaded, until they are there. */
  const notLoaded: Episode[] = [];
  let left = false;
  onBeforeUnmount(() => { left = true; });

  const seasonTabs = useSeasonTabs(async (seasonId) => {
    try {
      return await backend.value.catalog.episodes(seasonId);
    } catch (e) {
      logger.error('[TV] Episodes not loaded:', e);
      // A refresh keeps what is shown.
      return seasonId === seasonTabs.loadedId.value ? seasonTabs.episodes.value : notLoaded;
    }
  });
  // Back from an episode or from the player: the same season again. The page may be gone already.
  watch(seasonTabs.openId, (season) => {
    if (season && !left) window.history.replaceState({ ...window.history.state, season }, '');
  }, { flush: 'sync' });

  /** The season on screen could not be loaded: `seasonTabs.refresh` tries again. */
  const seasonFailed = computed(() => toRaw(seasonTabs.episodes.value) === notLoaded);

  /** The episode to watch in the season on screen. */
  const currentEpisode = computed(() => {
    const list = seasonTabs.episodes.value;
    return list.find((episode) => episode.id === nextUp.value?.id) ?? nextEpisodeOf(list);
  });

  const nextEpisode = (seriesId: string) => backend.value.catalog.nextEpisode(seriesId);

  async function loadSeries(seriesId: string, asked: string | undefined) {
    [seasons.value, nextUp.value] = await Promise.all([
      backend.value.catalog.seasons(seriesId),
      nextEpisode(seriesId).catch(() => null),
    ]);
    const isKnown = seasons.value.some((season) => season.id === asked);
    // All watched: not the specials, even when the server puts them first.
    const regular = seasons.value.filter((season) => season.seasonNumber !== 0);
    const first = isKnown ? asked : initialSeasonId(nextUp.value || !regular.length ? seasons.value : regular, nextUp.value);
    if (first && !left) await seasonTabs.open(first);
  }

  async function loadSimilar(media: MediaItem) {
    if (media.kind !== 'movie' && media.kind !== 'series') return;
    similar.value = await backend.value.catalog.similar(media.id).catch(() => []);
  }

  let startedAt = -Infinity;
  async function load() {
    // « Try again » and the automatic retry can come while the server is slow to answer. Past that, it never will.
    if (performance.now() - startedAt < 30_000) return;
    startedAt = performance.now();
    const { forward, season } = entry();
    try {
      let media = await backend.value.catalog.item(id);
      const asked = season ?? (media.kind === 'season' ? media.id : undefined);
      if (media.kind === 'season') media = await backend.value.catalog.item(media.seriesId);
      const more = loadSimilar(media);
      if (media.kind === 'series') await loadSeries(media.id, asked);
      // After Back the focus may return to one of them: the page is not ready without.
      if (forward) await more;
      item.value = media;
      failed.value = false;
    } catch (e) {
      logger.error('[TV] Details not loaded:', e);
      failed.value = true;
    } finally {
      startedAt = -Infinity;
      loading.value = false;
    }
  }

  const progress = latestOnly();

  /** Something was marked as watched: the marks and the episode to watch next. */
  async function refreshProgress() {
    const media = item.value;
    if (media?.kind !== 'series') return;
    void seasonTabs.refresh();
    const fresh = await progress(Promise.all([
      backend.value.catalog.item(media.id).catch(() => media),
      backend.value.catalog.seasons(media.id).catch(() => seasons.value),
      nextEpisode(media.id).catch(() => nextUp.value),
    ]));
    if (!fresh) return;
    // Same object, and its own favorite: it can be changing at the same time.
    Object.assign(media.user, { ...fresh[0].user, favorite: media.user.favorite });
    [, seasons.value, nextUp.value] = fresh;
  }

  return { item, seasons, seasonTabs, seasonFailed, nextUp, currentEpisode, similar, loading, failed, load, refreshProgress };
}
