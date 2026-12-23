<template>
  <!-- What the focused card is about (the card already says its title to screen readers). The image follows the screen's top right corner. -->
  <div data-tv-preview class="pointer-events-none absolute inset-x-0 top-0 h-[326px]" aria-hidden="true">
    <div class="absolute right-0 top-0 h-full w-[580px] overflow-hidden">
      <img v-if="backdrop" :key="item.id" :src="backdrop" alt="" class="size-full object-cover opacity-0 transition-opacity duration-300"
        @load="($event.target as HTMLElement).classList.remove('opacity-0')" />
      <div class="absolute -inset-px bg-[linear-gradient(90deg,var(--color-background),rgb(0_0_0/.55)_34%,transparent_68%),linear-gradient(0deg,var(--color-background),transparent_42%)]" />
    </div>
    <div class="absolute left-7 top-9 w-[440px]">
      <h1 class="line-clamp-2 text-[34px] font-bold leading-[1.1] text-text-heading">{{ title }}</h1>
      <p class="mt-2.5 truncate text-base font-medium text-text-body">{{ facts }}</p>
      <p class="mt-2.5 text-base leading-snug text-text-body" :class="title.length > 24 ? 'line-clamp-2' : 'line-clamp-3'">{{ item.overview }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import { useImageUrl } from '@/composables/useBackend';
import type { MediaItem } from '@/domain';
import { formatDuration } from '@/i18n/format';
import { episodeLabel, resumeTitle } from '@/utils/homeCards';

const props = defineProps<{ item: MediaItem }>();

const imageUrl = useImageUrl();
const backdrop = computed(() => imageUrl(props.item.images.backdrop, { width: 580, height: 326 }));
const title = computed(() => resumeTitle(props.item));
const facts = computed(() => {
  const { item } = props;
  const duration = item.durationMs ? formatDuration(Math.floor(item.durationMs / 1000)) : '';
  return [item.kind === 'episode' ? episodeLabel(item) : item.year, duration, item.contentRating].filter(Boolean).join(' · ');
});
</script>
