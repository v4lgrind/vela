<template>
  <div role="group" :aria-label="t('library.view.label')" class="flex shrink-0 gap-1 rounded-full border border-border-default bg-surface-hover p-0.5">
    <button v-for="view in VIEWS" :key="view.value" type="button" :aria-label="t(view.label)" :title="t(view.label)"
      :aria-pressed="viewMode === view.value"
      class="relative grid size-10 place-items-center rounded-full after:absolute after:-inset-0.5 after:content-[''] text-text-muted transition-colors hover:text-text-heading aria-pressed:bg-accent-purple aria-pressed:text-accent-ink"
      @click="emit('view', view.value)" @focus="followView(view.value)" @blur="stopFollowing">
      <component :is="view.icon" class="size-4" :stroke-width="1.8" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { LayoutGrid, List } from 'lucide-vue-next';
import { onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';

import { usePlatform } from '@/composables/usePlatform';

const props = defineProps<{ viewMode: 'grid' | 'list' }>();
const emit = defineEmits<{ view: ['grid' | 'list'] }>();

const { t } = useI18n();
const { isTv } = usePlatform();

const VIEWS = [
  { value: 'grid' as const, label: 'library.view.grid', icon: LayoutGrid },
  { value: 'list' as const, label: 'library.view.list', icon: List },
];

/** Television: the view follows the arrows, but not on the way to the sort. */
const FOLLOW_DELAY = 300;
let following: ReturnType<typeof setTimeout> | undefined;
const stopFollowing = () => clearTimeout(following);
function followView(view: 'grid' | 'list') {
  stopFollowing();
  if (isTv && view !== props.viewMode) following = setTimeout(() => emit('view', view), FOLLOW_DELAY);
}
onBeforeUnmount(stopFollowing);
</script>
