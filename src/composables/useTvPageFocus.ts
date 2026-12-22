import { nextTick, onActivated, onMounted, watch, type Ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';

import { startElement } from '@/utils/tvFocus';

import { usePlatform } from './usePlatform';

/**
 * Television pages without rows: opens on the main content (`data-tv-start`) once it is ready, so that one press
 * is enough to use it. Under `keep-alive`, Back returns to what had the focus.
 */
export function useTvPageFocus(ready: Ref<boolean>): void {
  if (!usePlatform().isTv) return;
  let last: HTMLElement | null = null;

  function start() {
    if (ready.value && document.activeElement === document.body) startElement()?.focus({ preventScroll: true });
  }

  watch(ready, start, { flush: 'post' });
  onMounted(() => nextTick(start));
  onBeforeRouteLeave(() => { last = document.activeElement as HTMLElement | null; });
  onActivated(() => {
    // vue-router fills `forward` on entries reached with Back only. The scroll position is restored by the router.
    if (window.history.state?.forward && last !== document.body) last?.focus({ preventScroll: true });
    start();
  });
}

/** For a block that opens something on click: makes it reachable with the remote. Its inner buttons are then skipped. */
export function useTvItem(): Record<string, unknown> {
  return usePlatform().isTv ? { tabindex: 0, 'data-tv-item': '' } : {};
}
