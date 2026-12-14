<template>
  <!-- Desktop home: the latest item in progress, full bleed under the page gutter and the status bar. -->
  <section :aria-label="t('home.hero.label')"
    class="relative -mx-gutter-desktop -mt-[calc(var(--sat,env(safe-area-inset-top,0px))+12px)] flex h-[clamp(460px,62vh,860px)] items-end">
    <div class="absolute inset-0 overflow-hidden bg-surface" aria-hidden="true">
      <img v-if="backdropUrl" :src="backdropUrl" alt="" class="size-full object-cover" @error="backdropFailed = true" />
      <!-- The backdrop fades into the page and never competes with the title. -->
      <div class="absolute inset-0 hero-fade" />
    </div>

    <div class="absolute right-gutter-desktop top-[calc(var(--sat,env(safe-area-inset-top,0px))+24px)] z-[1] flex gap-2">
      <slot name="tools" />
    </div>

    <div class="relative max-w-[820px] px-gutter-desktop pb-10">
      <div class="text-caption font-semibold uppercase tracking-[0.08em] text-accent-purple">{{ t('home.hero.resume') }}</div>
      <h2 class="mt-2.5 mb-1.5 line-clamp-2 text-[clamp(40px,3.4vw,68px)] font-bold leading-[1.04] tracking-[-0.025em] text-text-heading">
        {{ title }}
      </h2>
      <div v-if="episodeLine" data-hero-episode class="text-xl font-semibold text-text-heading">{{ episodeLine }}</div>
      <div data-hero-meta class="mt-2 text-body text-text-muted">{{ meta }}</div>
      <p v-if="shown.overview" class="mt-3.5 line-clamp-3 max-w-[62ch] text-body text-text-primary">{{ shown.overview }}</p>
      <div v-if="percent" class="mt-4 flex items-center gap-3 text-caption text-text-muted">
        <span data-hero-progress class="h-1 w-[280px] overflow-hidden rounded-full bg-text-heading/20">
          <span class="block h-full bg-accent-purple" :style="{ width: `${percent}%` }" />
        </span>
        {{ timeLeft }}
      </div>
      <div class="mt-6 flex gap-3">
        <button type="button" data-hero-play
          class="inline-flex h-[50px] min-w-[200px] items-center justify-center gap-2.5 rounded-2xl bg-accent-purple px-7 text-body font-semibold text-accent-ink transition hover:bg-accent-purple-light active:scale-[0.98]"
          @click="play">
          <Play class="size-5 fill-current" :stroke-width="1.8" aria-hidden="true" />
          {{ t('home.hero.resume') }}
        </button>
        <button type="button" data-hero-details
          class="inline-flex h-[50px] items-center gap-2.5 rounded-2xl bg-text-heading/12 px-7 text-body font-semibold text-text-heading backdrop-blur-md transition hover:bg-text-heading/18 active:scale-[0.98]"
          @click="openDetails">
          <Info class="size-5" :stroke-width="1.8" aria-hidden="true" />
          {{ t('home.hero.details') }}
        </button>
        <button type="button" data-hero-played :disabled="marking"
          :title="t('home.markPlayed')" :aria-label="t('home.markPlayed')"
          class="inline-flex size-[50px] items-center justify-center rounded-2xl bg-text-heading/12 text-text-heading backdrop-blur-md transition hover:bg-text-heading/18 active:scale-[0.98] disabled:opacity-60"
          @click="emit('markPlayed')">
          <Loader2 v-if="marking" class="size-5 animate-spin" :stroke-width="1.8" aria-hidden="true" />
          <Check v-else class="size-5" :stroke-width="1.8" aria-hidden="true" />
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Check, Info, Loader2, Play } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { useBackend, useImageUrl } from '@/composables/useBackend';
import { playedPercent, remainingMs } from '@/domain';
import type { MediaItem } from '@/domain';
import { formatDuration, formatRemaining } from '@/i18n/format';

const props = defineProps<{ item: MediaItem; marking?: boolean }>();
const emit = defineEmits<{ markPlayed: [] }>();

const { t } = useI18n();
const router = useRouter();
const backend = useBackend();
const imageUrl = useImageUrl();

// The list item is shown at once; its detailed copy (genres, duration) replaces it when it arrives.
const detailed = ref<MediaItem | null>(null);
watch(() => props.item.id, async (id) => {
  detailed.value = null;
  try {
    const full = await backend.value.catalog.item(id);
    if (full.id === props.item.id) detailed.value = full;
  } catch { /* keep the list item */ }
}, { immediate: true });

const shown = computed(() => ({ ...props.item, ...(detailed.value ?? {}), user: props.item.user }) as MediaItem);

const backdropFailed = ref(false);
watch(() => props.item.id, () => { backdropFailed.value = false; });
const backdropUrl = computed(() => (backdropFailed.value ? '' : imageUrl(props.item.images.backdrop, { width: 1920, height: 1080 })));

const title = computed(() => (shown.value.kind === 'episode' ? shown.value.seriesTitle || shown.value.title : shown.value.title));
const episodeLine = computed(() => {
  const item = shown.value;
  if (item.kind !== 'episode') return '';
  return t('home.hero.episode', { season: item.seasonNumber ?? '', episode: item.episodeNumber ?? '', title: item.title });
});
const meta = computed(() => {
  const item = shown.value;
  const parts = [item.year ? String(item.year) : '', ...item.genres.slice(0, 2)];
  if (item.durationMs) parts.push(formatDuration(Math.round(item.durationMs / 1000)));
  return parts.filter(Boolean).join(' · ');
});
const percent = computed(() => Math.round(playedPercent(shown.value) * 100) / 100);
const timeLeft = computed(() => {
  const left = remainingMs(shown.value);
  return left ? formatRemaining(Math.floor(left / 1000)) : '';
});

function play() {
  const startMs = props.item.user.resumePositionMs;
  router.push({ name: 'Player', params: { id: props.item.id }, query: startMs ? { startMs: String(startMs) } : {} });
}

function openDetails() {
  router.push({ name: 'ItemDetails', params: { id: props.item.id } });
}
</script>

<style scoped>
.hero-fade {
  background:
    linear-gradient(to top, var(--color-background) 0%, color-mix(in srgb, var(--color-background) 55%, transparent) 28%, transparent 60%),
    linear-gradient(to right, var(--color-background) 0%, color-mix(in srgb, var(--color-background) 75%, transparent) 30%, transparent 62%);
}
</style>
