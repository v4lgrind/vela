<template>
  <!-- Desktop: full-width player bar under the sidebar and the page. -->
  <footer
    class="fixed inset-x-0 bottom-0 z-50 grid items-center gap-6 border-t border-border-default bg-surface pb-[var(--sab,env(safe-area-inset-bottom,0px))] pl-3 pr-5
           grid-cols-[minmax(0,1fr)_minmax(0,min(720px,40vw))_minmax(0,1fr)]"
    :style="{ height: `calc(${PLAYER_BAR}px + var(--sab, env(safe-area-inset-bottom, 0px)))` }">
    <!-- Now playing -->
    <div class="flex min-w-0 items-center gap-3.5">
      <button :aria-label="t('audio.openPlayer')" :title="t('audio.openPlayer')"
        class="group relative size-16 shrink-0 overflow-hidden rounded-lg bg-surface-raised" @click="audioStore.isExpanded = true">
        <img v-if="coverUrl && !coverFailed" :src="coverUrl" alt="" class="size-full object-cover" @error="coverFailed = true" />
        <span class="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
          <Maximize2 class="size-5" />
        </span>
      </button>
      <div class="min-w-0">
        <div class="truncate text-[15px] font-semibold text-text-heading">{{ track?.name }}</div>
        <div class="-my-3.5 truncate py-3.5 text-caption text-text-muted">
          <RouterLink v-if="artist" :to="{ name: 'ItemDetails', params: { id: artist.id } }" class="relative hover:text-text-heading hover:underline after:absolute after:inset-x-0 after:-inset-y-3.5 after:content-['']">{{ artist.name }}</RouterLink>
          <span v-else>{{ track?.artist }}</span>
          <template v-if="track?.albumName">
            ·
            <RouterLink v-if="track.albumId" :to="{ name: 'ItemDetails', params: { id: track.albumId } }" class="relative hover:text-text-heading hover:underline after:absolute after:inset-x-0 after:-inset-y-3.5 after:content-['']">{{ track.albumName }}</RouterLink>
            <span v-else>{{ track.albumName }}</span>
          </template>
        </div>
      </div>
      <button v-if="favorite !== null" :aria-label="favorite ? t('audio.favoriteRemove') : t('audio.favoriteAdd')" :aria-pressed="favorite"
        :class="iconButton(favorite)" @click="toggleFavorite">
        <Heart class="size-5" :class="favorite && 'fill-current'" :stroke-width="1.8" />
      </button>
    </div>

    <!-- Transport + progress -->
    <div class="flex flex-col items-center gap-1.5">
      <div class="flex items-center gap-3">
        <button :aria-label="t('detail.shuffle')" :aria-pressed="audioStore.shuffle" :class="iconButton(audioStore.shuffle)" @click="audioStore.toggleShuffle()">
          <Shuffle class="size-5" :stroke-width="1.8" />
        </button>
        <button :aria-label="t('audio.previous')" :class="iconButton(false)" @click="audioStore.previous()">
          <SkipBack class="size-5 fill-current" />
        </button>
        <button :aria-label="t('player.playPause')"
          class="flex size-11 items-center justify-center rounded-full bg-text-heading text-background transition-transform hover:scale-105 active:scale-95"
          @click="audioStore.togglePlayPause()">
          <Pause v-if="audioStore.isPlaying" class="size-5 fill-current stroke-none" />
          <Play v-else class="size-5 fill-current stroke-none" />
        </button>
        <button :aria-label="t('audio.next')" :class="iconButton(false)" @click="audioStore.next()">
          <SkipForward class="size-5 fill-current" />
        </button>
        <button :aria-label="t('audio.repeat')" :aria-pressed="audioStore.repeatMode !== 'off'"
          :class="iconButton(audioStore.repeatMode !== 'off')" @click="audioStore.cycleRepeat()">
          <Repeat1 v-if="audioStore.repeatMode === 'one'" class="size-5" :stroke-width="1.8" />
          <Repeat v-else class="size-5" :stroke-width="1.8" />
        </button>
      </div>
      <div class="flex w-full items-center gap-2.5 text-xs tabular-nums text-text-muted">
        <span>{{ formatTime(seekPreview ?? audioStore.currentTime) }}</span>
        <Slider class="flex-1" :aria-label="t('audio.position')" :model-value="[seekPreview ?? audioStore.currentTime]"
          :max="audioStore.duration || 1" :step="1"
          @update:model-value="(v?: number[]) => v && (seekPreview = v[0])"
          @value-commit="(v: number[]) => commitSeek(v[0])" />
        <span>{{ formatTime(audioStore.duration) }}</span>
      </div>
    </div>

    <!-- Panels, output, timer, volume -->
    <div class="flex items-center justify-end gap-1">
      <button :aria-label="t('audio.lyrics')" :title="t('audio.lyrics')" :aria-pressed="panel === 'lyrics'"
        :class="iconButton(panel === 'lyrics')" @click="toggle('lyrics')">
        <MicVocal class="size-5" :stroke-width="1.8" />
      </button>
      <button :aria-label="t('audio.queue')" :title="t('audio.queue')" :aria-pressed="panel === 'queue'"
        :class="iconButton(panel === 'queue')" @click="toggle('queue')">
        <ListMusic class="size-5" :stroke-width="1.8" />
      </button>
      <button v-if="audioStore.airplaySupported && !audioStore.castDevice" aria-label="AirPlay" title="AirPlay"
        :class="iconButton(!!audioStore.airplayDevice)" @click="showAirPlay = true">
        <Airplay class="size-5" :stroke-width="1.8" />
      </button>
      <button v-if="(audioStore.castAvailable || audioStore.castDevice) && !audioStore.airplayDevice" aria-label="Cast" title="Cast"
        :class="iconButton(!!audioStore.castDevice)" @click="audioPlayerService.openCastDialog()">
        <Cast class="size-5" :stroke-width="1.8" />
      </button>
      <button :aria-label="t('audio.sleepTimer')" :title="t('audio.sleepTimer')" :class="iconButton(!!audioStore.sleepTimer)"
        @click="showSleepTimer = true">
        <Moon class="size-5" :stroke-width="1.8" />
      </button>
      <button :aria-label="audioStore.volume > 0 ? t('audio.mute') : t('audio.unmute')" :class="['ml-2', iconButton(false)]" @click="toggleMute">
        <VolumeX v-if="audioStore.volume === 0" class="size-5" :stroke-width="1.8" />
        <Volume1 v-else-if="audioStore.volume <= 50" class="size-5" :stroke-width="1.8" />
        <Volume2 v-else class="size-5" :stroke-width="1.8" />
      </button>
      <Slider class="w-[clamp(80px,5vw,128px)] shrink-0" :aria-label="t('audio.volume')" :model-value="[audioStore.volume]"
        :max="100" :step="1" @update:model-value="(v?: number[]) => v && audioStore.setVolume(v[0])" />
    </div>

    <AirPlayDialog v-model:open="showAirPlay" />
    <SleepTimerSheet v-model:open="showSleepTimer" />
  </footer>
