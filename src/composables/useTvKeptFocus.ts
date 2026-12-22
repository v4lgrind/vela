import { onActivated } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';

import { usePlatform } from './usePlatform';

/** Television pages under `keep-alive`: Back puts the focus where it was. Other pages use `useTvFocusRestore`. */
export function useTvKeptFocus(): void {
  if (!usePlatform().isTv) return;
  let last: HTMLElement | null = null;
  onBeforeRouteLeave(() => { last = document.activeElement as HTMLElement | null; });
  onActivated(() => {
    // vue-router fills `forward` on entries reached with Back only. The scroll position is restored by the router.
    if (window.history.state?.forward && last !== document.body) last?.focus({ preventScroll: true });
  });
}
