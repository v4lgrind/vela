<template>
  <section class="pb-3">
    <h2 v-if="title" class="px-7 text-[22px] font-semibold leading-7 text-text-body">{{ title }}</h2>
    <!-- Padding inside the scroller: it would otherwise cut the ring around the focused card. -->
    <div data-tv-row class="flex items-start scroll-pl-7 gap-4 overflow-x-auto py-3 pl-7 pr-12 scrollbar-hide">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{ title?: string }>();
</script>