</template>

<script setup lang="ts">
import { Airplay, Cast, Heart, ListMusic, Maximize2, MicVocal, Moon, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import AirPlayDialog from '@/components/AirPlayDialog.vue';
import SleepTimerSheet from '@/components/music/SleepTimerSheet.vue';
import { Slider } from '@/components/ui/slider';
import { useImageUrl } from '@/composables/useBackend';
import { usePlayerPanel } from '@/composables/usePlayerPanel';
import { useTrackFavorite } from '@/composables/useTrackFavorite';
import { audioPlayerService } from '@/services/audioPlayerService';
import { useAudioPlayerStore } from '@/store/audio-player-store';
import { formatTime } from '@/utils/helpers';
import { PLAYER_BAR } from '@/utils/shellLayout';

const { t } = useI18n();
const audioStore = useAudioPlayerStore();
const imageUrl = useImageUrl();
const { panel, toggle } = usePlayerPanel();

const track = computed(() => audioStore.currentTrack);
const artist = computed(() => track.value?.artists?.[0]);
const { favorite, toggle: toggleFavorite } = useTrackFavorite(computed(() => track.value?.id));

const coverUrl = computed(() => (track.value ? imageUrl(track.value.artwork, { width: 128, height: 128 }) : ''));
const coverFailed = ref(false);
watch(coverUrl, () => { coverFailed.value = false; });

const showAirPlay = ref(false);
const showSleepTimer = ref(false);

function iconButton(active: boolean): string {
  return `relative flex size-10 after:absolute after:-inset-0.5 after:content-[''] shrink-0 items-center justify-center rounded-full transition-colors hover:bg-surface-hover ${
    active ? 'text-accent-purple' : 'text-text-muted hover:text-text-heading'}`;
}

// While the thumb is dragged, show its position; seek once on release.
const seekPreview = ref<number | null>(null);
function commitSeek(seconds: number) {
  audioStore.seek(seconds);
  seekPreview.value = null;
}

// Mute keeps the level to come back to.
const volumeBeforeMute = ref(50);
function toggleMute() {
  if (audioStore.volume > 0) {
    volumeBeforeMute.value = audioStore.volume;
    audioStore.setVolume(0);
  } else {
    audioStore.setVolume(volumeBeforeMute.value);
  }
}
</script>
