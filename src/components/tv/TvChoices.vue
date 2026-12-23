<template>
  <!-- A list to pick from, over the page; Back closes it. -->
  <Dialog v-model:open="open">
    <DialogContent :aria-describedby="undefined" @open-auto-focus="startOnChoice"
      class="flex max-h-[486px] w-[380px] flex-col gap-2 rounded-2xl border-border-default bg-surface p-6 shadow-none sm:rounded-2xl [&>button]:hidden">
      <DialogTitle class="mb-2 text-[22px] font-semibold leading-snug text-text-heading">{{ title }}</DialogTitle>
      <div class="-mx-2 flex flex-col gap-1.5 overflow-y-auto px-2 scrollbar-hide">
        <template v-for="(group, i) in groups" :key="i">
          <hr v-if="i" class="my-1.5 border-border-default" />
          <button v-for="choice in group" :key="choice.value" type="button" data-tv-button :aria-pressed="choice.selected"
            class="flex h-12 shrink-0 items-center gap-3.5 rounded-[10px] px-4 text-left text-[19px] font-medium text-text-body"
            @click="emit('pick', choice.value)">
            <Check class="size-5 shrink-0" :class="!choice.selected && 'invisible'" :stroke-width="2" aria-hidden="true" />
            <span class="truncate">{{ choice.label }}</span>
          </button>
        </template>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

defineProps<{ title: string; groups: { value: string; label: string; selected: boolean }[][] }>();
const emit = defineEmits<{ pick: [value: string] }>();
const open = defineModel<boolean>('open', { required: true });

function startOnChoice(e: Event) {
  const chosen = (e.target as HTMLElement).querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!chosen) return;
  e.preventDefault();
  chosen.focus();
}
</script>
