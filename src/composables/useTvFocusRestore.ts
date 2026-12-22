import { nextTick, onBeforeUnmount, onMounted, onUpdated, watch, type Ref } from 'vue';

import { currentCard, revealCard } from '@/utils/tvFocus';

/** Focused card (`data-focus-key`) of each page of the history, by vue-router position. */
const keys = new Map<number, string>();

/**
 * Television pages: puts the focus on a card once the content is there. After Back it is the
 * card the page was left on, otherwise the first one. If an update later takes the focus away
 * (card removed or moved, content reloaded), it finds it again. The menu and dialogs keep theirs.
 * Not for pages under `keep-alive`: their setup does not run again on return.
 */
export function useTvFocusRestore(ready: Ref<boolean>): void {
  const { position = 0, forward } = (window.history.state ?? {}) as { position?: number; forward?: string | null };
  // vue-router fills `forward` on entries reached with Back only.
  if (!forward) keys.delete(position);

  function save(e: FocusEvent) {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-focus-key]')?.dataset.focusKey;
    if (key) keys.set(position, key);
  }

  function focusCard() {
    if (!ready.value || document.activeElement !== document.body) return;
    const key = keys.get(position);
    const last = key && [...document.querySelectorAll<HTMLElement>('[data-focus-key]')].find((el) => el.dataset.focusKey === key);
    const card = last || currentCard();
    if (!card) return;
    card.focus({ preventScroll: true });
    revealCard(card, true);
  }

  watch(ready, focusCard, { flush: 'post' });
  onUpdated(focusCard);
  onMounted(() => {
    document.addEventListener('focusin', save);
    // Content restored while mounting is not in the page yet.
    void nextTick(focusCard);
  });
  onBeforeUnmount(() => document.removeEventListener('focusin', save));
}
