<template>
  <div role="group" :aria-label="t('library.view.label')" class="flex shrink-0 gap-1 rounded-full border border-border-default bg-surface-hover p-0.5">
    <button v-for="view in VIEWS" :key="view.value" type="button" :aria-label="t(view.label)" :title="t(view.label)"
      :aria-pressed="viewMode === view.value"
      class="relative grid size-10 place-items-center rounded-full after:absolute after:-inset-0.5 after:content-[''] text-text-muted transition-colors hover:text-text-heading aria-pressed:bg-accent-purple aria-pressed:text-accent-ink"
      @click="emit('view', view.value)" @focus="viewMode !== view.value && follow(() => emit('view', view.value))" @blur="stop">
      <component :is="view.icon" class="size-4" :stroke-width="1.8" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { LayoutGrid, List } from 'lucide-vue-next';
import { useI18n } from 'vue-i18n';

import { useTvFollow } from '@/composables/useTvFollow';

defineProps<{ viewMode: 'grid' | 'list' }>();
const emit = defineEmits<{ view: ['grid' | 'list'] }>();

const { t } = useI18n();
const { follow, stop } = useTvFollow();

const VIEWS = [
  { value: 'grid' as const, label: 'library.view.grid', icon: LayoutGrid },
  { value: 'list' as const, label: 'library.view.list', icon: List },
];
</script>
