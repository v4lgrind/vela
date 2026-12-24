<template>
  <AppPage class="flex flex-col bg-background pb-6 text-text-primary"
    :class="[view === 'guide' ? 'h-dvh' : 'min-h-dvh', isTv && 'pl-7 pr-12 pt-7 md:pl-7 md:pr-12 xl:pl-7 xl:pr-12']">
    <div class="flex flex-wrap items-center gap-x-6" :class="isTv ? 'mb-4' : 'mb-3'">
      <h1 v-if="isTv" class="mr-auto min-w-0 truncate text-[36px] font-bold leading-tight text-text-heading">{{ title }}</h1>
      <PageHeader v-else back compact :title="title" class="min-w-0 flex-1 basis-60" />
      <div v-if="channels.length" role="group" :aria-label="title" class="flex gap-2">
        <button v-for="{ value, label } in VIEWS" :key="value" type="button" :data-tv-button="isTv ? '' : undefined" :aria-pressed="view === value"
          class="h-11 rounded-full bg-surface-raised px-5 font-semibold text-text-heading transition-colors aria-pressed:bg-accent-purple aria-pressed:text-accent-ink"
          @click="view = value" @focus="follow(value)" @blur="stopFollowing">{{ t(label) }}</button>
      </div>
    </div>

    <div v-if="loading" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" role="status" :aria-label="t('common.loading')">
      <Skeleton v-for="i in 9" :key="i" class="h-20 rounded-xl" />
    </div>
    <TvMessage v-else-if="isTv && !channels.length" class="flex-1" :message="message" @retry="load" />
    <EmptyState v-else-if="!channels.length" :icon="RadioTower" :title="message" />

    <LiveGuide v-else-if="view === 'guide'" :channels="channels" :is-shown="isShown" />

    <ul v-else data-tv-start class="m-0 grid list-none gap-x-6 gap-y-1 p-0 md:grid-cols-2" :class="!isTv && 'xl:grid-cols-3'">
      <li v-for="channel in channels" :key="channel.id" class="min-w-0">
        <router-link :to="{ name: 'Player', params: { id: channel.id } }" v-bind="tvItem(channel.id)" data-tv-line
          class="flex min-h-20 items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-surface-hover active:opacity-80">
          <span v-if="channel.number" class="w-9 shrink-0 text-center tabular-nums text-text-muted" :class="isTv ? 'text-lg' : 'text-caption'">
            {{ channel.number }}
          </span>
          <LazyImg :src="imageUrl(channel.images.poster, LOGO)" alt="" kind="channel" class="h-12 w-[72px] shrink-0 rounded-md object-contain" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold text-text-heading" :class="isTv ? 'text-xl' : 'text-body'">{{ channel.title }}</span>
            <template v-if="channel.program">
              <span class="flex gap-2 text-text-muted" :class="isTv ? 'text-base' : 'text-caption'">
                <span class="min-w-0 flex-1 truncate">{{ channel.program.title }}</span>
                <span class="shrink-0 tabular-nums">{{ t('live.until', { time: time.format(new Date(channel.program.endAt)) }) }}</span>
              </span>
              <span class="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-raised">
                <span data-progress class="block h-full rounded-full bg-accent-purple" :style="{ width: `${progress(channel.program)}%` }" />
              </span>
            </template>
          </span>
        </router-link>
      </li>
    </ul>
  </AppPage>
</template>

<script setup lang="ts">
import { useNow } from '@vueuse/core';
import { RadioTower } from 'lucide-vue-next';
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import { AppPage, EmptyState, PageHeader } from '@/components/layout';
import LazyImg from '@/components/LazyImg.vue';
import LiveGuide from '@/components/live/LiveGuide.vue';
import TvMessage from '@/components/tv/TvMessage.vue';
import { Skeleton } from '@/components/ui/skeleton';
import { useBackend, useImageUrl } from '@/composables/useBackend';
import { usePlatform } from '@/composables/usePlatform';
import { useRetryWhileFailed } from '@/composables/useRetryWhileFailed';
import { useTvFocusRestore, useTvItem } from '@/composables/useTvFocusRestore';
import type { Channel, Program } from '@/domain';
import { rememberChannels } from '@/utils/liveChannels';

const LOGO = { width: 72, height: 48 };
const CLOCK_MS = 30_000;

const { t, locale } = useI18n();
const { isTv } = usePlatform();
const backend = useBackend();
const imageUrl = useImageUrl();
const tvItem = useTvItem();
const title = String(useRoute().params.name);

const VIEWS = [{ value: 'channels', label: 'live.channels' }, { value: 'guide', label: 'live.guide' }] as const;
type View = (typeof VIEWS)[number]['value'];
const view = ref<View>('channels');
/** Television: the view follows the arrows, but not on the way to the menu. */
const FOLLOW_DELAY = 300;
let following: ReturnType<typeof setTimeout> | undefined;
const stopFollowing = () => clearTimeout(following);
function follow(value: View) {
  stopFollowing();
  if (isTv) following = setTimeout(() => { view.value = value; }, FOLLOW_DELAY);
}
onBeforeUnmount(stopFollowing);

const channels = ref<Channel[]>([]);
const loading = ref(true);
const failed = ref(false);
/** False while the page is kept behind the player. */
const isShown = ref(true);
const message = computed(() => t(failed.value ? 'live.loadError' : 'live.empty'));

async function load() {
  try {
    channels.value = await backend.value.live?.channels() ?? [];
    rememberChannels(backend.value, channels.value);
    failed.value = false;
  } catch {
    // Channels already on screen can still be played: they stay.
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

const now = useNow({ interval: CLOCK_MS });
const time = computed(() => new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }));

function progress({ startAt, endAt }: Program): number {
  const start = Date.parse(startAt);
  return Math.max(0, Math.min(100, ((now.value.getTime() - start) / (Date.parse(endAt) - start)) * 100));
}

const hasEnded = ({ program }: Channel) => !!program && Date.parse(program.endAt) <= now.value.getTime();
watch(now, () => { if (isShown.value && channels.value.some(hasEnded)) void load(); });

onMounted(load);
// Back from the player: other programmes may be on.
onActivated(() => {
  isShown.value = true;
  if (!loading.value) void load();
});
onDeactivated(() => { isShown.value = false; });
useRetryWhileFailed(computed(() => failed.value && isShown.value), load);
useTvFocusRestore(computed(() => !loading.value));
</script>
