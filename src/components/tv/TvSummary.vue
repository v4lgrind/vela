<template>
  <!-- Three lines; when that is not all of it, OK opens the rest. -->
  <div :data-tv-row="cut ? '' : undefined">
    <component :is="cut ? 'button' : 'div'" :type="cut ? 'button' : undefined" :aria-label="cut ? t('tv.overview') : undefined"
      class="-mx-2 block scroll-mt-[500px]! rounded-lg px-2 py-1 text-left" @click="open = cut">
      <span ref="summary" class="line-clamp-3 text-xl leading-[1.42] text-text-body">{{ text }}</span>
    </component>
    <Dialog v-model:open="open">
      <DialogContent :aria-describedby="undefined"
        class="w-[620px] max-w-none gap-4 rounded-2xl border-border-default bg-surface p-7 shadow-none sm:rounded-2xl [&>button]:hidden">
        <DialogTitle class="text-[22px] font-semibold leading-snug text-text-heading">{{ title }}</DialogTitle>
        <!-- Focusable: up and down scroll it. -->
        <p tabindex="0" class="max-h-[340px] overflow-y-auto whitespace-pre-line p-3 text-xl leading-relaxed text-text-body scrollbar-hide">{{ text }}</p>
      </DialogContent>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

defineProps<{ title: string; text: string }>();

const { t } = useI18n();
const open = ref(false);
const summary = ref<HTMLElement | null>(null);
const cut = ref(false);

function measure() {
  const el = summary.value;
  cut.value = el !== null && el.scrollHeight > el.clientHeight + 2;
}
onMounted(() => {
  measure();
  // The app's own font can come later, wider or narrower.
  void document.fonts?.ready.then(measure);
});
</script>
