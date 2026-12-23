<template>
  <TvPassword v-if="step === 'password' && server" :key="path" v-bind="server" @step="enter" />
  <TvDeviceCode v-else-if="step === 'code' && server" :key="path" kind="jellyfin" v-bind="server" @step="enterFromCode" @password="go({ step: 'password' })" />
  <TvDeviceCode v-else-if="step === 'plex'" :key="path" kind="plex" :name="t('login.kind.plex')" @step="enterFromCode" />
  <TvAuthChoice v-else-if="step === 'choose' && choice" :key="path" :step="choice" @step="enter" />
  <TvServerAddress v-else-if="step === 'address'" v-model="typedAddress" @jellyfin="toCode" />
  <!-- The profiles are on their way. -->
  <TvLoginLayout v-else-if="query.switch === 'profile'" :title="t('tv.signIn.choosing')" />
  <TvAccounts v-else-if="step !== 'servers' && session.connections.length" :error="error" @add="go({ step: 'servers' })" @signed-in="goHome" @step="enter" @refused="signInAgain" />
  <TvServers v-else v-bind="discovery.found" @vue:mounted="discovery.start" @vue:before-unmount="discovery.stop" @jellyfin="toCode" @address="go({ step: 'address' })" @plex="go({ step: 'plex' })" />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';

import TvAccounts from '@/components/tv/login/TvAccounts.vue';
import TvAuthChoice from '@/components/tv/login/TvAuthChoice.vue';
import TvDeviceCode from '@/components/tv/login/TvDeviceCode.vue';
import TvLoginLayout from '@/components/tv/login/TvLoginLayout.vue';
import TvPassword from '@/components/tv/login/TvPassword.vue';
import TvServerAddress from '@/components/tv/login/TvServerAddress.vue';
import TvServers from '@/components/tv/login/TvServers.vue';
import { useServerDiscovery } from '@/composables/useServerDiscovery';
import type { AuthStep, ServerConnection } from '@/domain';
import { useSessionStore } from '@/store/session-store';
import { authMessage } from '@/utils/authMessage';
import { signInAgainQuery } from '@/utils/tvSignIn';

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
/** Both kept while the next steps are open: Back finds them as they were. */
const typedAddress = ref('');
const discovery = useServerDiscovery();
/** Plex choices waiting for an answer: too rich for the address, which only holds their rank. */
const choices = ref<Exclude<AuthStep, { step: 'connected' }>[]>([]);
const choice = computed(() => choices.value[Number(query.value.rank)]);
const error = ref<string | null>(null);

const goHome = () => router.replace({ name: 'libraries' });

function go(next: Record<string, string>, replace = false) {
  return router[replace ? 'replace' : 'push']({ name: 'login', query: { ...query.value, ...next } });
}
const toCode = ({ address, name }: { address: string; name: string }) => go({ step: 'code', server: address, name });

let isOpen = true;
onBeforeUnmount(() => { isOpen = false; });

async function enter(next: AuthStep, replace = false) {
  // Plex can answer once the user has given up and gone back.
  if (!isOpen) return;
  const settled = await session.settle(next);
  if (settled.step === 'connected') return goHome();
  choices.value.push(settled);
  return go({ step: 'choose', rank: String(choices.value.length - 1) }, replace);
}
/** The code has been used: Back must not return to it. */
const enterFromCode = (next: AuthStep) => enter(next, true);

const signInAgain = (account: ServerConnection) => go(signInAgainQuery(account));

async function switchProfile() {
  try {
    const next = await session.switchProfile();
    if (next) return await enter(next, true);
  } catch (e) {
    error.value = authMessage(t, e);
  }
  if (isOpen) await router.replace({ name: 'login', query: { switch: 'server' } });
}
// Also when the page is opened again on a choice it no longer has.
onMounted(() => { if (query.value.switch === 'profile' && !choice.value) void switchProfile(); });
</script>
