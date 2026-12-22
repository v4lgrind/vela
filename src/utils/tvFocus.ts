/**
 * Where the focus goes on a television, from the page's own structure:
 * - `data-tv-row`: cards or buttons side by side; up and down go to the next row;
 * - `data-tv-menu`: the side menu, on the left of every row;
 * - an open dialog keeps the focus;
 * - `data-tv-start`: on a page without rows, the content the focus starts on;
 * - `data-tv-item`: a focusable block, whose inner buttons are skipped.
 * On a page with rows, everything the remote must reach goes in a row, the menu or a dialog.
 */

export type Direction = 'up' | 'down' | 'left' | 'right';

export const DIRECTIONS: Record<string, Direction | undefined> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};

export const FOCUSABLE = '[tabindex="0"]:not([disabled]), button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])';

const ROW = '[data-tv-row]';
const MENU = '[data-tv-menu]';
const OPEN_DIALOG = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';
const OPEN_DROPDOWN = '[role="menu"][data-state="open"], [role="listbox"][data-state="open"]';
const OUT_OF_REACH = '[hidden], [inert], [aria-hidden="true"]';

/** The card left in each row (and its place, if it goes away), and the row left for the menu. */
const lastCard = new WeakMap<Element, { el: HTMLElement; index: number }>();
let lastRow: Element | null = null;
/** Same for the menu, on a page without rows. */
let lastElement: HTMLElement | null = null;

const step = (direction: Direction) => (direction === 'right' || direction === 'down' ? 1 : -1);

function isReachable(el: HTMLElement): boolean {
  // Focusing a `display: none` element does nothing: the remote would be stuck in front of it.
  return !el.closest(OUT_OF_REACH) && (el.checkVisibility?.() ?? true);
}

function itemsOf(container: Element): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isReachable);
}

const rows = () => [...document.querySelectorAll(ROW)].filter((row) => itemsOf(row).length > 0);

function cardOf(row: Element | null | undefined): HTMLElement | null {
  if (!row?.isConnected) return null;
  const items = itemsOf(row);
  const last = lastCard.get(row);
  if (last && items.includes(last.el)) return last.el;
  return items[Math.min(Math.max(last?.index ?? 0, 0), items.length - 1)] ?? null;
}

/** Keep track of the focus, however it got there. */
export function rememberCard(el: HTMLElement): void {
  const row = el.closest?.(ROW);
  if (!row) {
    if (isInPage(el) && !el.closest(OPEN_DIALOG)) lastElement = el;
    return;
  }
  // Hidden cards count: a closing dialog gives the focus back while the page is still `aria-hidden`.
  lastCard.set(row, { el, index: [...row.querySelectorAll(FOCUSABLE)].indexOf(el) });
  lastRow = row;
}

/** The card to focus on this page when nothing has the focus: the last one used, else the first. */
export function currentCard(): HTMLElement | null {
  return cardOf(lastRow) ?? cardOf(rows()[0]);
}

/** Dropdowns and selects move their own focus. */
export const isDropdownOpen = () => document.querySelector(OPEN_DROPDOWN) !== null;

/** A dialog, dropdown or select is open: Back closes it. */
export const isPopupOpen = () => isDropdownOpen() || document.querySelector(OPEN_DIALOG) !== null;

const topDialog = () => [...document.querySelectorAll(OPEN_DIALOG)].pop();

/** Where the focus must go after a dialog opened without taking it, or closed without giving it back; null if it is fine. */
export function strayFocusTarget(): HTMLElement | null {
  if (isDropdownOpen()) return null;
  const focused = document.activeElement;
  const dialog = topDialog();
  if (dialog) return dialog.contains(focused) ? null : itemsOf(dialog)[0] ?? null;
  return focused === document.body ? currentCard() ?? startElement() : null;
}

export const isInMenu = (el: Element | null) => Boolean(el?.closest(MENU));

