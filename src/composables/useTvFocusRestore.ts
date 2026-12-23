import { nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, watch, type Ref } from 'vue';

import {
  asStopgap, currentCard, elementAt, firstInPage, isInMenu, isInPage, isPopupOpen, isStopgap, menuEntry, placeOf, rememberCard, revealCard, startElement,
  type PagePlace,
} from '@/utils/tvFocus';

import { usePlatform } from './usePlatform';

/** Where the focus was on each page of the history, by vue-router position. */
const places = new Map<number, PagePlace & { path: string }>();
/** Before settling for another element: content on its way, button disabled during a request. */
const PATIENCE = 1000;

const historyState = () => (window.history.state ?? {}) as { position?: number; current?: string; forward?: string | null };
/** An entry of the history can be replaced by another page; the search only changes its query. */
const currentPath = () => (historyState().current ?? '').split('?')[0];

function save(e: FocusEvent) {
  const el = e.target as HTMLElement;
  // « Try again » stands in for the page: once it is there, the element it was left on still counts.
  const place = isStopgap(el) || el.closest('[data-tv-passing]') ? null : placeOf(el);
  if (place) places.set(historyState().position ?? 0, { ...place, path: currentPath() });
}

function lastElement(): HTMLElement | null {
  const place = places.get(historyState().position ?? 0);
  const el = place?.path === currentPath() ? elementAt(place) : null;
  return el && (isInPage(el) || el.matches(':disabled')) ? el : null;
}

/**
 * Television pages: puts the focus on the content once it is there. After Back it is the element the page was left
 * on, otherwise the first one (of the first row, or of `data-tv-start`). If the page later takes the focus away
 * (button disabled or replaced, content reloaded), it finds it again. The menu and dialogs keep theirs.
 */
export function useTvFocusRestore(ready: Ref<boolean>): void {
  if (!usePlatform().isTv) return;
  let waiting: ReturnType<typeof setTimeout> | undefined;

  const isLost = () => ready.value && !isPopupOpen()
    && (document.activeElement === document.body || isStopgap(document.activeElement));

  function select(el: HTMLElement) {
    el.focus({ preventScroll: true });
    revealCard(el, true);
  }

  function findFocus() {
    // Opened behind the menu: Right enters it where it was left.
    if (ready.value && isInMenu(document.activeElement) && !isStopgap(document.activeElement)) {
      const last = lastElement();
      return last ? rememberCard(last) : undefined;
    }
    if (!isLost()) return;
    const last = lastElement();
    const isWaiting = last?.matches(':disabled');
    const el = isWaiting ? null : last ?? currentCard() ?? startElement();
    if (el) {
      asStopgap(null);
      return select(el);
    }
    if (document.activeElement !== document.body) return;
    waiting ??= setTimeout(() => {
      waiting = undefined;
      if (!isLost() || document.activeElement !== document.body) return;
      const other = asStopgap(currentCard() ?? startElement() ?? firstInPage() ?? menuEntry());
      if (other) select(other);
    }, PATIENCE);
  }
  const changes = new MutationObserver(findFocus);

  function enter() {
    // vue-router fills `forward` on entries reached with Back only.
    if (!historyState().forward) places.delete(historyState().position ?? 0);
    document.addEventListener('focusin', save);
    changes.observe(document.body, { childList: true, subtree: true, attributeFilter: ['disabled'] });
    // Content restored while mounting is not in the page yet.
    void nextTick(findFocus);
  }
  function leave() {
    document.removeEventListener('focusin', save);
    changes.disconnect();
    clearTimeout(waiting);
    waiting = undefined;
  }

  watch(ready, findFocus, { flush: 'post' });
  onMounted(enter);
  // Pages under `keep-alive` are not mounted again.
  onActivated(enter);
  onDeactivated(leave);
  onBeforeUnmount(leave);
}

/** For a block that opens something: reachable with the remote (its inner buttons are then skipped), and found again after Back. */
export function useTvItem(): (key: string) => Record<string, unknown> {
  const { isTv } = usePlatform();
  return (key) => (isTv ? { tabindex: 0, 'data-tv-item': '', 'data-focus-key': key } : {});
}
