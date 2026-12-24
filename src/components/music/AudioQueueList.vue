<template>
  <div data-queue-scroll class="flex-1 overflow-y-auto flex flex-col gap-0.5 scrollbar-hide">
    <template v-for="(entry, n) in rows" :key="`${entry.track.id}-${entry.index}`">
      <h4 v-if="panel && n === 0" class="px-2 pt-4 pb-2 text-label font-semibold uppercase tracking-wide text-text-muted">
        {{ t('audio.nowPlaying') }}
      </h4>
      <h4 v-if="panel && n === 1" class="px-2 pt-4 pb-2 text-label font-semibold uppercase tracking-wide text-text-muted">
        {{ t('audio.upNext') }}
      </h4>
      <div
        data-queue-row
        class="flex items-center gap-2 pl-1 pr-1 py-1.5 rounded-lg cursor-pointer hover:bg-white/5"
        :class="[
          entry.index === audioStore.currentIndex && !panel && 'bg-accent-purple/15',
          dragFrom === entry.index ? 'relative z-10 bg-surface-raised shadow-lg' : 'transition-transform duration-150',
        ]"
        :style="{ transform: `translateY(${rowShift(entry.index)}px)` }"
        @click="audioStore.jumpTo(entry.index)"
      >
        <button v-if="!panel || entry.index !== audioStore.currentIndex" data-no-swipe :aria-label="t('audio.dragToReorder')"
          class="relative size-10 after:absolute after:-inset-0.5 after:content-[''] flex items-center justify-center text-text-subtle touch-none cursor-grab shrink-0"
          @click.stop @pointerdown="onDragStart($event, entry.index)" @pointermove="onDragMove" @pointerup="onDragEnd" @pointercancel="onDragEnd">
          <GripVertical class="size-5" />
        </button>
        <div v-else class="size-10 shrink-0" />
        <img v-if="panel" :src="coverUrl(entry.track)" alt="" class="size-11 shrink-0 rounded-md bg-surface-raised object-cover" />
        <div class="flex-1 min-w-0">
          <div class="font-semibold text-text-heading truncate" :class="entry.index === audioStore.currentIndex && 'text-accent-purple-light'">{{ entry.track.name }}</div>
          <div class="text-xs text-text-muted truncate">{{ entry.track.artist }}</div>
        </div>
        <span v-if="panel" class="shrink-0 text-caption tabular-nums text-text-muted">{{ formatTime(entry.track.duration) }}</span>
        <Button v-if="entry.index !== audioStore.currentIndex" variant="ghost" size="icon" :aria-label="t('audio.removeFromQueue')"
          class="relative size-10 rounded-full after:absolute after:-inset-[3px] after:content-[''] text-text-subtle hover:bg-white/10 shrink-0"
          @click.stop="audioStore.removeFromQueue(entry.index)">
          <X class="size-5" />
        </Button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { GripVertical, X } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { Button } from '@/components/ui/button';
import { useImageUrl } from '@/composables/useBackend';
import { useAudioPlayerStore, type AudioTrack } from '@/store/audio-player-store';
import { formatTime } from '@/utils/helpers';

const props = withDefaults(defineProps<{ variant?: 'sheet' | 'panel' }>(), { variant: 'sheet' });

const { t } = useI18n();
const audioStore = useAudioPlayerStore();
const imageUrl = useImageUrl();
const panel = computed(() => props.variant === 'panel');

/** Sheet: the whole queue. Panel: the current track, then what plays next. */
const firstShown = computed(() => (panel.value ? Math.max(0, audioStore.currentIndex) : 0));
const rows = computed(() =>
  audioStore.queue.slice(firstShown.value).map((track, i) => ({ track, index: firstShown.value + i })));

function coverUrl(track: AudioTrack): string {
  return imageUrl(track.artwork, { width: 88, height: 88 });
}

// --- Drag to reorder: the dragged row follows the pointer, rows it passes
// slide out of the way, and the move is committed on release.
const dragFrom = ref<number | null>(null);
const dragTo = ref<number | null>(null);
const dragOffset = ref(0);
let dragStartY = 0;
let rowHeight = 0;

function onDragStart(e: PointerEvent, index: number) {
  const handle = e.currentTarget as HTMLElement;
  rowHeight = (handle.closest('[data-queue-row]') as HTMLElement).offsetHeight + 2;
  handle.setPointerCapture(e.pointerId);
  dragStartY = e.clientY;
  dragOffset.value = 0;
  dragFrom.value = index;
  dragTo.value = index;
}

function onDragMove(e: PointerEvent) {
  if (dragFrom.value === null) return;
  dragOffset.value = e.clientY - dragStartY;
  const target = dragFrom.value + Math.round(dragOffset.value / rowHeight);
  // The panel never moves a track above the one playing.
  const min = panel.value ? firstShown.value + 1 : 0;
  dragTo.value = Math.max(min, Math.min(audioStore.queue.length - 1, target));
}

function onDragEnd() {
  if (dragFrom.value !== null && dragTo.value !== null) {
    audioStore.moveInQueue(dragFrom.value, dragTo.value);
  }
  dragFrom.value = null;
  dragTo.value = null;
  dragOffset.value = 0;
}

function rowShift(index: number): number {
  const from = dragFrom.value;
  const to = dragTo.value;
  if (from === null || to === null) return 0;
  if (index === from) return dragOffset.value;
  if (from < to && index > from && index <= to) return -rowHeight;
  if (from > to && index >= to && index < from) return rowHeight;
  return 0;
}
</script>
