/**
 * Where the focus goes on a television, from the page's own structure:
 * - `data-tv-row`: cards or buttons side by side; up and down go to the next row;
 * - `data-tv-menu`: the side menu, on the left of every row;
 * - an open dialog keeps the focus.
 */

export type Direction = 'up' | 'down' | 'left' | 'right';

export const DIRECTIONS: Record<string, Direction | undefined> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};

export const FOCUSABLE = '[tabindex="0"]:not([disabled]), button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])';

const ROW = '[data-tv-row]';
const MENU = '[data-tv-menu]';
const OPEN_DIALOG = '[role="dialog"][data-state="open"]';
const OUT_OF_REACH = '[hidden], [inert], [aria-hidden="true"]';

/** The card left in each row, and the row left for the menu. */
const lastCard = new WeakMap<Element, HTMLElement>();
let lastRow: Element | null = null;

const step = (direction: Direction) => (direction === 'right' || direction === 'down' ? 1 : -1);

function itemsOf(container: Element): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest(OUT_OF_REACH));
}

const rows = () => [...document.querySelectorAll(ROW)].filter((row) => itemsOf(row).length > 0);

function cardOf(row: Element | null | undefined): HTMLElement | null {
  if (!row?.isConnected) return null;
  const items = itemsOf(row);
  const last = lastCard.get(row);
  return last && items.includes(last) ? last : items[0] ?? null;
}

/** Keep track of the focus, however it got there. */
export function rememberCard(el: HTMLElement): void {
  const row = el.closest?.(ROW);
  if (!row) return;
  lastCard.set(row, el);
  lastRow = row;
}

/** The card to focus on this page when nothing has the focus: the last one used, else the first. */
export function currentCard(): HTMLElement | null {
  return cardOf(lastRow) ?? cardOf(rows()[0]);
}

function menuEntry(): HTMLElement | null {
  const menu = document.querySelector(MENU);
  if (!menu) return null;
  return menu.querySelector<HTMLElement>('[aria-current="page"]') ?? itemsOf(menu)[0] ?? null;
}

function fromDialog(dialog: Element, focused: Element | null, direction: Direction): HTMLElement | null {
  const items = itemsOf(dialog);
  const index = items.indexOf(focused as HTMLElement);
  return index < 0 ? items[0] ?? null : items[index + step(direction)] ?? null;
}

function fromMenu(menu: Element, focused: Element, direction: Direction): HTMLElement | null | undefined {
  if (direction === 'left') return null;
  // No rows on this page: undefined, the nearest element on the right takes it.
  if (direction === 'right') return currentCard() ?? undefined;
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
  const dialog = [...document.querySelectorAll(OPEN_DIALOG)].pop();
  if (dialog) return fromDialog(dialog, focused, direction);
  const menu = focused?.closest(MENU);
  if (menu) return fromMenu(menu, focused!, direction);
  const row = focused?.closest(ROW);
  if (row) return fromRow(row, focused!, direction);
  return currentCard() ?? undefined;
}

/** Bring a card to its resting place (its scroll margins); no animation while a key is held. */
export function revealCard(el: HTMLElement, held = false): void {
  const still = held || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: still ? 'instant' : 'smooth', block: 'start', inline: 'start' });
}
