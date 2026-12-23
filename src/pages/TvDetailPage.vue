<template>
  <!-- Scroll padding: the season buttons stay in view above the episodes. -->
  <div class="relative h-dvh scroll-pt-[108px] overflow-y-auto overflow-x-hidden bg-background pb-12 text-text-primary scrollbar-hide">
    <template v-if="item">
      <div class="pointer-events-none absolute right-0 top-0 h-[394px] w-[700px] overflow-hidden" aria-hidden="true">
        <img v-if="backdrop" :src="backdrop" alt="" class="size-full object-cover" />
        <div class="absolute -inset-px bg-[linear-gradient(90deg,var(--color-background),rgb(0_0_0/.55)_34%,transparent_68%),linear-gradient(0deg,var(--color-background),transparent_42%)]" />
      </div>

      <header class="relative pl-7 pr-12" :class="item.kind === 'series' ? 'pt-11' : 'pt-12'">
        <div class="w-[540px]">
          <p v-if="item.kind === 'episode'" class="mb-1.5 truncate text-[22px] font-semibold text-text-body">{{ item.seriesTitle }}</p>
          <h1 class="line-clamp-2 text-[42px] font-bold leading-[1.1] text-text-heading">{{ item.title }}</h1>
          <p class="mt-2.5 w-[640px] truncate text-xl font-medium text-text-body">{{ facts }}</p>
          <TvSummary v-if="item.overview" class="mt-1.5" :title="item.title" :text="item.overview" />
          <p v-if="streams" class="mt-1.5 w-[640px] truncate text-lg font-medium text-text-muted">{{ streams }}</p>
        </div>
        <div data-tv-row data-tv-start class="mt-5 flex flex-wrap gap-2.5">
          <button v-for="action in actions" :key="action.key" type="button" data-tv-button :data-focus-key="action.key" :aria-pressed="action.on"
            class="flex h-11 scroll-mt-[500px]! items-center gap-2 rounded-[10px] bg-surface-raised px-4 text-[17px] font-semibold"
            :class="action.on ? 'text-accent-purple' : 'text-text-heading'" @click="action.run()">
            <component :is="action.icon" class="size-5 shrink-0" :class="action.filled && 'fill-current'" :stroke-width="1.8" aria-hidden="true" />
            {{ action.label }}
          </button>
        </div>
      </header>

      <section v-if="seasons.length" class="relative mt-7" @focusout="focusedId = null">
        <h2 class="sr-only">{{ t('detail.seasons') }}</h2>
        <!-- The episodes follow the arrows, without OK. -->
        <div data-tv-row class="flex scroll-pl-7 gap-3 overflow-x-auto pl-7 pr-12 scrollbar-hide">
          <button v-for="season in seasons" :key="season.id" type="button" data-tv-button data-tv-card :data-focus-key="`season:${season.id}`"
            :data-tv-current="season.id === seasonTabs.openId.value ? '' : undefined" :aria-pressed="season.id === seasonTabs.openId.value"
            class="h-11 shrink-0 rounded-[10px] bg-surface-raised px-5 text-[17px] font-semibold"
            :class="season.id === seasonTabs.openId.value ? 'text-accent-purple' : 'text-text-heading'"
            @focus="followSeason(season.id)" @blur="leaveSeason" @click="openSeason(season.id)" @tv-hold="hold(season)">
            {{ season.title }}
          </button>
        </div>
        <TvRow>
          <button v-if="seasonTabs.loading.value" type="button" data-tv-card data-focus-key="loading" :aria-label="t('common.loading')"
            class="group/card h-[159px] shrink-0">
            <Skeleton class="h-[104px] w-[184px] rounded-[10px] outline-offset-3 outline-text-heading group-focus/card:outline-4" />
          </button>
          <!-- Same key as while loading: the focus stays there. -->
          <div v-else-if="seasonFailed" class="flex h-[159px] flex-col items-start gap-4">
            <p class="m-0 text-lg text-text-body">{{ t('library.loadError') }}</p>
            <button type="button" data-tv-button data-focus-key="loading" class="h-11 rounded-[10px] bg-surface-raised px-5 text-[17px] font-semibold text-text-heading"
              @click="seasonTabs.refresh()">
              {{ t('tv.retry') }}
            </button>
          </div>
          <p v-else-if="!episodes.length" class="m-0 h-[159px] text-lg text-text-muted">{{ t('detail.noEpisodes') }}</p>
          <TvCard v-for="episode in episodes" :key="episode.id" :item="episode" wide still :title="numbered(episode)"
            :subtitle="remainingTime(episode) || duration(episode)" :data-focus-key="`episode:${episode.id}`"
            :data-tv-current="episode.id === currentEpisode?.id ? '' : undefined" @focus="focusedId = episode.id" @click="router.push(resumeRoute(episode))" @tv-hold="hold(episode)" />
        </TvRow>
        <!-- Its place is kept: the rows below do not move when the focus comes and goes. -->
        <div class="h-[140px] pl-7 pr-12">
          <div v-if="focusedEpisode" data-about class="w-[700px]">
            <p v-if="focusedEpisode.overview" class="mb-1.5 line-clamp-3 text-xl leading-[1.42] text-text-body">{{ focusedEpisode.overview }}</p>
            <p class="text-lg font-medium text-text-muted">{{ t('tv.holdHint') }}</p>
          </div>
        </div>
      </section>

      <div class="relative" :class="!seasons.length && 'mt-6'">
        <TvRow v-if="cast.length" :title="t('detail.cast')">
          <TvPersonCard v-for="(person, i) in cast" :key="i" :person="person" :data-focus-key="`person:${i}`" @click="openPerson(person)" />
        </TvRow>
        <TvRow v-if="similar.length" :title="t('detail.moreLikeThis')">
          <TvCard v-for="other in similar" :key="other.id" :item="other" :title="other.title" captioned :data-focus-key="`similar:${other.id}`"
            @click="router.push(itemRoute(other))" @tv-hold="hold(other)" />
        </TvRow>
      </div>
    </template>

    <TvMessage v-else-if="failed" :message="t(isOffline ? 'tv.offline' : 'detail.loadError')" @retry="load" />
    <div v-else class="pl-7 pt-[92px]" role="status" :aria-label="t('common.loading')">
      <Skeleton class="h-10 w-[320px] rounded-lg" />
      <Skeleton class="mt-5 h-20 w-[500px] rounded-lg" />
    </div>

    <TvItemActions :item="held" :offline="isOffline" :set-watched="setWatched" :set-favorite="setFavorite" @close="held = null" />
  </div>
