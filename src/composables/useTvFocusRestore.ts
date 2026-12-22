import { nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, onUpdated, watch, type Ref } from 'vue';

import { currentCard, revealCard, startElement } from '@/utils/tvFocus';

import { usePlatform } from './usePlatform';

/** Focused card (`data-focus-key`) of each page of the history, by vue-router position. */
const keys = new Map<number, string>();

const historyState = () => (window.history.state ?? {}) as { position?: number; forward?: string | null };

function save(e: FocusEvent) {
  const key = (e.target as HTMLElement).closest<HTMLElement>('[data-focus-key]')?.dataset.focusKey;
  if (key) keys.set(historyState().position ?? 0, key);
}

function lastCard(): HTMLElement | undefined {
  const key = keys.get(historyState().position ?? 0);
  return key ? [...document.querySelectorAll<HTMLElement>('[data-focus-key]')].find((el) => el.dataset.focusKey === key) : undefined;
}

/**
 * Television pages: puts the focus on the content once it is there. After Back it is the card the page was left
 * on, otherwise the first one (of the first row, or of `data-tv-start`). If an update later takes the focus away
 * (card removed or moved, content reloaded), it finds it again. The menu and dialogs keep theirs.
 */
export function useTvFocusRestore(ready: Ref<boolean>): void {
  if (!usePlatform().isTv) return;

  function focusCard() {
    if (!ready.value || document.activeElement !== document.body) return;
    const card = lastCard() ?? currentCard() ?? startElement();
    if (!card) return;
    card.focus({ preventScroll: true });
    revealCard(card, true);
  }

  function enter() {
    // vue-router fills `forward` on entries reached with Back only.
    if (!historyState().forward) keys.delete(historyState().position ?? 0);
    document.addEventListener('focusin', save);
    // Content restored while mounting is not in the page yet.
    void nextTick(focusCard);
  }
  const leave = () => document.removeEventListener('focusin', save);

  watch(ready, focusCard, { flush: 'post' });
  onUpdated(focusCard);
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
