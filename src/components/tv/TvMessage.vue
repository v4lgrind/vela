<template>
  <!-- Nothing to show, and what to do about it: there is always something to focus. -->
  <div data-tv-passing class="flex h-full flex-col items-start justify-center gap-6 pl-7 pr-12">
    <p class="max-w-[560px] text-[22px] text-text-body">{{ message }}</p>
    <div data-tv-row>
      <button type="button" data-tv-button class="h-11 rounded-[10px] bg-surface-raised px-5 text-[17px] font-semibold text-text-heading" @click="emit('retry')">
        {{ t('tv.retry') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

defineProps<{ message: string }>();
const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();
</script>
