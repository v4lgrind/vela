import { onBeforeUnmount } from 'vue';

import { usePlatform } from './usePlatform';

/** Long enough to go past a button on the way to something else. */
const DELAY = 300;

/** Television: the view follows the arrows, without OK. `follow` on focus, `stop` on blur. */
export function useTvFollow() {
  const { isTv } = usePlatform();
  let following: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(following);
  function follow(show: () => void) {
    stop();
    if (isTv) following = setTimeout(show, DELAY);
  }
  onBeforeUnmount(stop);
  return { follow, stop };
}