</template>

<script setup lang="ts">
import { Check, Heart, ListVideo, Play, RotateCcw } from 'lucide-vue-next';
import { computed, onBeforeUnmount, ref, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import TvCard from '@/components/tv/TvCard.vue';
import TvItemActions from '@/components/tv/TvItemActions.vue';
import TvMessage from '@/components/tv/TvMessage.vue';
import TvPersonCard from '@/components/tv/TvPersonCard.vue';
import TvRow from '@/components/tv/TvRow.vue';
import TvSummary from '@/components/tv/TvSummary.vue';
import { Skeleton } from '@/components/ui/skeleton';
import { useBackend, useImageUrl } from '@/composables/useBackend';
import { useRetryWhileFailed } from '@/composables/useRetryWhileFailed';
import { useToast } from '@/composables/useToast';
import { useTvDetail } from '@/composables/useTvDetail';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import { useTvItemActions } from '@/composables/useTvItemActions';
import type { Credit, Episode, MediaItem } from '@/domain';
import { formatDuration } from '@/i18n/format';
import { useOfflineStore } from '@/store/offline-store';
import { metaParts, streamFacts } from '@/utils/detailMeta';
import { fromStartAvailable } from '@/utils/detailView';
import { formatMsHuman } from '@/utils/helpers';
import { remainingTime, resumeRoute } from '@/utils/homeCards';
import { itemRoute } from '@/utils/libraryView';
import { logger } from '@/utils/logger';

type Action = { key: string; label: string; icon: Component; run: () => unknown; on?: boolean; filled?: boolean };

/** Same as in the menu: passing over a season does not load it. */
const FOLLOW_DELAY = 300;
const CAST_LIMIT = 30;

const props = defineProps<{ id: string }>();

const { t, locale } = useI18n();
const router = useRouter();
const backend = useBackend();
const imageUrl = useImageUrl();
const offlineStore = useOfflineStore();
const { showError } = useToast();

const isOffline = computed(() => !offlineStore.isFullyOnline);
const { item, seasons, seasonTabs, seasonFailed, nextUp, currentEpisode, similar, loading, failed, load, refreshProgress } = useTvDetail(props.id);
const episodes = seasonTabs.episodes;
void load();
useRetryWhileFailed(failed, load);
useRetryWhileFailed(seasonFailed, seasonTabs.refresh);
useTvFocusRestore(computed(() => !loading.value));

const { held, hold, setWatched: markWatched, setFavorite } = useTvItemActions();
async function setWatched(media: MediaItem, played: boolean) {
  await markWatched(media, played);
  void refreshProgress();
}

// ── Header ───────────────────────────────────────────────────────────────────

const backdrop = computed(() => {
  const { backdrop: wide, thumb, poster } = item.value?.images ?? {};
  return imageUrl(wide ?? thumb ?? poster, { width: 700, height: 394 });
});
const facts = computed(() => {
  const media = item.value;
  if (!media) return '';
  const number = media.kind === 'episode' && media.episodeNumber != null ? `S${media.seasonNumber ?? 1}E${media.episodeNumber}` : '';
  return [number, ...metaParts(media, t), media.contentRating, media.rating && `★ ${media.rating.toFixed(1)}`, media.genres.slice(0, 2).join(', ')]
    .filter(Boolean).join(' · ');
});
const streams = computed(() => {
  const media = item.value;
  if (!media || !('versions' in media)) return '';
  const { video, audio, subtitles } = streamFacts(media.versions[0], locale.value);
  return [...video, audio && t('tv.audio', { list: audio }), subtitles && t('tv.subtitles', { list: subtitles })].filter(Boolean).join(' · ');
});
const cast = computed(() => (item.value && 'credits' in item.value ? item.value.credits : [])
  .filter(({ role }) => role === 'actor').slice(0, CAST_LIMIT));

// ── Actions ──────────────────────────────────────────────────────────────────

const openItem = (id: string) => router.push({ name: 'ItemDetails', params: { id } });
function openPerson({ personId }: Credit) {
  if (personId) router.push({ name: 'PersonDetail', params: { id: personId } });
}

function resumeLabel(media: MediaItem): string {
  // Less than a minute left: where it stopped.
  const time = remainingTime(media) || formatMsHuman(media.user.resumePositionMs) || '';
  return t('detail.resume', { time: time.charAt(0).toLocaleLowerCase(locale.value) + time.slice(1) });
}

function playActions(media: MediaItem): Action[] {
  if (media.kind === 'series') {
    const episode = nextUp.value ?? currentEpisode.value;
    if (!episode) return [];
    const code = `S${episode.seasonNumber ?? 1}E${episode.episodeNumber ?? 1}`;
    const label = t(episode.user.resumePositionMs ? 'detail.resumeEpisode' : 'detail.playEpisode', { code });
    return [{ key: 'play', label, icon: Play, filled: true, run: () => router.push(resumeRoute(episode)) }];
  }
  if (media.kind !== 'movie' && media.kind !== 'episode') return [];
  const started = fromStartAvailable(media.kind, media.user.resumePositionMs ?? 0);
  return [
    { key: 'play', label: started ? resumeLabel(media) : t('common.play'), icon: Play, filled: true, run: () => router.push(resumeRoute(media)) },
    ...(started ? [{ key: 'restart', label: t('detail.fromStart'), icon: RotateCcw, run: () => router.push(resumeRoute(media, true)) }] : []),
  ];
}

function favoriteAction(media: MediaItem): Action[] {
  const { capabilities, userData } = backend.value;
  if (!capabilities.favorites || !userData.setFavorite) return [];
  const { favorite } = media.user;
  return [{
    key: 'favorite', label: t('tv.favorite'), icon: Heart, on: favorite, filled: favorite,
    run: () => change('favorite', () => setFavorite(media, !favorite), 'audio.favoriteFailed'),
  }];
}

function watchedAction(media: MediaItem): Action {
  const { played } = media.user;
  // The focus hides the colour: the words say it too.
  const [on, off] = media.kind === 'series'
    ? ['detail.allWatched', 'detail.markAllWatchedShort'] : ['library.table.watched', 'detail.markWatchedShort'];
  return {
    key: 'watched', label: t(played ? on : off), icon: Check, on: played,
    run: () => change('watched', () => setWatched(media, !played), 'detail.watchedFailed'),
  };
}

const actions = computed<Action[]>(() => {
  const media = item.value;
  if (!media) return [];
  const { seasonId, seriesId } = media.kind === 'episode' ? media : {};
  return [
    ...playActions(media),
    ...(seriesId ? [{ key: 'series', label: t('tv.series'), icon: ListVideo, run: () => openItem(seasonId ?? seriesId) }] : []),
    ...(isOffline.value ? [] : [...favoriteAction(media), watchedAction(media)]),
  ];
});

/** One request at a time for each: OK pressed twice would undo what it has not done yet. */
const changing = new Set<string>();
async function change(what: string, request: () => Promise<void>, message: string) {
  if (changing.has(what)) return;
  changing.add(what);
  try {
    await request();
  } catch (e) {
    logger.error('[TV] Action failed:', e);
    showError(t(message));
  } finally {
    changing.delete(what);
  }
}

// ── Seasons ──────────────────────────────────────────────────────────────────

/** The episode the arrows are on: its summary shows below the row. */
const focusedId = ref<string | null>(null);
const focusedEpisode = computed(() => episodes.value.find(({ id }) => id === focusedId.value));

const duration = ({ durationMs }: Episode) => (durationMs && durationMs >= 60_000 ? formatDuration(Math.floor(durationMs / 1000)) : '');
const numbered = ({ episodeNumber, title }: Episode) => (episodeNumber == null ? title : `${episodeNumber}. ${title}`);

let pending: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
function stopFollowing() {
  clearTimeout(timer);
  pending = null;
}
function openSeason(id: string) {
  stopFollowing();
  void seasonTabs.open(id);
}
function followSeason(id: string) {
  stopFollowing();
  pending = id;
  timer = setTimeout(() => openSeason(id), FOLLOW_DELAY);
}
/** Down right before the delay: the episodes of the season that was highlighted. */
function leaveSeason(e: FocusEvent) {
  const next = e.relatedTarget as Element | null;
  const goesDown = next?.closest('[data-focus-key^="episode:"], [data-focus-key="loading"]');
  if (goesDown && pending) openSeason(pending);
  else stopFollowing();
}
onBeforeUnmount(stopFollowing);
</script>
