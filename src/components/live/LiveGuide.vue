<template>
  <Skeleton v-if="loading" class="min-h-0 flex-1 rounded-xl" role="status" :aria-label="t('common.loading')" />
  <template v-else-if="!start">
    <TvMessage v-if="isTv" class="flex-1" :message="t('live.guideError')" @retry="load" />
    <EmptyState v-else :icon="CalendarClock" :title="t('live.guideError')" />
  </template>

  <div v-else class="flex min-h-0 flex-1 flex-col">
    <!-- What the pointer or the remote is on; phones, even on their side, open the summary instead. -->
    <section class="mb-4 h-[120px] shrink-0" :class="!isTv && 'hidden md:[@media(min-height:600px)]:block'">
      <template v-if="pointed">
        <h2 class="truncate text-[22px] font-semibold text-text-heading">{{ pointed.program.title }}</h2>
        <p class="truncate text-base text-text-muted">{{ describe(pointed) }}</p>
        <p class="mt-1 line-clamp-2 max-w-[860px] text-base text-text-body">{{ pointed.program.summary }}</p>
      </template>
    </section>

    <div ref="scroller" data-tv-start data-tv-grid class="relative min-h-0 flex-1 overflow-auto overscroll-contain" :class="isTv ? 'scrollbar-hide' : '[scrollbar-color:var(--color-text-muted)_transparent] [scrollbar-width:thin] pointer-coarse:scrollbar-hide'" @scroll.passive="onScroll"
      :style="{ scrollPadding: `${HOURS_HEIGHT}px 0 0 ${channelWidth}px` }">
      <div class="relative" :style="{ width: `${channelWidth + x(end)}px` }">
        <div class="sticky top-0 z-20 bg-background" :style="{ height: `${HOURS_HEIGHT}px` }" aria-hidden="true">
          <span v-for="hour in hours" :key="hour" class="absolute top-0 whitespace-nowrap text-text-muted" :class="isTv ? 'text-base' : 'text-caption'"
            :style="{ left: `${channelWidth + x(hour)}px` }">{{ hourLabel(hour) }}</span>
          <span class="absolute inset-y-0 left-0 bg-background" :style="{ width: `${channelWidth}px`, position: 'sticky', display: 'block', height: '100%' }" />
        </div>

        <ul class="m-0 list-none p-0">
          <!-- Every key of the remote changes the summary above: the lines do not have to be drawn again for it. -->
          <li v-for="{ channel, slots } in rows" :key="channel.id" v-memo="[slots, locale]" class="relative flex" :class="isTv ? 'h-[72px]' : 'h-16'">
            <component :is="isTv ? 'div' : 'router-link'" :to="isTv ? undefined : playerOf(channel)" :aria-label="isTv ? undefined : channel.title"
              class="sticky left-0 z-10 flex shrink-0 items-center gap-2 overflow-hidden bg-background pb-1.5 pr-2 font-semibold text-text-heading"
              :class="isTv ? 'text-xl' : 'text-caption md:text-body'" :style="{ width: `${channelWidth}px` }">
              <span v-if="channel.number" class="hidden w-8 shrink-0 font-normal tabular-nums text-text-muted md:block">{{ channel.number }}</span>
              <LazyImg v-if="!isWide && channel.images.poster" :src="imageUrl(channel.images.poster, LOGO)" alt="" kind="channel" class="h-10 w-full rounded-md object-contain" />
              <span v-else class="line-clamp-2 min-w-0 break-words">{{ channel.title }}</span>
            </component>
            <!-- The key is the channel: when a programme ends and goes away, the focus goes to the first one left, on air. -->
            <button v-for="{ program, from, to } in slots" :key="program.id" type="button" :data-tv-button="isTv ? '' : undefined" :data-focus-key="channel.id"
              class="absolute bottom-1.5 top-0 overflow-clip rounded-lg text-left transition-colors"
              :class="isOnAir(program) ? 'bg-accent-purple/20 hover:bg-accent-purple/30' : 'bg-surface hover:bg-surface-raised'"
              :style="{ left: `${channelWidth + x(from)}px`, width: `${Math.max(x(to) - x(from) - GAP, 2)}px` }"
              :aria-label="`${program.title}, ${describe({ channel, program })}${isOnAir(program) ? `, ${t('player.live')}` : ''}`"
              @click="open(channel, program)" @focus="point(channel, program)" @mouseenter="point(channel, program)">
              <!-- The title stays in sight when the programme began before what the grid shows. -->
              <span class="sticky block w-fit max-w-full px-2.5" :style="{ left: `${channelWidth}px` }">
                <span class="block truncate font-medium" :class="isTv ? 'text-lg' : 'text-body text-text-heading'">{{ program.title }}</span>
                <span v-if="!isGap(program)" class="block truncate tabular-nums opacity-70" :class="isTv ? 'text-base' : 'text-caption'">{{ clock(program.startAt) }}</span>
              </span>
            </button>
          </li>
        </ul>
        <span class="pointer-events-none absolute bottom-0 w-0.5 bg-accent-purple" :style="{ top: `${HOURS_HEIGHT}px`, left: `${channelWidth + x(now.getTime())}px` }" aria-hidden="true" />
      </div>
    </div>

    <Dialog :open="opened !== null" @update:open="(isOpen) => { if (!isOpen) opened = null; }">
      <DialogContent v-if="opened" :aria-describedby="undefined"
        class="max-w-[min(620px,calc(100vw-2rem))] rounded-2xl border-border-default bg-surface sm:rounded-2xl" :class="isTv && 'p-7 shadow-none [&>button]:hidden'">
        <DialogTitle class="pr-8 text-xl font-semibold leading-snug text-text-heading">{{ opened.program.title }}</DialogTitle>
        <p class="text-text-muted">{{ describe(opened) }}</p>
        <!-- Focusable: up and down scroll it. -->
        <p tabindex="0" class="max-h-[340px] overflow-y-auto whitespace-pre-line leading-relaxed text-text-body scrollbar-hide" :class="isTv && 'p-3 text-xl'">
          {{ opened.program.summary || t('live.noSummary') }}
        </p>
      </DialogContent>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { useMediaQuery, useNow, useWindowSize } from '@vueuse/core';
