<template>
  <div v-if="!offlineStore.isFullyOnline" role="status"
    class="flex items-center gap-3 rounded-2xl border border-border-default bg-surface-raised px-4 py-3">
    <WifiOff class="size-5 shrink-0 text-accent-purple-light" />
    <p class="min-w-0 text-sm font-medium text-text-heading">{{ t(!hasDownloads ? 'login.unreachable' : serverDown ? 'offline.serverUnreachable' : 'offline.banner') }}</p>
  </div>
</template>

<script setup lang="ts">
import { WifiOff } from 'lucide-vue-next';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { usePlatform } from '@/composables/usePlatform';
import { offlineDetection } from '@/services/offlineDetection';
import { useOfflineStore } from '@/store/offline-store';

const { t } = useI18n();
const offlineStore = useOfflineStore();
const { hasDownloads } = usePlatform();
/** The device has a network but the server does not answer. */
const serverDown = computed(() => offlineDetection.isOnline.value && !offlineDetection.isServerReachable.value);
</script>
