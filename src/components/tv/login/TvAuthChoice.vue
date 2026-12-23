<template>
  <!-- Plex: whose profile, then which server. -->
  <div v-if="step.step === 'choose-profile'" class="flex h-dvh flex-col items-center justify-center gap-10 bg-background">
    <h1 class="text-[40px] font-bold text-text-heading">{{ t('tv.signIn.who') }}</h1>
    <div data-tv-row data-tv-start class="flex max-w-full items-start gap-9 overflow-x-auto scroll-px-16 px-16 py-3 scrollbar-hide">
      <TvAvatar v-for="profile in step.profiles" :key="profile.id" :name="profile.name" :image="profile.avatarUrl" :locked="profile.needsPin"
        :data-focus-key="`profile:${profile.id}`" @click="pickProfile(profile)" />
    </div>
    <p role="status" class="min-h-6 text-[17px]" :class="error ? 'text-error' : 'text-text-muted'">{{ status }}</p>
    <TvPinDialog v-model:open="isAskingPin" :name="pinFor?.name ?? ''" :check="checkPin" @step="emit('step', $event)" />
  </div>

  <TvLoginLayout v-else :title="t('login.chooseServer')">
    <div class="flex flex-col gap-2.5">
      <TvLine v-for="server in step.servers" :key="server.id" :icon="Server" :label="server.name" :hint="server.isOnline ? undefined : t('login.serverOffline')"
        :data-focus-key="`server:${server.id}`" @click="pickServer(server.id)" />
    </div>
    <p role="status" class="mt-4 min-h-6 text-[17px]" :class="error ? 'text-error' : 'text-text-muted'">{{ status }}</p>
  </TvLoginLayout>
</template>

<script setup lang="ts">
import { Server } from 'lucide-vue-next';
import { computed, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import TvAvatar from '@/components/tv/TvAvatar.vue';
import TvLine from '@/components/tv/TvLine.vue';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import type { AuthProfile, AuthStep } from '@/domain';
import { authMessage } from '@/utils/authMessage';

import TvLoginLayout from './TvLoginLayout.vue';
import TvPinDialog from './TvPinDialog.vue';

const props = defineProps<{ step: Exclude<AuthStep, { step: 'connected' }> }>();
const emit = defineEmits<{ step: [step: AuthStep] }>();
const { t } = useI18n();
useTvFocusRestore(ref(true));

const busy = ref(false);
const error = ref<string | null>(null);
const status = computed(() => (busy.value ? t('login.connecting') : error.value));
/** Still there while its dialog closes. */
const pinFor = ref<AuthProfile | null>(null);
const isAskingPin = ref(false);
let isOpen = true;
onBeforeUnmount(() => { isOpen = false; });

async function run(choose: () => Promise<AuthStep>) {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const next = await choose();
    if (isOpen) emit('step', next);
  } catch (e) {
    error.value = authMessage(t, e, { 'invalid-credentials': 'login.profileRefused' });
  } finally {
    busy.value = false;
  }
}

function chooseProfile(profile: AuthProfile, pin?: string): Promise<AuthStep> {
  if (props.step.step !== 'choose-profile') throw new Error('No profile to choose');
  return props.step.choose(profile.id, pin);
}
const checkPin = (pin: string) => chooseProfile(pinFor.value!, pin);

function pickProfile(profile: AuthProfile) {
  if (busy.value) return;
  if (!profile.needsPin) return run(() => chooseProfile(profile));
  error.value = null;
  pinFor.value = profile;
  isAskingPin.value = true;
}

function pickServer(id: string) {
  const { step } = props;
  if (step.step === 'choose-server') void run(() => step.choose(id));
}
</script>
