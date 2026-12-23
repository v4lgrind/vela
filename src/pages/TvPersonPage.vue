<template>
  <!-- Scroll padding, the height of the header: it stays in view on the first row, then the row above does. -->
  <div class="h-dvh scroll-pt-[300px] overflow-y-auto overflow-x-hidden bg-background pb-12 text-text-primary scrollbar-hide">
    <template v-if="person || titles.length">
      <header v-if="person" class="flex gap-7 pb-7 pl-7 pr-12 pt-11">
        <LazyImg :src="imageUrl(person.images.poster, { width: 128, height: 192 })" alt="" kind="person" class="h-48 w-32 shrink-0 rounded-[10px] object-cover object-top" />
        <div class="min-w-0 max-w-[600px]">
          <h1 class="line-clamp-2 text-[42px] font-bold leading-[1.1] text-text-heading">{{ person.title }}</h1>
          <p v-if="titles.length" class="mt-2.5 text-xl font-medium text-text-body">{{ t('person.titles', titles.length) }}</p>
          <TvSummary v-if="person.overview" class="mt-1.5" :title="person.title" :text="person.overview" />
        </div>
      </header>
      <div v-if="rows.length" data-tv-start :class="!person && 'pt-11'">
        <TvRow v-for="row in rows" :key="row.kind" :title="t(row.label)">
          <TvCard v-for="item in row.items" :key="item.id" :item="item" :title="item.title" captioned :data-focus-key="`title:${item.id}`"
            @click="router.push(itemRoute(item))" @tv-hold="hold(item)" />
        </TvRow>
      </div>
      <!-- Focusable: without anything to select, the menu would open. -->
      <div v-else data-tv-row data-tv-start class="px-5">
        <p tabindex="0" class="m-0 w-max px-2 py-1 text-[22px] text-text-body">{{ t('person.empty') }}</p>
      </div>
    </template>

    <TvMessage v-else-if="failed" :message="t(isOffline ? 'tv.offline' : 'detail.loadError')" @retry="load" />
    <div v-else class="flex gap-7 pl-7 pt-11" role="status" :aria-label="t('common.loading')">
      <Skeleton class="h-48 w-32 rounded-[10px]" />
      <Skeleton class="h-10 w-[320px] rounded-lg" />
    </div>

    <TvItemActions :item="held" :offline="isOffline" :set-watched="setWatched" :set-favorite="setFavorite" @close="held = null" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import LazyImg from '@/components/LazyImg.vue';
import TvCard from '@/components/tv/TvCard.vue';
import TvItemActions from '@/components/tv/TvItemActions.vue';
import TvMessage from '@/components/tv/TvMessage.vue';
import TvRow from '@/components/tv/TvRow.vue';
import TvSummary from '@/components/tv/TvSummary.vue';
import { Skeleton } from '@/components/ui/skeleton';
import { useBackend, useImageUrl } from '@/composables/useBackend';
import { useRetryWhileFailed } from '@/composables/useRetryWhileFailed';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import { useTvItemActions } from '@/composables/useTvItemActions';
import type { MediaItem, Person } from '@/domain';
import { useOfflineStore } from '@/store/offline-store';
import { itemRoute } from '@/utils/libraryView';
import { logger } from '@/utils/logger';

const props = defineProps<{ id: string }>();

const { t } = useI18n();
const router = useRouter();
const backend = useBackend();
const imageUrl = useImageUrl();
const offlineStore = useOfflineStore();
const isOffline = computed(() => !offlineStore.isFullyOnline);

const person = ref<Person | null>(null);
const titles = ref<MediaItem[]>([]);
const loading = ref(true);
const failed = ref(false);

const rows = computed(() => [
  { kind: 'movie', label: 'search.tabs.movies' },
  { kind: 'series', label: 'search.tabs.shows' },
].map((row) => ({ ...row, items: titles.value.filter(({ kind }) => kind === row.kind) })).filter(({ items }) => items.length));

async function load() {
  try {
    const { catalog } = backend.value;
    [person.value, titles.value] = await Promise.all([
      // The titles are worth showing without it.
      catalog.person(props.id).catch((e) => { logger.error('[TV] Person not found:', e); return null; }),
      catalog.filmography(props.id),
    ]);
    failed.value = !person.value && !titles.value.length;
  } catch (e) {
    logger.error('[TV] Person not loaded:', e);
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

const { held, hold, setWatched, setFavorite } = useTvItemActions();
void load();
useRetryWhileFailed(failed, load);
useTvFocusRestore(computed(() => !loading.value));
</script>
