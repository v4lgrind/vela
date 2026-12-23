<template>
  <!-- A person to pick, in a row; the actions of a saved account open when OK is held. -->
  <button type="button" data-tv-card class="group/avatar w-[148px] shrink-0 text-center text-text-muted focus:text-text-heading disabled:opacity-60">
    <span class="mx-auto mb-3.5 grid size-[124px] place-items-center overflow-hidden rounded-full bg-surface-raised text-[46px] font-semibold uppercase text-accent-purple
                 outline-offset-4 outline-text-heading transition-transform duration-150 group-focus/avatar:scale-105 group-focus/avatar:outline-4">
      <img v-if="image" :src="image" alt="" class="size-full object-cover" />
      <slot v-else>{{ name.charAt(0) }}</slot>
    </span>
    <span class="flex items-center justify-center gap-1.5 text-xl font-medium">
      <Lock v-if="locked" class="size-4 shrink-0" :aria-label="t('login.pinProtected')" />
      <span class="truncate">{{ name }}</span>
    </span>
    <span v-if="detail" class="block truncate text-base">{{ detail }}</span>
  </button>
</template>

<script setup lang="ts">
import { Lock } from 'lucide-vue-next';
import { useI18n } from 'vue-i18n';

defineProps<{ name: string; detail?: string; image?: string; locked?: boolean }>();
const { t } = useI18n();
</script>
