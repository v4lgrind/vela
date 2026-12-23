<template>
  <TvPassword v-if="step === 'password' && server" :key="path" v-bind="server" @step="enter" />
  <TvDeviceCode v-else-if="step === 'code' && server" :key="path" kind="jellyfin" v-bind="server" @step="enterFromCode" @password="go({ step: 'password' })" />
  <TvDeviceCode v-else-if="step === 'plex'" :key="path" kind="plex" :name="t('login.kind.plex')" @step="enterFromCode" />
  <TvAuthChoice v-else-if="step === 'choose' && choice" :key="path" :step="choice" @step="enter" />
  <TvServerAddress v-else-if="step === 'address'" v-model="typedAddress" @jellyfin="toCode" />
  <!-- The profiles are on their way. -->
  <TvLoginLayout v-else-if="query.switch === 'profile'" :title="t('tv.signIn.choosing')" />
  <TvAccounts v-else-if="step !== 'servers' && session.connections.length" :error="error" @add="go({ step: 'servers' })" @signed-in="goHome" @refused="signInAgain" />
  <TvServers v-else @jellyfin="toCode" @address="go({ step: 'address' })" @plex="go({ step: 'plex' })" />
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';

import TvAccounts from '@/components/tv/login/TvAccounts.vue';
import TvAuthChoice from '@/components/tv/login/TvAuthChoice.vue';
import TvDeviceCode from '@/components/tv/login/TvDeviceCode.vue';
import TvLoginLayout from '@/components/tv/login/TvLoginLayout.vue';
import TvPassword from '@/components/tv/login/TvPassword.vue';
import TvServerAddress from '@/components/tv/login/TvServerAddress.vue';
import TvServers from '@/components/tv/login/TvServers.vue';
import type { AuthStep, ServerConnection } from '@/domain';
import { useSessionStore } from '@/store/session-store';
import { authMessage } from '@/utils/authMessage';

/**
 * Sign-in with the remote. Each step is an entry of the history (`?step=`), so that Back returns to the previous one,
 * on the same element. `?switch=` tells who opened the page: `launch`, or Settings (`server`, `profile`).
 */
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const session = useSessionStore();

/** Not the route itself: it already is the next page's while this one goes away. */
const query = ref<LocationQuery>(route.query);
const path = ref(route.fullPath);
watch(() => route.fullPath, () => {
  if (route.name !== 'login') return;
  query.value = route.query;
  path.value = route.fullPath;
});

const step = computed(() => query.value.step);
const server = computed(() => {
  const { server: address, name } = query.value;
  return address ? { server: String(address), name: String(name ?? address) } : null;
});
/** Kept while the next steps are open. */
const typedAddress = ref('');
/** Plex choices waiting for an answer: too rich for the address, which only holds their rank. */
const choices = ref<Exclude<AuthStep, { step: 'connected' }>[]>([]);
const choice = computed(() => choices.value[Number(query.value.rank)]);
const error = ref<string | null>(null);

const goHome = () => router.replace({ name: 'libraries' });

function go(next: Record<string, string>, replace = false) {
  return router[replace ? 'replace' : 'push']({ name: 'login', query: { ...query.value, ...next } });
}
const toCode = ({ address, name }: { address: string; name: string }) => go({ step: 'code', server: address, name });

async function enter(next: AuthStep, replace = false) {
  const settled = await session.settle(next);
  if (settled.step === 'connected') return goHome();
  choices.value.push(settled);
  return go({ step: 'choose', rank: String(choices.value.length - 1) }, replace);
}
/** The code has been used: Back must not return to it. */
const enterFromCode = (next: AuthStep) => enter(next, true);

function signInAgain(account: ServerConnection) {
  return account.kind === 'plex' ? go({ step: 'plex' }) : toCode({ address: account.baseUrl, name: account.serverName });
}

async function switchProfile() {
  try {
    const next = await session.switchProfile();
    if (next) return await enter(next, true);
  } catch (e) {
    error.value = authMessage(t, e);
  }
  return router.replace({ name: 'login', query: { switch: 'server' } });
}
onMounted(() => { if (query.value.switch === 'profile' && !step.value) void switchProfile(); });
</script>
