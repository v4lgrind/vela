<template>
  <!-- One line of a list: what it is on the left, its current value on the right. -->
  <div data-tv-row>
    <button type="button" data-tv-button v-bind="$attrs" class="group/line flex min-h-14 w-full items-center gap-4 rounded-xl bg-surface px-5 py-2 text-left text-xl font-medium text-text-heading">
      <component :is="icon" v-if="icon" class="size-6 shrink-0 text-accent-purple group-focus/line:text-background" :stroke-width="1.8" aria-hidden="true" />
      <span class="min-w-0 flex-1">
        <span class="block truncate">{{ label }}</span>
        <span v-if="hint" class="block truncate text-base font-normal text-text-muted group-focus/line:text-background/75">{{ hint }}</span>
      </span>
      <span v-if="value" class="max-w-[60%] shrink-0 truncate text-lg font-normal text-text-muted group-focus/line:text-background/75">{{ value }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue';

defineOptions({ inheritAttrs: false });
defineProps<{ label: string; icon?: Component; hint?: string; value?: string }>();
</script>