import { CalendarClock } from 'lucide-vue-next';
import { computed, nextTick, onActivated, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { EmptyState } from '@/components/layout';
import LazyImg from '@/components/LazyImg.vue';
import TvMessage from '@/components/tv/TvMessage.vue';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useBackend, useImageUrl } from '@/composables/useBackend';
import { usePlatform } from '@/composables/usePlatform';
import { useRetryWhileFailed } from '@/composables/useRetryWhileFailed';
import type { Channel, GuideProgram } from '@/domain';
import { latestOnly } from '@/utils/latestOnly';

/** `isShown`: false while the page is kept behind the player. */
const props = defineProps<{ channels: Channel[]; isShown: boolean }>();

const MINUTE = 60_000;
const HALF_HOUR = 30 * MINUTE;
// shortcut: every channel at once over a day, fine for an antenna; load by page if a server has thousands of channels.
const LENGTH = 24 * 60 * MINUTE;
const HOURS_HEIGHT = 28;
const GAP = 4;
const LOGO = { width: 72, height: 48 };

const { t, locale } = useI18n();
const { isTv } = usePlatform();
const router = useRouter();
const backend = useBackend();
const imageUrl = useImageUrl();
const isWide = useMediaQuery('(min-width: 768px)');
const now = useNow({ interval: 30_000 });

const channelWidth = computed(() => (isWide.value ? 170 : 72));
const pxPerMinute = computed(() => (isTv ? 6.7 : isWide.value ? 5 : 3.5));

const programs = ref<GuideProgram[]>([]);
const loading = ref(true);
const failed = ref(false);
/** 0 until the guide has been loaded once. */
const start = ref(0);
const end = computed(() => start.value + LENGTH);

const currentHalfHour = () => Math.floor(Date.now() / HALF_HOUR) * HALF_HOUR;
const newest = latestOnly();
/** When the request under way was sent, 0 without one. After this long, it is lost. */
let askedAt = 0;
const PATIENCE = 2 * MINUTE;

async function load() {
  const from = currentHalfHour();
  askedAt = Date.now();
  try {
    const answer = await newest(backend.value.live?.guide(new Date(), new Date(from + LENGTH)) ?? Promise.resolve([]));
    if (!answer) return;
    askedAt = 0;
    const passed = start.value && ((from - start.value) / MINUTE) * pxPerMinute.value;
    programs.value = answer;
    start.value = from;
    // After a sleep the clock is late: nothing would be on air.
    now.value = new Date();
    failed.value = false;
    loading.value = false;
    if (!passed) return;
    // The hours moved to the left: stay on the same ones.
    await nextTick();
    if (scroller.value?.isConnected) scroller.value.scrollBy({ left: -passed, behavior: 'instant' });
    else scroll.left = Math.max(scroll.left - passed, 0);
  } catch {
    // The guide already on screen stays: it is still mostly right.
    askedAt = 0;
    failed.value = true;
    loading.value = false;
  }
}
const refresh = () => { if (props.isShown && start.value !== currentHalfHour() && Date.now() - askedAt > PATIENCE) void load(); };
onMounted(load);
watch(now, refresh);
useRetryWhileFailed(computed(() => failed.value && props.isShown), load);

const x = (time: number) => ((time - start.value) / MINUTE) * pxPerMinute.value;
const hasEnded = (program: GuideProgram) => Date.parse(program.endAt) <= now.value.getTime();
const isOnAir = (program: GuideProgram) => Date.parse(program.startAt) <= now.value.getTime() && !hasEnded(program);

