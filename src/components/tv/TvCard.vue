<template>
  <button type="button" data-tv-card :aria-label="[title, subtitle, item.user.played && t('library.table.watched')].filter(Boolean).join(', ')"
    class="group/card block shrink-0 text-left" :class="fill ? 'w-full' : wide ? 'w-[184px]' : 'w-[104px]'">
    <span class="relative block overflow-hidden rounded-[10px] bg-surface-raised outline-offset-3 outline-text-heading
                 transition-transform duration-150 group-focus/card:scale-[1.06] group-focus/card:outline-4"
      :class="[wide ? 'h-[104px]' : 'aspect-[2/3]', fill && 'origin-bottom group-focus/card:scale-[1.04]!']">
      <LazyImg :src="image" alt="" :kind="item.kind" class="block size-full object-cover" />
      <span v-if="percent" class="absolute inset-x-0 bottom-0 h-[5px] bg-white/30">
        <span class="block h-full bg-accent-purple" :style="{ width: `${percent}%` }" />
      </span>
      <span v-if="item.user.played" data-watched class="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-accent-purple">
        <Check class="size-3 text-accent-ink" :stroke-width="3" />
      </span>
    </span>
    <template v-if="wide">
      <span class="mt-2.5 block truncate text-base font-medium leading-5 text-text-muted group-focus/card:text-text-heading">{{ title }}</span>
      <span class="block truncate text-[15px] leading-[18px] text-text-muted">{{ subtitle || ' ' }}</span>
    </template>
    <span v-else-if="captioned" class="mt-2.5 line-clamp-2 text-sm font-medium leading-[18px] text-text-muted group-focus/card:text-text-heading">{{ title }}</span>
  </button>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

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
  /** Its own picture rather than the backdrop: the episodes of a series all share that one. */
  still?: boolean;
  /** Title below the poster. */
  captioned?: boolean;
  /** As wide as its column in the library, seven to a row. */
  fill?: boolean;
}>();

const { t } = useI18n();
const imageUrl = useImageUrl();
// Rendered sizes in CSS px (useImageUrl scales them to the screen density).
const image = computed(() => {
  const { backdrop, thumb, poster } = props.item.images;
  const wide = props.still ? thumb ?? backdrop : backdrop ?? thumb;
  if (props.wide) return imageUrl(wide ?? poster, { width: 184, height: 104 });
  // A seventh of the page, less the menu and the margins.
  const width = props.fill ? Math.ceil(window.innerWidth / 8) : 104;
  return imageUrl(poster, { width, height: width * 1.5 });
});
const percent = computed(() => playedPercent(props.item));
</script>
