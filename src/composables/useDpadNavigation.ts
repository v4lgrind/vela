import { onMounted, onUnmounted } from 'vue';

import { type Direction, DIRECTIONS, FOCUSABLE, isDropdownOpen, isInPage, menuEntry, rememberCard, revealCard, strayFocusTarget, tvTarget } from '@/utils/tvFocus';

import { usePlatform } from './usePlatform';

function getCenter(el: Element) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
}

function findNext(focused: Element, direction: Direction, accepts = (_el: HTMLElement) => true): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el !== focused && !el.closest('[aria-hidden="true"]') && isVisible(el) && accepts(el)
  );

  const { x: fx, y: fy, rect: fr } = getCenter(focused);

  const scored: { el: HTMLElement; score: number }[] = [];

  for (const el of candidates) {
    const { x: cx, y: cy, rect: cr } = getCenter(el);
    const dx = cx - fx;
    const dy = cy - fy;

    // Candidate must be primarily in the requested direction
    let inDirection = false;
    switch (direction) {
      case 'right': inDirection = cr.left >= fr.right - 4; break;
      case 'left':  inDirection = cr.right <= fr.left + 4; break;
      case 'down':  inDirection = cr.top >= fr.bottom - 4; break;
      case 'up':    inDirection = cr.bottom <= fr.top + 4; break;
    }
    if (!inDirection) continue;

    // Score: primary axis distance + 0.5 * cross-axis distance
    const primary = direction === 'left' || direction === 'right' ? Math.abs(dx) : Math.abs(dy);
    const cross   = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
    scored.push({ el, score: primary + 0.5 * cross });
  }

  if (!scored.length) return null;
  scored.sort((a, b) => a.score - b.score);
  return scored[0].el;
}

/** Same row (left, right), or same column less than half a screen away (up, down): farther, it would skip what is between. */
function isAligned(focused: Element, el: Element, direction: Direction): boolean {
  const a = focused.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  if (direction === 'left' || direction === 'right') return b.top < a.bottom && b.bottom > a.top;
  const gap = Math.max(b.top - a.bottom, a.top - b.bottom);
  return b.left < a.right && b.right > a.left && gap < window.innerHeight / 2;
}

/**
 * Television pages without rows: along the column or the row first, else the nearest element. The menu only opens
 * with left, when nothing is left of the focus.
 */
function findNextOnTv(focused: Element, direction: Direction): HTMLElement | null {
  const aligned = findNext(focused, direction, (el) => isInPage(el) && isAligned(focused, el, direction));
  return aligned ?? (direction === 'left' ? menuEntry() : findNext(focused, direction, isInPage));
}

function isVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/** Text fields keep left and right for the caret; up and down leave them. */
function isCaretMove(e: KeyboardEvent): boolean {
  return (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (e.target as HTMLElement).matches?.('textarea, input:not([type="checkbox"], [type="radio"])');
}

export function useDpadNavigation() {
  const { isTv } = usePlatform();
  // Android TV sends every repeat of a held key with `repeat: false`: a second keydown without a keyup is a held key.
  let heldKey: string | null = null;
  let held = false;
  const releaseKey = () => { heldKey = null; pressedCard = null; };

  /** Card OK is down on: a click when released, `tv-hold` (its actions) when held. */
  let pressedCard: HTMLElement | null = null;

  function pressCard(target: HTMLElement): boolean {
    pressedCard = target.closest<HTMLElement>('[data-tv-card]');
    return pressedCard !== null;
  }

  function holdCard() {
    pressedCard?.dispatchEvent(new CustomEvent('tv-hold'));
    pressedCard = null;
  }

  function onKeyup(e: KeyboardEvent) {
    // An arrow released after OK went down is not the end of the press.
    if (e.key !== heldKey) return;
    const card = pressedCard;
    releaseKey();
    if (e.key === 'Enter' && card && card === document.activeElement) card.click();
  }

  /** Rows, menu and dialogs of the TV interface. True when the key is dealt with. */
  function handleTvKeydown(e: KeyboardEvent): boolean {
    held = heldKey === e.key;
    heldKey = e.key;
    if (e.key === 'Enter' && (held || pressCard(e.target as HTMLElement))) {
      e.preventDefault();
      if (held) holdCard();
      return true;
    }
    if (isDropdownOpen()) return true;
    const direction = DIRECTIONS[e.key];
    if (!direction || isCaretMove(e)) return false;
    const target = tvTarget(document.activeElement, direction);
    if (target === undefined) return false;
    e.preventDefault();
    target?.focus({ preventScroll: true });
    if (target) revealCard(target, held);
    return true;
  }

  const onFocusIn = (e: FocusEvent) => rememberCard(e.target as HTMLElement);

  /**
   * Dialogs come and go as children of `<body>`. Most move the focus themselves, hence the wait; drawers do not,
   * and OK would act on the card behind them.
   */
  const dialogs = new MutationObserver(() => {
    setTimeout(() => strayFocusTarget()?.focus({ preventScroll: true }));
  });

  function handleKeydown(e: KeyboardEvent) {
    if (isTv && handleTvKeydown(e)) return;

    // Don't intercept when typing in an input/textarea/contenteditable
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) {
      const leaves = isTv && DIRECTIONS[e.key] && !isCaretMove(e);
      if (e.key !== 'Escape' && !leaves) return;
    }

    const focused = document.activeElement as HTMLElement;

    let dir: Direction | null = null;
    switch (e.key) {
      case 'ArrowRight': dir = 'right'; break;
      case 'ArrowLeft':  dir = 'left';  break;
      case 'ArrowDown':  dir = 'down';  break;
      case 'ArrowUp':    dir = 'up';    break;
    }

    if (dir) {
      const next = focused ? (isTv ? findNextOnTv : findNext)(focused, dir) : null;
      if (next) {
        e.preventDefault();
        next.focus();
        next.scrollIntoView({ behavior: held ? 'instant' : 'smooth', block: 'nearest' });
      }
      return;
    }

    // D-pad center / Enter — trigger click on focused element (unless it's already a button/link)
    if (e.key === 'Enter' && focused && focused !== document.body) {
      if (focused.getAttribute('tabindex') === '0' && focused.tagName !== 'BUTTON' && focused.tagName !== 'A') {
        e.preventDefault();
        focused.click();
      }
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeydown, { capture: true });
    if (!isTv) return;
    window.addEventListener('keyup', onKeyup, { capture: true });
    window.addEventListener('blur', releaseKey);
    document.addEventListener('focusin', onFocusIn);
    dialogs.observe(document.body, { childList: true });
  });
  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown, { capture: true });
    window.removeEventListener('keyup', onKeyup, { capture: true });
    window.removeEventListener('blur', releaseKey);
    document.removeEventListener('focusin', onFocusIn);
    dialogs.disconnect();
  });
}