/** Can be reached with the arrows on a page without rows. Buttons that only show under a mouse pointer cannot. */
export function isInPage(el: HTMLElement): boolean {
  return isReachable(el) && !isInMenu(el) && !el.parentElement?.closest('[data-tv-item]')
    && (el.checkVisibility?.({ opacityProperty: true }) ?? true);
}

/** First element of the page's main content, once it is there. */
export function startElement(): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)];
  return all.find((el) => el.closest('[data-tv-start]') && isInPage(el)) ?? null;
}

export function menuEntry(): HTMLElement | null {
  const menu = document.querySelector(MENU);
  const items = menu ? itemsOf(menu) : [];
  return items.find((el) => el.getAttribute('aria-current') === 'page') ?? items[0] ?? null;
}

/** Closest element of the next line up or down: a sheet can hold several buttons per line. */
function onNextLine(items: HTMLElement[], focused: Element, direction: Direction): HTMLElement | undefined {
  const from = focused.getBoundingClientRect();
  const ranked = items.flatMap((el) => {
    const r = el.getBoundingClientRect();
    const gap = direction === 'down' ? r.top - from.bottom : from.top - r.bottom;
    const past = direction === 'down' ? r.top > from.top : r.top < from.top;
    return past && gap >= 0 ? [{ el, gap, shift: Math.abs(r.left + r.width / 2 - from.left - from.width / 2) }] : [];
  });
  return ranked.sort((a, b) => a.gap - b.gap || a.shift - b.shift)[0]?.el;
}

function fromDialog(dialog: Element, focused: Element | null, direction: Direction): HTMLElement | null {
  const items = itemsOf(dialog);
  const index = items.indexOf(focused as HTMLElement);
  if (index < 0) return items[0] ?? null;
  const vertical = direction === 'up' || direction === 'down';
  return (vertical && onNextLine(items, items[index], direction)) || (items[index + step(direction)] ?? null);
}

function fromMenu(menu: Element, focused: Element, direction: Direction): HTMLElement | null | undefined {
  if (direction === 'left') return null;
  if (direction === 'right') {
    const last = lastElement?.isConnected && isInPage(lastElement) ? lastElement : null;
    // Nothing known on this page: undefined, the nearest element on the right takes it.
    return currentCard() ?? last ?? startElement() ?? undefined;
  }
  const items = itemsOf(menu);
  return items[items.indexOf(focused as HTMLElement) + step(direction)] ?? null;
}

function fromRow(row: Element, focused: Element, direction: Direction): HTMLElement | null {
  if (direction === 'up' || direction === 'down') {
    const all = rows();
    return cardOf(all[all.indexOf(row) + step(direction)]);
  }
  const items = itemsOf(row);
  const next = items[items.indexOf(focused as HTMLElement) + step(direction)] ?? null;
  return next ?? (direction === 'left' ? menuEntry() : null);
}

/** Next element to focus; null: stay put; undefined: this page has no TV structure here. */
export function tvTarget(focused: Element | null, direction: Direction): HTMLElement | null | undefined {
  const dialog = topDialog();
  if (dialog) return fromDialog(dialog, focused, direction);
  const menu = focused?.closest(MENU);
  if (menu) return fromMenu(menu, focused!, direction);
  const row = focused?.closest(ROW);
  if (row) return fromRow(row, focused!, direction);
  const card = currentCard();
  if (card || focused !== document.body) return card ?? undefined;
  // No rows (a page still loading, or not made for television yet) and nothing focused.
  const first = startElement() ?? itemsOf(document.body).find((el) => !isInMenu(el));
  return (direction === 'left' ? menuEntry() : first) ?? undefined;
}

/** Bring a card of a row to its resting place, and anything else just into view; no animation while a key is held. */
export function revealCard(el: HTMLElement, held = false): void {
  const still = held || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const place = el.closest(ROW) ? 'start' : 'nearest';
  el.scrollIntoView({ behavior: still ? 'instant' : 'smooth', block: place, inline: place });
}