const byChannel = computed(() => {
  const lists = new Map<string, GuideProgram[]>();
  for (const program of programs.value) {
    if (Date.parse(program.startAt) >= end.value || Date.parse(program.endAt) <= start.value) continue;
    const list = lists.get(program.channelId);
    if (list) list.push(program); else lists.set(program.channelId, [program]);
  }
  return lists;
});

/** A channel without a programme on air can still be played: a block without a title stands for it. */
function filled(channel: Channel): GuideProgram[] {
  const list = (byChannel.value.get(channel.id) ?? []).filter((program) => !hasEnded(program));
  if (list.some(isOnAir)) return list;
  const gap = { id: `none-${channel.id}`, channelId: channel.id, title: t('live.noProgram'), startAt: new Date(start.value).toISOString(), endAt: list[0]?.startAt ?? new Date(end.value).toISOString() };
  return [gap, ...list];
}

/** The announced times of two programmes can overlap: on the grid, one stops where the next starts. */
const lines = computed(() => props.channels.map((channel) => {
  const list = filled(channel);
  return {
    channel,
    slots: list.map((program, i) => ({
      program,
      from: Math.max(Date.parse(program.startAt), start.value),
      to: Math.min(Date.parse(program.endAt), list[i + 1] ? Date.parse(list[i + 1].startAt) : Infinity, end.value),
    })).filter(({ from, to }) => to > from),
  };
}));

/** Only what is around the screen sideways: a day of programmes would slow every key of the remote down. */
const scroller = ref<HTMLElement | null>(null);
const seen = ref({ from: 0, to: 0 });
let scroll = { left: 0, top: 0 };
function onScroll() {
  // Out of the page behind the player, it reads as 0.
  if (scroller.value && !scroller.value.isConnected) return;
  const { scrollLeft: left = 0, scrollTop: top = 0, clientWidth = 0 } = scroller.value ?? {};
  scroll = { left, top };
  const width = clientWidth || window.innerWidth;
  // By steps of half a screen: not at each pixel.
  const from = Math.floor(left / (width / 2)) * (width / 2) - width;
  if (from !== seen.value.from || !seen.value.to) seen.value = { from, to: from + 3.5 * width };
}
watch([scroller, channelWidth, useWindowSize().width], onScroll, { flush: 'post', immediate: true });

/** With the neighbours of what is seen: after a very long block, the arrows still find the next one. */
const rows = computed(() => lines.value.map(({ channel, slots }) => {
  const isNear = slots.map(({ from, to }) => x(to) > seen.value.from && x(from) < seen.value.to);
  return { channel, slots: slots.filter((_, i) => isNear[i - 1] || isNear[i] || isNear[i + 1]) };
}));

const hours = computed(() => Array.from({ length: LENGTH / HALF_HOUR }, (_, i) => start.value + i * HALF_HOUR));
const time = computed(() => new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }));
const day = computed(() => new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric' }));
const clock = (at: string) => time.value.format(new Date(at));
/** The day takes the place of midnight. */
function hourLabel(at: number): string {
  const date = new Date(at);
  return (date.getHours() || date.getMinutes() ? time : day).value.format(date);
}
interface Pointed { channel: Channel; program: GuideProgram }
const isGap = (program: GuideProgram) => program.id.startsWith('none-');
const describe = ({ channel, program }: Pointed) => (isGap(program) ? channel.title : `${channel.title} · ${clock(program.startAt)} – ${clock(program.endAt)}`);
const target = ref({ channelId: '', programId: '' });
const point = (channel: Channel, program: GuideProgram) => { target.value = { channelId: channel.id, programId: program.id }; };
/** Once it has ended, what is on air on the same channel. */
const pointed = computed<Pointed | null>(() => {
  const line = lines.value.find(({ channel }) => channel.id === target.value.channelId) ?? lines.value[0];
  const found = line?.slots.find(({ program }) => program.id === target.value.programId) ?? line?.slots.find(({ program }) => isOnAir(program));
  return found ? { channel: line.channel, program: found.program } : null;
});

const opened = ref<Pointed | null>(null);
const playerOf = (channel: Channel) => ({ name: 'Player', params: { id: channel.id } });
function open(channel: Channel, program: GuideProgram) {
  now.value = new Date();
  if (isOnAir(program)) void router.push(playerOf(channel));
  else opened.value = { channel, program };
}

// The browser forgets the scroll of a block taken out of the page.
onActivated(async () => {
  const { left, top } = scroll;
  await nextTick();
  scroller.value?.scrollTo({ left, top, behavior: 'instant' });
  // The screen may have turned meanwhile.
  onScroll();
  refresh();
});
</script>
