<template>
  <button type="button" data-tv-card :aria-label="[person.name, person.character].filter(Boolean).join(', ')" class="group/card block w-[104px] shrink-0 text-center">
    <span class="block size-[104px] overflow-hidden rounded-full bg-surface-raised outline-offset-3 outline-text-heading
                 transition-transform duration-150 group-focus/card:scale-[1.06] group-focus/card:outline-4">
      <LazyImg :src="imageUrl(person.image, { width: 104, height: 156 })" alt="" kind="person" class="block size-full object-cover object-top" />
    </span>
    <span class="mt-2.5 block truncate text-sm font-medium leading-[18px] text-text-muted group-focus/card:text-text-heading">{{ person.name }}</span>
    <span class="block truncate text-sm leading-[18px] text-text-muted">{{ person.character }}</span>
  </button>
</template>

<script setup lang="ts">
import LazyImg from '@/components/LazyImg.vue';
import { useImageUrl } from '@/composables/useBackend';
import type { Credit } from '@/domain';

defineProps<{ person: Credit }>();

const imageUrl = useImageUrl();
</script>
