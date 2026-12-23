<template>
  <!-- Desktop episode cards: 16:9 still, É#, title, duration, 3-line synopsis, marks and quick actions. -->
  <!-- Actions show on hover with a mouse only: the desktop layout also runs on touch tablets, where they stay visible. -->
  <div data-episode-grid class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,620px),1fr))] gap-x-8 gap-y-6">
    <div v-for="ep in episodes" :key="ep.id" data-episode tabindex="0" role="group"
      :aria-label="`${t('detail.episodeShort', { n: ep.episodeNumber ?? '?' })} ${ep.title}`"
      class="group -m-3 grid cursor-pointer grid-cols-[clamp(200px,12vw,280px)_minmax(0,1fr)] gap-4 rounded-xl p-3 outline-none transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover"
      @click="emit('open', ep)" @keydown.enter.self="emit('open', ep)" @keydown.space.self.prevent="emit('open', ep)">
      <div class="relative aspect-video overflow-hidden rounded-[10px] bg-surface-raised" :class="ep.user.played && 'opacity-60'">
        <LazyImg :src="thumbOf(ep)" :alt="ep.title" kind="episode" class="size-full object-cover" />
        <div class="absolute inset-0 grid place-items-center transition-opacity pointer-fine:bg-black/45 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 group-focus-visible:opacity-100 group-focus-within:opacity-100">
          <button type="button" :aria-label="t('common.play')" class="grid size-11 place-items-center rounded-full bg-white/90 text-black shadow-lg"
            @click.stop="emit('play', ep)">
            <Play class="size-4 fill-current" :stroke-width="1.8" />
          </button>
        </div>
        <span v-if="ep.user.played" data-watched-mark :title="t('library.table.watched')"
          class="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-accent-purple text-accent-ink">
          <Check class="size-3.5" :stroke-width="2.5" />
        </span>
        <div v-if="progress(ep) > 0 && progress(ep) < 100" class="absolute inset-x-0 bottom-0 h-1 bg-white/20">
          <div data-progress class="h-full bg-accent-purple" :style="{ width: progress(ep) + '%' }" />
        </div>
      </div>
      <div class="min-w-0 pt-0.5">
        <div class="flex items-baseline gap-2.5">
          <span class="shrink-0 text-[13px] font-semibold text-text-muted">{{ t('detail.episodeShort', { n: ep.episodeNumber ?? '?' }) }}</span>
          <span class="min-w-0 flex-1 truncate text-base font-semibold" :class="ep.user.played ? 'text-text-muted' : 'text-text-heading'">{{ ep.title }}</span>
          <span v-if="ep.durationMs" class="shrink-0 text-[13px] text-text-muted">{{ formatMsHuman(ep.durationMs) }}</span>
        </div>
        <p class="mt-1.5 mb-0 line-clamp-3 text-sm leading-[1.45]" :class="ep.overview ? 'text-text-body' : 'italic text-text-subtle'">
          {{ ep.overview || t('detail.noSynopsis') }}
        </p>
        <div class="mt-1 flex gap-1 text-text-muted">
          <span v-if="offlineStore.isItemDownloaded(ep.id)" class="grid size-11 place-items-center text-accent-purple" :title="t('common.downloaded')">
            <DownloadIcon class="size-4" :stroke-width="1.8" :aria-label="t('common.downloaded')" role="img" />
          </span>
          <span v-else-if="downloadStore.isDownloading(ep.id)" class="grid size-11 place-items-center text-accent-purple"
            :title="t('detail.downloading', { percent: downloadStore.getTask(ep.id)?.progress ?? 0 })">
            <Loader2 class="size-4 animate-spin" :stroke-width="1.8" />
          </span>
          <button v-else-if="!isTv" type="button" :aria-label="t('detail.download')" :title="t('detail.download')"
            class="grid size-11 place-items-center rounded-full transition-opacity hover:text-text-heading pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 group-focus-visible:opacity-100 focus-visible:opacity-100"
            @click.stop="emit('download', ep)">
            <DownloadIcon class="size-4" :stroke-width="1.8" />
          </button>
          <button type="button" :aria-pressed="ep.user.played"
            :aria-label="ep.user.played ? t('common.markUnwatched') : t('common.markWatched')" :title="ep.user.played ? t('common.markUnwatched') : t('common.markWatched')"
            class="grid size-11 place-items-center rounded-full transition-opacity hover:text-text-heading"
            :class="ep.user.played ? 'text-accent-purple' : 'pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 group-focus-visible:opacity-100 focus-visible:opacity-100'"
            @click.stop="emit('watched', ep)">
            <Check class="size-4" :stroke-width="1.8" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check, Download as DownloadIcon, Loader2, Play } from 'lucide-vue-next';
import { useI18n } from 'vue-i18n';

import LazyImg from '@/components/LazyImg.vue';
import { usePlatform } from '@/composables/usePlatform';
import { playedPercent, type Episode } from '@/domain';
import { useDownloadStore } from '@/store/download-store';
import { useOfflineStore } from '@/store/offline-store';
import { formatMsHuman } from '@/utils/helpers';

defineProps<{ episodes: Episode[]; thumbOf: (episode: Episode) => string }>();
const emit = defineEmits<{ open: [Episode]; play: [Episode]; download: [Episode]; watched: [Episode] }>();

const { t } = useI18n();
// Nothing is downloaded on television.
const { isTv } = usePlatform();
const offlineStore = useOfflineStore();
const downloadStore = useDownloadStore();
const progress = (ep: Episode) => playedPercent(ep);
</script>
