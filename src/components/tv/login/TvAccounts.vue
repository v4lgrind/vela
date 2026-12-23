<template>
  <div class="flex h-dvh flex-col items-center justify-center gap-10 bg-background">
    <h1 class="text-[40px] font-bold text-text-heading">{{ t('tv.signIn.who') }}</h1>
    <div data-tv-row data-tv-start class="flex max-w-full items-start gap-9 overflow-x-auto scroll-px-16 px-16 py-3 scrollbar-hide">
      <TvAvatar v-for="account in session.connections" :key="account.tokenKey" :name="account.user.name" :detail="account.serverName" :image="account.user.avatarUrl"
        :data-tv-current="account.tokenKey === session.activeKey ? '' : undefined" :data-focus-key="`account:${account.tokenKey}`"
        @click="choose(account)" @tv-hold="held = account" />
      <TvAvatar :name="t('tv.signIn.add')" data-focus-key="add" @click="emit('add')"><Plus class="size-11" :stroke-width="1.8" aria-hidden="true" /></TvAvatar>
    </div>
    <p role="status" class="text-[17px]" :class="error && !busy ? 'text-error' : 'text-text-muted'">
      {{ busy ? t('login.connecting') : error ?? t('tv.signIn.holdToRemove') }}
    </p>
    <TvChoices :open="held !== null" :title="t('tv.signIn.remove', { name: held?.user.name, server: held?.serverName })" :groups="removeChoices"
      @update:open="(open) => { if (!open) held = null; }" @pick="answer" />
  </div>
</template>

<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import TvAvatar from '@/components/tv/TvAvatar.vue';
import TvChoices from '@/components/tv/TvChoices.vue';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import type { ServerConnection } from '@/domain';
import { useSessionStore } from '@/store/session-store';

defineProps<{ error?: string | null }>();
const emit = defineEmits<{ add: []; signedIn: []; /** Its server does not accept it anymore. */ refused: [account: ServerConnection] }>();
const { t } = useI18n();
const session = useSessionStore();
useTvFocusRestore(ref(true));

const busy = ref(false);
/** Account whose removal is being asked. */
const held = ref<ServerConnection | null>(null);
const removeChoices = computed(() => [[
  { value: 'cancel', label: t('common.cancel'), selected: false },
  { value: 'remove', label: t('tv.signIn.confirmRemove'), selected: false },
]]);

async function choose(account: ServerConnection) {
  if (busy.value) return;
  busy.value = true;
  try {
    if (await session.switchTo(account.tokenKey) && !await session.isRefused()) return emit('signedIn');
    session.signOut();
    emit('refused', account);
  } finally {
    busy.value = false;
  }
}

async function answer(choice: string) {
  const account = held.value;
  held.value = null;
  if (account && choice === 'remove') await session.forget(account.tokenKey);
}
</script>
