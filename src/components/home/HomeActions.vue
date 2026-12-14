<template>
  <!-- Home page actions: music output (AirPlay / Cast) and refresh. -->
  <Button
    v-if="audioStore.airplaySupported && !audioStore.castDevice"
    variant="ghost" size="icon" :class="cn('rounded-full', audioStore.airplayDevice ? 'text-accent-purple' : 'text-text-muted')"
    :title="audioStore.airplayDevice ?? 'AirPlay'"
    aria-label="AirPlay"
    @click="showAirPlay = true">
    <Airplay class="size-5" />
  </Button>
  <Button
    v-if="(audioStore.castAvailable || audioStore.castDevice) && !audioStore.airplayDevice"
    variant="ghost" size="icon" :class="cn('rounded-full', audioStore.castDevice ? 'text-accent-purple' : 'text-text-muted')"
    :title="audioStore.castDevice ?? 'Cast'"
    aria-label="Cast"
    @click="audioPlayerService.openCastDialog()">
    <Cast class="size-5" />
  </Button>
  <Button
    variant="ghost" size="icon" class="rounded-full text-text-muted"
    :title="t('home.refresh')"
    :aria-label="t('home.refresh')"
    :disabled="refreshing"
    @click="emit('refresh')">
    <RefreshCw class="size-5" :class="{ 'animate-spin': refreshing }" />
  </Button>
  <AirPlayDialog v-model:open="showAirPlay" />
</template>

<script setup lang="ts">
import { Airplay, Cast, RefreshCw } from 'lucide-vue-next';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

import AirPlayDialog from '@/components/AirPlayDialog.vue';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { audioPlayerService } from '@/services/audioPlayerService';
import { useAudioPlayerStore } from '@/store/audio-player-store';

defineProps<{ refreshing: boolean }>();
const emit = defineEmits<{ refresh: [] }>();

const { t } = useI18n();
const audioStore = useAudioPlayerStore();
const showAirPlay = ref(false);
</script>
