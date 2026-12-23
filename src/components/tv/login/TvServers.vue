<template>
  <TvLoginLayout :title="t('tv.signIn.title')" :text="t('tv.signIn.intro')">
    <p role="status" class="mb-3 flex min-h-6 items-center gap-2.5 text-[17px] text-text-muted">
      <Loader2 v-if="!servers.length && !searched" class="size-5 animate-spin" aria-hidden="true" />
      {{ t(servers.length ? 'tv.signIn.found' : searched ? 'tv.signIn.noneFound' : 'tv.signIn.searching') }}
    </p>
    <div class="flex flex-col gap-2.5">
      <TvLine v-for="server in servers" :key="server.id" :icon="Server" :label="server.name" :hint="server.address"
        :data-focus-key="`server:${server.id}`" @click="emit('jellyfin', server)" />
    </div>
    <p class="mb-3 mt-6 text-[17px] text-text-muted">{{ t('tv.signIn.other') }}</p>
    <div class="flex flex-col gap-2.5">
      <TvLine :icon="PencilLine" :label="t('tv.signIn.typeAddress')" data-focus-key="address" @click="emit('address')" />
      <TvLine :icon="Smartphone" :label="t('login.kind.plex')" :hint="t('tv.signIn.plexHint')" data-focus-key="plex" @click="emit('plex')" />
    </div>
  </TvLoginLayout>
</template>

<script setup lang="ts">
import { Loader2, PencilLine, Server, Smartphone } from 'lucide-vue-next';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import TvLine from '@/components/tv/TvLine.vue';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import type { FoundServer } from '@/plugins/ServerDiscoveryPlugin';

import TvLoginLayout from './TvLoginLayout.vue';

const props = defineProps<{ servers: FoundServer[]; /** They have had the time to answer. */ searched: boolean }>();
const emit = defineEmits<{ jellyfin: [server: { address: string; name: string }]; address: []; plex: [] }>();
const { t } = useI18n();
// The first server found is the one to start on: wait for it.
useTvFocusRestore(computed(() => props.servers.length > 0 || props.searched));
</script>
