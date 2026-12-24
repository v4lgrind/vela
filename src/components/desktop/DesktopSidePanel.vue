<template>
  <!-- Desktop: queue or lyrics beside the page (pushes it, see desktopContentStyle). -->
  <aside :aria-label="t(panel === 'lyrics' ? 'audio.lyrics' : 'audio.queue')"
    class="fixed right-0 top-[var(--sat,env(safe-area-inset-top,0px))] bottom-[var(--player-bar,0px)] z-40 flex flex-col
           border-l border-border-default bg-background"
    :style="{ width: `${SIDE_PANEL}px` }">
    <div class="flex shrink-0 items-center gap-1 pb-2 pl-4 pr-3 pt-4">
      <div class="flex flex-1 gap-1 rounded-full bg-surface-hover p-1" role="group">
        <button v-for="tab in TABS" :key="tab.value" :aria-pressed="panel === tab.value"
          class="relative h-9 after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] flex-1 rounded-full text-caption font-medium transition-colors"
          :class="panel === tab.value ? 'bg-accent-purple text-accent-ink' : 'text-text-muted hover:text-text-heading'"
          @click="panel = tab.value">
          {{ t(tab.label) }}
        </button>
      </div>
      <button :aria-label="t('common.close')" :title="t('common.close')"
        class="relative flex size-10 after:absolute after:-inset-0.5 after:content-[''] items-center justify-center rounded-full text-text-muted hover:bg-surface-hover hover:text-text-heading"
        @click="close">
        <X class="size-5" :stroke-width="1.8" />
      </button>
    </div>
    <div class="flex min-h-0 flex-1 flex-col px-2 pb-4">
      <AudioQueueList v-if="panel === 'queue'" variant="panel" />
      <template v-else>
        <AudioLyrics v-if="lyrics" :key="audioStore.currentTrack?.id" :lyrics="lyrics" class="min-h-0 flex-1" />
        <EmptyState v-else :icon="MicVocal" :title="t('audio.noLyrics')" />
      </template>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { MicVocal, X } from 'lucide-vue-next';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import AudioLyrics from '@/components/AudioLyrics.vue';
import EmptyState from '@/components/layout/EmptyState.vue';
import AudioQueueList from '@/components/music/AudioQueueList.vue';
import { usePlayerPanel } from '@/composables/usePlayerPanel';
import { useTrackLyrics } from '@/composables/useTrackLyrics';
import { useAudioPlayerStore } from '@/store/audio-player-store';
import { SIDE_PANEL } from '@/utils/shellLayout';

const TABS = [
  { value: 'queue', label: 'audio.queue' },
  { value: 'lyrics', label: 'audio.lyrics' },
] as const;

const { t } = useI18n();
const audioStore = useAudioPlayerStore();
const { panel, close } = usePlayerPanel();
const lyrics = useTrackLyrics(computed(() => audioStore.currentTrack?.id));

// Stopping the music (✕, account switch) takes the panel away with the player bar.
</script>
