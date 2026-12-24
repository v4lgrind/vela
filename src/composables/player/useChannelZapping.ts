import { useEventListener } from '@vueuse/core';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { usePlatform } from '@/composables/usePlatform';
import type { Channel } from '@/domain';
import { knownChannels, rememberChannels } from '@/utils/liveChannels';
import { logger } from '@/utils/logger';
import { buildMediaTitle } from '@/utils/mediaTitle';

import type { PlayerSession } from './usePlayerSession';

/** Going through several channels must not open each one's tuner on the way. */
const SETTLE_MS = 500;
/** A held key moves four channels a second. */
const MIN_GAP_MS = 250;
const LIST_WAIT_MS = 2000;
const STEPS: Record<string, number> = { PageUp: 1, PageDown: -1, ChannelUp: 1, ChannelDown: -1 };
const TV_STEPS: Record<string, number> = { ...STEPS, ArrowRight: 1, ArrowLeft: -1 };

/** Each channel is a new player page: this outlives them. */
let zappedAt = -Infinity;

/** Next and previous channel without leaving the player, in the order of the channels page. */
export function useChannelZapping(session: PlayerSession) {
  const { backend, itemId, item, mediaTitle } = session;
  const router = useRouter();
  const { isTv } = usePlatform();

  const channels = ref<Channel[]>(knownChannels(backend));
  const index = computed(() => channels.value.findIndex((channel) => channel.id === itemId));
  const canZap = computed(() => index.value >= 0 && channels.value.length > 1);

  // The picture takes seconds: the name and the programme show at once.
  const known = channels.value[index.value];
  if (known) {
    item.value = known;
    const isOver = !!known.program && Date.parse(known.program.endAt) <= Date.now();
    mediaTitle.value = buildMediaTitle(isOver ? { ...known, program: undefined } : known);
  }

  /** For a channel opened from elsewhere than its page. */
  async function loadChannels() {
    if (!backend?.live || channels.value.length || item.value?.kind !== 'channel') return;
    const loading = backend.live.channels().then((list) => {
      channels.value = list;
      rememberChannels(backend, list);
    }).catch((e) => logger.warn('[Zapping] no channel list:', e));
    // The picture matters more than the buttons.
    await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, LIST_WAIT_MS))]);
  }

  function zap(step: number) {
    if (!canZap.value || performance.now() - zappedAt < MIN_GAP_MS) return;
    zappedAt = performance.now();
    const count = channels.value.length;
    void router.replace({ name: 'Player', params: { id: channels.value[(index.value + step + count) % count].id } });
  }

  /** False when another channel was chosen in the meantime. */
  async function settle(): Promise<boolean> {
    const wait = zappedAt + SETTLE_MS - performance.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    return !session.isClosed.value;
  }

  // On the window: the navigation of the television interface listens there and stops the arrows.
  useEventListener(window, 'keydown', (e: KeyboardEvent) => {
    const step = (isTv ? TV_STEPS : STEPS)[e.key];
    if (!step || !canZap.value) return;
    e.preventDefault();
    e.stopPropagation();
    zap(step);
  }, { capture: true });

  return { canZap, loadChannels, zap, settle };
}

export type ChannelZapping = ReturnType<typeof useChannelZapping>;
