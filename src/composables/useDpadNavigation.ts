import { onMounted, onUnmounted } from 'vue';

import { type Direction, asStopgap, clearStopgap, DIRECTIONS, FOCUSABLE, isDialogOpen, isDropdownOpen, isInMenu, onScreenTarget, openedDialogTarget, rememberCard, revealCard, scrollFocused, strayFocusTarget, tvTarget } from '@/utils/tvFocus';

import { usePlatform } from './usePlatform';

function getCenter(el: Element) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
}

function findNext(focused: Element, direction: Direction): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el !== focused && !el.closest('[aria-hidden="true"]') && isVisible(el)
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

function isVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/**
 * Text fields keep left and right for the caret, until it reaches the end (always where the browser hides the caret:
 * e-mail, number); up and down leave them.
 */
function isCaretMove(e: KeyboardEvent): boolean {
  const field = e.target as HTMLInputElement;
  if (!field.matches?.('textarea, input:not([type="checkbox"], [type="radio"])')) return false;
  const { selectionStart: start, selectionEnd: end, value } = field;
  if (e.key === 'ArrowLeft') return start !== 0 || end !== 0;
  return e.key === 'ArrowRight' && (start !== value.length || end !== value.length);
}

export function useDpadNavigation() {
  const { isTv } = usePlatform();
  // Android TV sends every repeat of a held key with `repeat: false`: a second keydown without a keyup is a held key.
  let heldKey: string | null = null;
  let held = false;
  let wheeled = false;
  const onWheel = () => { wheeled = true; };
  const releaseKey = () => { heldKey = null; pressedCard = null; };

  /** Card or line of a list OK is down on: a click when released, `tv-hold` (its actions) when held. */
  let pressedCard: HTMLElement | null = null;

  function pressCard(target: HTMLElement): boolean {
    pressedCard = target.closest<HTMLElement>('[data-tv-card], [data-tv-line]');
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
    clearStopgap();
    windowFocusedAt = -Infinity;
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
    if (scrollFocused(document.activeElement, direction)) {
      e.preventDefault();
      return true;
    }
    const target = (wheeled && onScreenTarget(document.activeElement)) || tvTarget(document.activeElement, direction);
    wheeled = false;
    e.preventDefault();
    // Tabs and toggle groups would move the focus once more.
    e.stopPropagation();
    target?.focus({ preventScroll: true });
    if (target) revealCard(target, held);
    return true;
  }

  /**
   * Back from the player, the page may have nothing selected yet: the WebView then selects its first element by
   * itself, which is in the menu. Nobody chose it.
   */
  let windowFocusedAt = -Infinity;
  const onWindowFocus = () => { if (document.activeElement === document.body) windowFocusedAt = performance.now(); };

  function onFocusIn(e: FocusEvent) {
    const el = e.target as HTMLElement;
    if (isInMenu(el) && performance.now() - windowFocusedAt < 500) asStopgap(el);
    rememberCard(el);
  }

  /**
   * Dialogs come and go as children of `<body>`. Most move the focus themselves, hence the wait; drawers do not,
   * and OK would act on the card behind them. Inside them, the button that has the focus can go away or be disabled.
   */
  const dialogs = new MutationObserver((changes) => {
    const inBody = changes.some(({ target }) => target === document.body);
    if (!inBody && !isDialogOpen()) return;
    setTimeout(() => {
      const inDialog = isDialogOpen();
      const target = strayFocusTarget() ?? (inBody ? openedDialogTarget() : null);
      target?.focus({ preventScroll: true });
      if (target && inDialog) revealCard(target);
    });
  });

  function handleKeydown(e: KeyboardEvent) {
    if (isTv && handleTvKeydown(e)) return;

    // Don't intercept when typing in an input/textarea/contenteditable
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) {
      if (e.key !== 'Escape') return;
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
      const next = focused ? findNext(focused, dir) : null;
      if (next) {
        e.preventDefault();
        next.focus();
        next.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('wheel', onWheel, { passive: true });
    document.addEventListener('focusin', onFocusIn);
    dialogs.observe(document.body, { childList: true, subtree: true, attributeFilter: ['disabled'] });
  });
  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown, { capture: true });
    window.removeEventListener('keyup', onKeyup, { capture: true });
    window.removeEventListener('blur', releaseKey);
    window.removeEventListener('focus', onWindowFocus);
    window.removeEventListener('wheel', onWheel);
    document.removeEventListener('focusin', onFocusIn);
    dialogs.disconnect();
  });
}
