<template>
  <div class="flex h-dvh flex-col items-center justify-center gap-10 bg-background">
    <h1 class="text-[40px] font-bold text-text-heading">{{ t('tv.signIn.who') }}</h1>
    <div data-tv-row data-tv-start class="flex max-w-full items-start gap-9 overflow-x-auto scroll-px-16 px-16 py-3 scrollbar-hide">
      <TvAvatar v-for="account in session.connections" :key="account.tokenKey" :name="account.user.name" :detail="account.serverName" :image="account.user.avatarUrl" :locked="account.user.needsPin"
        :data-tv-current="account.tokenKey === session.activeKey ? '' : undefined" :data-focus-key="`account:${account.tokenKey}`"
        @click="choose(account)" @tv-hold="ask(account)" />
      <TvAvatar :name="t('tv.signIn.add')" data-focus-key="add" @click="emit('add')"><Plus class="size-11" :stroke-width="1.8" aria-hidden="true" /></TvAvatar>
    </div>
    <p role="status" class="text-[17px]" :class="error && !busy ? 'text-error' : 'text-text-muted'">
      {{ busy ? t('login.connecting') : error ?? t('tv.signIn.holdToRemove') }}
    </p>
    <TvPinDialog v-model:open="isAskingPin" :name="pinFor?.user.name ?? ''" :check="(pin) => session.unlock(pinFor!, pin)"
      @step="emit('step', $event)" @expired="pinFor && emit('refused', pinFor)" />
    <TvChoices v-model:open="isAsking" :title="t('tv.signIn.remove', { name: held?.user.name, server: held?.serverName })" :groups="removeChoices" @pick="answer" />
  </div>
</template>

<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { computed, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import TvAvatar from '@/components/tv/TvAvatar.vue';
import TvChoices from '@/components/tv/TvChoices.vue';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import type { AuthStep, ServerConnection } from '@/domain';
import { useSessionStore } from '@/store/session-store';

import TvPinDialog from './TvPinDialog.vue';

defineProps<{ error?: string | null }>();
const emit = defineEmits<{ add: []; signedIn: []; /** A PIN was accepted. */ step: [step: AuthStep]; /** Its server does not accept it anymore. */ refused: [account: ServerConnection] }>();
const { t } = useI18n();
const session = useSessionStore();
useTvFocusRestore(ref(true));

const busy = ref(false);
let isOpen = true;
onBeforeUnmount(() => { isOpen = false; });
/** Protected Plex profile whose PIN is asked; still there while the dialog closes. */
const pinFor = ref<ServerConnection | null>(null);
const isAskingPin = ref(false);
/** Account whose removal is asked; still there while the question closes. */
const held = ref<ServerConnection | null>(null);
const isAsking = ref(false);
function ask(account: ServerConnection) {
  if (busy.value) return;
  held.value = account;
  isAsking.value = true;
}
const removeChoices = computed(() => [[
  { value: 'cancel', label: t('common.cancel'), selected: false },
  { value: 'remove', label: t('tv.signIn.confirmRemove'), selected: false },
]]);

async function choose(account: ServerConnection) {
  if (busy.value) return;
  busy.value = true;
  try {
    const needsPin = await session.needsPin(account);
    if (!isOpen) return;
    if (needsPin) {
      pinFor.value = account;
      isAskingPin.value = true;
      return;
    }
    // Asked before switching: Back, or a refusal, leaves the current account as it is.
    const refused = await session.isRefused(account.tokenKey);
    if (!isOpen) return;
    const switched = !refused && await session.switchTo(account.tokenKey, () => isOpen);
    if (!isOpen) return;
    if (switched) emit('signedIn');
    else emit('refused', account);
  } finally {
    busy.value = false;
  }
}

async function answer(choice: string) {
  isAsking.value = false;
  if (held.value && choice === 'remove') await session.forget(held.value.tokenKey);
}
</script>
