<template>
  <div class="relative h-dvh overflow-hidden bg-background text-text-primary">
    <TvPreview v-if="previewed" :item="previewed" />

    <!-- Scroll padding keeps the row's title in view: WebView 143 ignores a scroll margin set on the cards. -->
    <div v-if="hasCards" class="absolute inset-x-0 bottom-0 top-[238px] scroll-pt-12 overflow-y-auto pb-20 pt-3 scrollbar-hide">
      <TvRow v-for="row in rows" :key="row.key" :title="row.title">
        <TvCard v-for="item in row.items" :key="item.id" :item="item" :wide="row.wide" :title="resumeTitle(item)"
          :subtitle="row.wide ? remainingTime(item) || episodeLabel(item) : undefined" :data-focus-key="`${row.key}:${item.id}`"
          @focus="onFocus(item)" @click="open(row, item)" @tv-hold="held = item" />
      </TvRow>
    </div>

    <!-- First load: nothing cached yet -->
    <div v-else-if="isLoading" class="flex gap-4 pl-7 pt-[290px]" role="status" :aria-label="t('common.loading')">
      <Skeleton v-for="i in 4" :key="i" class="h-[104px] w-[184px] shrink-0 rounded-[10px]" />
    </div>

    <TvMessage v-else :message="message" @retry="loadMedia(true)" />

    <TvItemActions :item="held" :offline="isOffline" :set-watched="setWatched" :set-favorite="setFavorite" @close="held = null" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import TvCard from '@/components/tv/TvCard.vue';
import TvItemActions from '@/components/tv/TvItemActions.vue';
import TvMessage from '@/components/tv/TvMessage.vue';
import TvPreview from '@/components/tv/TvPreview.vue';
import TvRow from '@/components/tv/TvRow.vue';
import { Skeleton } from '@/components/ui/skeleton';
import { useHomeData } from '@/composables/useHomeData';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import type { MediaItem } from '@/domain';
import { useHomeStore } from '@/store/home-store';
import { useSessionStore } from '@/store/session-store';
import { episodeLabel, remainingTime, resumeRoute, resumeTitle } from '@/utils/homeCards';
import { itemRoute } from '@/utils/libraryView';
import { signInAgainQuery } from '@/utils/tvSignIn';

type Row = { key: string; title: string; items: MediaItem[]; wide: boolean };

/** Holding an arrow key must not load a large image per card passed. */
const PREVIEW_DELAY_MS = 220;

const { t } = useI18n();
const router = useRouter();
const homeStore = useHomeStore();
const session = useSessionStore();
const { libraries, resumeItems, nextUpItems, latestByLibrary, loading, latestLoading, error, isRefused, isOffline, loadMedia, markPlayed, setFavorite } = useHomeData();

const rows = computed<Row[]>(() => [
  { key: 'resume', title: t('home.continueWatching'), items: resumeItems.value, wide: true },
  { key: 'next', title: t('home.nextUp'), items: nextUpItems.value, wide: true },
  ...libraries.value.map((lib) => ({
    key: lib.id, title: t('home.recentlyAdded', { library: lib.title }), items: latestByLibrary.value[lib.id] ?? [], wide: false,
  })),
].filter((row) => row.items.length));
const hasCards = computed(() => rows.value.length > 0);
const isLoading = computed(() => !isOffline.value && (loading.value || latestLoading.value));
const message = computed(() => (isOffline.value ? t('tv.offline') : error.value ?? t('tv.emptyHome')));

/** The card OK is held on: its actions are open. */
const held = ref<MediaItem | null>(null);

const previewed = shallowRef<MediaItem | null>(null);
let previewTimer: ReturnType<typeof setTimeout> | undefined;

function onFocus(item: MediaItem) {
  clearTimeout(previewTimer);
  if (!previewed.value) previewed.value = item;
  else previewTimer = setTimeout(() => { previewed.value = item; }, PREVIEW_DELAY_MS);
}

/** Rows of things under way play at once; recent titles open their page. */
function open(row: Row, item: MediaItem) {
  router.push(row.wide ? resumeRoute(item) : itemRoute(item));
}

useTvFocusRestore(computed(() => hasCards.value || !isLoading.value));

watch(isRefused, (refused) => {
  const account = session.active;
  if (!refused || !account) return;
  session.signOut();
  void router.replace({ name: 'login', query: signInAgainQuery(account) });
});

// No refresh button on television: fresh data loads behind the saved home at each opening, when the app
// comes back to the screen (it stays open for days), and after a change (the next episode to watch).
homeStore.markStale();
function refresh() {
  homeStore.markStale();
  void loadMedia();
}
function onVisible() {
  // After an error, useHomeData already retries by itself.
  if (document.visibilityState !== 'hidden' && !error.value) refresh();
}
const setWatched = (item: MediaItem, played: boolean) => markPlayed(item, played).then(refresh);
onMounted(() => document.addEventListener('visibilitychange', onVisible));
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible);
  clearTimeout(previewTimer);
});
</script>
