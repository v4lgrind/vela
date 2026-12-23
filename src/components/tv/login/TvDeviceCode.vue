<template>
  <TvLoginLayout :title="t('tv.signIn.signInTo', { server: name })" :text="t('tv.signIn.codeIntro')">
    <template v-if="active">
      <div class="mb-6 flex gap-2.5" role="img" :aria-label="code">
        <span v-for="(character, i) in code" :key="i" class="grid h-20 w-[60px] place-items-center rounded-xl bg-surface text-5xl font-bold tabular-nums text-text-heading">{{ character }}</span>
      </div>
      <ol class="mb-6 flex flex-col gap-2.5 text-xl">
        <li v-for="(step, i) in ['open', 'menu', 'code']" :key="step" class="flex gap-3.5">
          <span class="font-bold text-accent-purple">{{ i + 1 }}</span>
          <i18n-t :keypath="`tv.signIn.${kind}Steps.${step}`" tag="span">
            <template #app><b class="text-text-heading">{{ app }}</b></template>
            <template #menu><b class="text-text-heading">{{ t('tv.signIn.quickConnect') }}</b></template>
          </i18n-t>
        </li>
      </ol>
    </template>
    <p role="status" class="mb-4 text-[17px]" :class="error ? 'text-error' : 'text-text-muted'">
      {{ error ?? t(active ? 'login.waitingApproval' : 'tv.signIn.gettingCode') }}
    </p>
    <div data-tv-row class="flex gap-3">
      <TvButton v-if="error || kind === 'plex'" @click="request">{{ t('tv.signIn.newCode') }}</TvButton>
      <TvButton v-if="kind === 'jellyfin'" @click="emit('password')">{{ t('tv.signIn.usePassword') }}</TvButton>
      <TvButton @click="router.back()">{{ t('common.back') }}</TvButton>
    </div>
  </TvLoginLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import TvButton from '@/components/tv/TvButton.vue';
import { useDeviceCodeLogin } from '@/composables/useDeviceCodeLogin';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import type { AuthStep, ServerKind } from '@/domain';

import TvLoginLayout from './TvLoginLayout.vue';

const props = defineProps<{ kind: ServerKind; name: string; server?: string }>();
const emit = defineEmits<{ step: [step: AuthStep]; password: [] }>();
const { t } = useI18n();
const router = useRouter();
useTvFocusRestore(ref(true));

const { active, code, verificationUrl, error, start, cancel } = useDeviceCodeLogin((step) => emit('step', step));
const app = computed(() => (props.kind === 'plex' ? verificationUrl.value?.replace(/^https?:\/\//, '') : 'Jellyfin'));
const request = () => start(props.kind, props.server);

onMounted(request);
onBeforeUnmount(cancel);
</script>
