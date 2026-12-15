<template>
  <!-- Desktop detail hero: full-bleed backdrop, cover on the left, everything else on the right. -->
  <section class="relative flex min-h-[clamp(520px,72vh,900px)] items-end overflow-hidden">
    <div data-backdrop class="absolute inset-0">
      <LazyImg v-if="backdrop" :src="backdrop" alt="" :kind="kind"
        :class="cn('size-full object-cover', blurBackdrop && 'scale-125 opacity-70 blur-3xl')" />
      <div v-else class="absolute inset-0 bg-gradient-to-br from-surface-raised to-background" />
      <!-- Fades into the page at the bottom and behind the info on the left (theme tokens: readable in the day theme). -->
      <div class="absolute inset-0 bg-[linear-gradient(to_top,var(--color-background)_0%,color-mix(in_srgb,var(--color-background)_70%,transparent)_35%,transparent_75%)]" />
      <div class="absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_srgb,var(--color-background)_80%,transparent)_0%,transparent_70%)]" />
    </div>
    <div class="absolute inset-x-gutter-desktop top-6 z-[2] flex items-center justify-between">
      <slot name="top" />
    </div>
    <div data-hero-grid
      :class="cn('relative grid w-full items-end gap-[clamp(32px,3vw,56px)] px-gutter-desktop pt-[120px] pb-10',
                 coverShape !== 'none' && 'grid-cols-[clamp(220px,14vw,320px)_minmax(0,1fr)]')">
      <div v-if="coverShape !== 'none'" data-cover
        :class="cn('overflow-hidden rounded-xl bg-surface-raised shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]',
                   coverShape === 'square' ? 'aspect-square' : 'aspect-[2/3]')">
        <!-- An empty src shows the kind's placeholder tile (playlist without art, offline without cache). -->
        <LazyImg :src="cover ?? ''" alt="" :kind="kind" class="size-full object-cover" />
      </div>
      <div class="min-w-0 max-w-[1100px]">
        <slot />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import LazyImg from '@/components/LazyImg.vue';
import type { MediaItem } from '@/domain';
import { cn } from '@/lib/utils';

defineProps<{
  backdrop: string;
  cover?: string;
  coverShape: 'poster' | 'square' | 'none';
  /** Picks the placeholder icon when an image is missing. */
  kind: MediaItem['kind'];
  /** The backdrop is the cover itself (albums without fan art): blur it into a colour wash. */
  blurBackdrop?: boolean;
}>();
</script>
