<template>
  <button type="button" data-tv-card :aria-label="[title, subtitle].filter(Boolean).join(', ')"
    class="group/card block shrink-0 scroll-mt-12 text-left" :class="wide ? 'w-[184px]' : 'w-[104px]'">
    <span class="relative block overflow-hidden rounded-[10px] bg-surface-raised outline-offset-3 outline-accent-purple
                 transition-transform duration-150 group-focus/card:scale-105 group-focus/card:outline-3"
      :class="wide ? 'h-[104px]' : 'h-[156px]'">
      <LazyImg :src="image" alt="" :kind="item.kind" class="block size-full object-cover" />
      <span v-if="percent" class="absolute inset-x-0 bottom-0 h-[5px] bg-white/30">
        <span class="block h-full bg-accent-purple" :style="{ width: `${percent}%` }" />
      </span>
    </span>
    <template v-if="wide">
      <span class="mt-2.5 block truncate text-[15px] font-medium leading-5 text-text-muted group-focus/card:text-text-heading">{{ title }}</span>
      <span class="block truncate text-sm leading-[18px] text-text-muted">{{ subtitle || ' ' }}</span>
    </template>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import LazyImg from '@/components/LazyImg.vue';
import { useImageUrl } from '@/composables/useBackend';
import { playedPercent } from '@/domain';
import type { MediaItem } from '@/domain';

const props = defineProps<{
  item: MediaItem;
  title: string;
  subtitle?: string;
  /** 16:9 with its title below, instead of a poster. */
  wide?: boolean;
}>();

const imageUrl = useImageUrl();
// Rendered sizes in CSS px (useImageUrl scales them to the screen density).
const image = computed(() => {
  const { backdrop, thumb, poster } = props.item.images;
  return props.wide ? imageUrl(backdrop ?? thumb ?? poster, { width: 184, height: 104 }) : imageUrl(poster, { width: 104, height: 156 });
});
const percent = computed(() => playedPercent(props.item));
</script>
