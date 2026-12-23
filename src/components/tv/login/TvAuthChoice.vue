<template>
  <!-- Plex: whose profile, then which server. -->
  <div v-if="step.step === 'choose-profile'" class="flex h-dvh flex-col items-center justify-center gap-10 bg-background">
    <h1 class="text-[40px] font-bold text-text-heading">{{ t('tv.signIn.who') }}</h1>
    <div data-tv-row data-tv-start class="flex max-w-full items-start gap-9 overflow-x-auto scroll-px-16 px-16 py-3 scrollbar-hide">
      <TvAvatar v-for="profile in step.profiles" :key="profile.id" :name="profile.name" :image="profile.avatarUrl" :locked="profile.needsPin"
        :data-focus-key="`profile:${profile.id}`" @click="pickProfile(profile)" />
    </div>
    <p role="status" class="min-h-6 text-[17px]" :class="error && !isAskingPin ? 'text-error' : 'text-text-muted'">{{ status }}</p>
    <Dialog v-model:open="isAskingPin">
      <DialogContent :aria-describedby="undefined" class="top-[30%] w-[420px] gap-4 rounded-2xl border-border-default bg-surface p-6 shadow-none sm:rounded-2xl [&>button]:hidden">
        <DialogTitle class="text-[22px] font-semibold text-text-heading">{{ t('login.pinFor', { name: pinFor?.name }) }}</DialogTitle>
        <TvField v-model="pin" name="pin" :aria-label="t('login.pinFor', { name: pinFor?.name })" type="password" inputmode="numeric" :maxlength="4" @done="submitPin" />
        <p role="status" class="min-h-6 text-[17px]" :class="error ? 'text-error' : 'text-text-muted'">{{ status }}</p>
      </DialogContent>
    </Dialog>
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
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import TvAvatar from '@/components/tv/TvAvatar.vue';
import TvField from '@/components/tv/TvField.vue';
import TvLine from '@/components/tv/TvLine.vue';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import type { AuthProfile, AuthStep } from '@/domain';
import { authMessage } from '@/utils/authMessage';

import TvLoginLayout from './TvLoginLayout.vue';

const props = defineProps<{ step: Exclude<AuthStep, { step: 'connected' }> }>();
const emit = defineEmits<{ step: [step: AuthStep] }>();
const { t } = useI18n();
useTvFocusRestore(ref(true));

const busy = ref(false);
const error = ref<string | null>(null);
/** Still there while its dialog closes. */
const pinFor = ref<AuthProfile | null>(null);
const isAskingPin = ref(false);
const pin = ref('');
const status = computed(() => (busy.value ? t('login.connecting') : error.value));
/** Changes when the page or the PIN is left: an answer that comes after that is ignored. */
let attempt = 0;
function abandon() {
  attempt += 1;
  busy.value = false;
}
onBeforeUnmount(abandon);
watch(isAskingPin, (asking) => { if (!asking) abandon(); });

async function run(choose: () => Promise<AuthStep>) {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  const current = attempt;
  try {
    const next = await choose();
    if (current === attempt) emit('step', next);
  } catch (e) {
    if (current !== attempt) return;
    error.value = authMessage(t, e, { 'invalid-credentials': isAskingPin.value ? 'login.wrongPin' : 'login.profileRefused' });
    pin.value = '';
  } finally {
    if (current === attempt) busy.value = false;
  }
}

function chooseProfile(profile: AuthProfile, code?: string) {
  const { step } = props;
  if (step.step === 'choose-profile') void run(() => step.choose(profile.id, code));
}

function pickProfile(profile: AuthProfile) {
  if (busy.value) return;
  if (!profile.needsPin) return chooseProfile(profile);
  pin.value = '';
  error.value = null;
  pinFor.value = profile;
  isAskingPin.value = true;
}

function submitPin() {
  if (isAskingPin.value && pinFor.value && pin.value.length === 4) chooseProfile(pinFor.value, pin.value);
}
// No key to press after the last digit.
watch(pin, submitPin);

function pickServer(id: string) {
  const { step } = props;
  if (step.step === 'choose-server') void run(() => step.choose(id));
}
</script>
