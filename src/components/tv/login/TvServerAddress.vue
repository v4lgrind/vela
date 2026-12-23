<template>
  <TvLoginLayout :title="t('tv.signIn.address')" :text="t('tv.signIn.addressIntro')">
    <TvField v-model="typed" name="serverUrl" inputmode="url" :aria-label="t('tv.signIn.address')" placeholder="192.168.1.10" @done="submit" />
    <p role="status" class="mb-4 mt-3 text-[17px]" :class="error ? 'text-error' : 'text-text-muted'">
      {{ searching ? t('login.connecting') : error ?? t('tv.signIn.addressHint') }}
    </p>
    <div data-tv-row class="flex gap-3">
      <TvButton @click="submit">{{ t('tv.signIn.continue') }}</TvButton>
      <TvButton @click="router.back()">{{ t('common.back') }}</TvButton>
    </div>
  </TvLoginLayout>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import TvButton from '@/components/tv/TvButton.vue';
import TvField from '@/components/tv/TvField.vue';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import { useSessionStore } from '@/store/session-store';
import { serverCandidates } from '@/utils/findServer';

import TvLoginLayout from './TvLoginLayout.vue';

const typed = defineModel<string>({ required: true });
const emit = defineEmits<{ jellyfin: [server: { address: string; name: string }] }>();
const { t } = useI18n();
const router = useRouter();
const session = useSessionStore();
useTvFocusRestore(ref(true));

const searching = ref(false);
const error = ref<string | null>(null);
let isOpen = true;
onBeforeUnmount(() => { isOpen = false; });

async function submit() {
  if (searching.value) return;
  error.value = null;
  if (!serverCandidates(typed.value).length) {
    error.value = t('login.urlInvalid');
    return;
  }
  searching.value = true;
  const server = await session.findJellyfin(typed.value);
  searching.value = false;
  // Back was pressed meanwhile.
  if (!isOpen) return;
  if (server) emit('jellyfin', server);
  else error.value = t('tv.signIn.notFound');
}
</script>
