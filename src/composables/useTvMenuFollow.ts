import { nextTick, onBeforeUnmount } from 'vue';
import { isNavigationFailure, NavigationFailureType, useRoute, useRouter, type RouteLocationRaw } from 'vue-router';

import { logger } from '@/utils/logger';
import { isInDialog, isInMenu, tvTarget } from '@/utils/tvFocus';

/** Passing over an entry does not load its page. */
const FOLLOW_DELAY = 300;

/** Menu being open: the page it was opened on, and whether it has opened another one over it. */
interface Visit { origin: string; moved: boolean }
let visit: Visit | null = null;

/** The menu has left the page it was opened on: Back returns there, even from the home page. */
export const menuMoved = () => visit?.moved ?? false;

/**
 * The page follows the arrows inside the menu; the entry the menu opens on changes nothing. One visit of the menu is
 * one step in the history, however many entries it went through.
 */
export function useTvMenuFollow() {
  const route = useRoute();
  const router = useRouter();
  let pending: RouteLocationRaw | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** One navigation at a time, each one depending on where the previous one ended; only the last one asked for counts. */
  let queue = Promise.resolve();
  let lastAsked = 0;

  const newVisit = (): Visit => ({ origin: route.path, moved: false });

  function cancel() {
    clearTimeout(timer);
    pending = null;
  }

  const goBack = () => new Promise<void>((resolve) => {
    const done = () => { stops.forEach((stop) => stop()); resolve(); };
    const stops = [router.afterEach(done), router.onError(done)];
    router.back();
  });

  async function open(to: RouteLocationRaw, during: Visit, asked: number) {
    if (asked !== lastAsked) return;
    const target = router.resolve(to).path;
    if (target === route.path) return;
    if (during.moved && target === during.origin) {
      await goBack();
      during.moved = route.path !== during.origin;
      return;
    }
    const failure = await (during.moved ? router.replace(to) : router.push(to));
    if (!failure) during.moved = true;
    // Back, or something opened in the page, while this one was loading: what still waits is out of date.
    if (isNavigationFailure(failure, NavigationFailureType.cancelled)) lastAsked++;
  }

  function show(to: RouteLocationRaw): Promise<void> {
    cancel();
    const during = visit ?? newVisit();
    const asked = ++lastAsked;
    queue = queue.then(() => open(to, during, asked)).catch((error) => logger.warn('[TvMenu] Page not opened:', error));
    return queue;
  }

  function onFocus(to: RouteLocationRaw, e: FocusEvent) {
    cancel();
    const from = e.relatedTarget as Element | null;
    if (!visit || (from && !isInMenu(from) && !isInDialog(from))) visit = newVisit();
    if (!isInMenu(from)) return;
    pending = to;
    timer = setTimeout(() => show(to), FOLLOW_DELAY);
  }

  function onBlur(e: FocusEvent) {
    const next = e.relatedTarget as Element | null;
    // The window losing the focus leaves it on the entry; a dialog gives it back.
    if (isInMenu(next) || isInDialog(next) || document.activeElement === e.target) return cancel();
    // Right before the delay: the entry that was highlighted, not the page still behind.
    if (next && pending) void show(pending);
    cancel();
    visit = null;
  }

  /** OK. The menu is open while it has the focus; the page that opens then puts the focus on its own content. */
  async function choose(to: RouteLocationRaw) {
    await show(to);
    await nextTick();
    const focused = document.activeElement as HTMLElement | null;
    if (!isInMenu(focused)) return;
    const place = tvTarget(focused, 'right');
    if (place) place.focus({ preventScroll: true });
    else focused?.blur();
  }

  onBeforeUnmount(() => {
    cancel();
    visit = null;
  });

  return { onFocus, onBlur, choose };
}
