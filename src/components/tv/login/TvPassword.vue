<template>
  <TvLoginLayout :title="t('tv.signIn.signInTo', { server: name })" :text="t('tv.signIn.passwordIntro')">
    <div class="flex flex-col gap-2.5">
      <TvField v-model="username" name="username" :label="t('login.username')" next @done="toPassword" />
      <TvField v-model="password" name="password" :label="t('login.password')" type="password" @done="submit" />
    </div>
    <p role="status" class="mb-4 mt-3 min-h-6 text-[17px]" :class="error ? 'text-error' : 'text-text-muted'">{{ busy ? t('login.connecting') : error }}</p>
    <div data-tv-row class="flex gap-3">
      <TvButton @click="submit">{{ t('login.signIn') }}</TvButton>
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
import type { AuthStep } from '@/domain';
import { useSessionStore } from '@/store/session-store';
import { authMessage } from '@/utils/authMessage';

import TvLoginLayout from './TvLoginLayout.vue';

const props = defineProps<{ name: string; server: string }>();
const emit = defineEmits<{ step: [step: AuthStep] }>();
const { t } = useI18n();
const router = useRouter();
const session = useSessionStore();
useTvFocusRestore(ref(true));

const username = ref('');
const password = ref('');
const busy = ref(false);
const error = ref<string | null>(null);
let isOpen = true;
onBeforeUnmount(() => { isOpen = false; });

const toPassword = () => document.getElementById('password')?.focus();

async function submit() {
  if (busy.value || !username.value.trim()) return;
  busy.value = true;
  error.value = null;
  try {
    const step = await session.signInWithPassword('jellyfin', props.server, username.value.trim(), password.value);
    if (isOpen) emit('step', step);
  } catch (e) {
    error.value = authMessage(t, e);
  } finally {
    busy.value = false;
  }
}
</script>
