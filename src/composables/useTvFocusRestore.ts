import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue';

import { currentCard, revealCard } from '@/utils/tvFocus';

/** Focused card (`data-focus-key`) of each page of the history, by vue-router position. */
const keys = new Map<number, string>();

/**
 * Television pages: puts the focus on a card once the content is there. After Back it is the
 * card the page was left on, otherwise the first one. Not for pages under `keep-alive`: their
 * setup does not run again on return.
 */
export function useTvFocusRestore(ready: Ref<boolean>): void {
  const { position = 0, forward } = (window.history.state ?? {}) as { position?: number; forward?: string | null };
  // vue-router fills `forward` on entries reached with Back only.
  const savedKey = forward ? keys.get(position) : undefined;

  function save(e: FocusEvent) {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-focus-key]')?.dataset.focusKey;
    if (key) keys.set(position, key);
  }
  onBeforeUnmount(() => document.removeEventListener('focusin', save));

  let done = false;
  function focusCard() {
    if (!ready.value || done) return;
    done = true;
    const saved = savedKey && [...document.querySelectorAll<HTMLElement>('[data-focus-key]')].find((el) => el.dataset.focusKey === savedKey);
    const card = saved || currentCard();
    card?.focus({ preventScroll: true });
    if (card) revealCard(card, true);
  }
  watch(ready, focusCard, { flush: 'post' });
  onMounted(() => {
    document.addEventListener('focusin', save);
    focusCard();
  });
}
