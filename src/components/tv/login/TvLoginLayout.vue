<template>
  <!-- What this step is about on the left, what to do on the right. -->
  <div class="grid h-dvh grid-cols-[360px_1fr] gap-14 bg-background px-16 text-text-body">
    <div class="pt-16">
      <h1 class="text-[40px] font-bold leading-[1.1] text-text-heading">{{ title }}</h1>
      <p v-if="text" class="mt-4 text-[19px] leading-[1.45]">{{ text }}</p>
    </div>
    <!-- Room for the ring of a field, which this block would cut. -->
    <div data-tv-start class="-mx-2 min-h-0 overflow-y-auto scroll-py-24 px-2 pb-10 pt-16 scrollbar-hide">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; text?: string }>();
</script>
