<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';

const props = defineProps<{
  title: string;
  to?: RouteLocationRaw;
  /** "See all" link shown from 1280px only (phones and tablets keep the tile at the end of the rail). */
  seeAllDesktop?: RouteLocationRaw;
}>();

const { t } = useI18n();
</script>

<template>
  <section class="mt-section first:mt-0">
    <div class="mb-3 flex items-center justify-between gap-3">
      <h2 class="text-section font-semibold text-text-heading xl:text-section-desktop xl:tracking-[-0.01em]">{{ props.title }}</h2>
      <slot name="actions" />
      <RouterLink
        v-if="props.to"
        :to="props.to"
        class="inline-flex min-h-11 items-center text-caption font-medium text-accent-purple">
        {{ t('common.seeAll') }}
      </RouterLink>
      <RouterLink
        v-if="props.seeAllDesktop"
        :to="props.seeAllDesktop"
        class="hidden min-h-11 items-center gap-1.5 px-1 text-caption font-medium text-accent-purple transition-colors hover:text-accent-purple-light xl:inline-flex">
        {{ t('common.seeAll') }}
        <ArrowRight class="size-4" :stroke-width="1.8" aria-hidden="true" />
      </RouterLink>
    </div>
    <slot />
  </section>
</template>
