/**
 * Where the focus goes on a television, from the page's own structure:
 * - `data-tv-row`: cards or buttons side by side; up and down go to the next row;
 * - `data-tv-menu`: the side menu, on the left of every row;
 * - an open dialog keeps the focus;
 * - `data-tv-start`: the content the focus starts on; without it, the first row;
 * - `data-tv-current`: the card a row is entered by the first time, instead of its first one;
 * - `data-tv-grid`: lines side by side in time, entered by the first element they show;
 * - `data-tv-item`: a focusable block, whose inner buttons are skipped.
 * On a page with rows, everything the remote must reach goes in a row, the menu or a dialog.
 * Elsewhere the layout decides (`nearest`): left and right stay on the line, up and down go line by line.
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
/** Same for the menu and the fixed A–Z index, on a page without rows. */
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
  const current = items.find((el) => el.matches('[data-tv-current]'));
  return current ?? items[Math.min(Math.max(last?.index ?? 0, 0), items.length - 1)] ?? null;
}

/** Keep track of the focus, however it got there. */
export function rememberCard(el: HTMLElement): void {
  const row = el.closest?.(ROW);
  if (!row) {
    if (isInPage(el) && !isStopgap(el) && !el.closest(OPEN_DIALOG) && !layerOf(el)) lastElement = el;
    return;
  }
  // Hidden cards count: a closing dialog gives the focus back while the page is still `aria-hidden`.
  lastCard.set(row, { el, index: [...row.querySelectorAll(FOCUSABLE)].indexOf(el) });
  lastRow = row;
}

/** The card to focus on this page when nothing has the focus: the last one used, else the one to start on. */
export function currentCard(): HTMLElement | null {
  const all = rows();
  return cardOf(lastRow) ?? cardOf(all.find((row) => row.closest('[data-tv-start]')) ?? all[0]);
}

/** Dropdowns and selects move their own focus. */
export const isDropdownOpen = () => document.querySelector(OPEN_DROPDOWN) !== null;

/** A dialog, dropdown or select is open: Back closes it. */
export const isPopupOpen = () => isDropdownOpen() || isDialogOpen();

export const isDialogOpen = () => document.querySelector(OPEN_DIALOG) !== null;
const topDialog = () => [...document.querySelectorAll(OPEN_DIALOG)].pop();

/** A dialog taller than the screen takes the focus on its first button, maybe far below: start with one it shows. */
export function openedDialogTarget(): HTMLElement | null {
  const dialog = topDialog();
  const focused = document.activeElement;
  if (!dialog || isDropdownOpen() || !dialog.contains(focused) || focused === dialog || isOnScreen(focused!)) return null;
  return itemsOf(dialog).find(isOnScreen) ?? focused as HTMLElement;
}

const prefersStill = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Text that scrolls and has the focus: up and down read it first. False at its end. */
export function scrollFocused(focused: Element | null, direction: Direction): boolean {
  if (!focused || direction === 'left' || direction === 'right' || focused.scrollHeight <= focused.clientHeight + 4) return false;
  if (!/auto|scroll/.test(getComputedStyle(focused).overflowY)) return false;
  const left = direction === 'up' ? focused.scrollTop : focused.scrollHeight - focused.clientHeight - focused.scrollTop;
  if (left < 1) return false;
  focused.scrollBy({ top: step(direction) * focused.clientHeight * 0.7, behavior: prefersStill() ? 'instant' : 'smooth' });
  return true;
}

/** Where the focus must go after a dialog opened without taking it, or closed without giving it back; null if it is fine. */
export function strayFocusTarget(): HTMLElement | null {
  if (isDropdownOpen()) return null;
  const focused = document.activeElement;
  const dialog = topDialog();
  // The dialog itself having the focus is the same as nothing: no button shows it.
  if (dialog) return focused !== dialog && dialog.contains(focused) && !focused?.matches(':disabled') ? null : itemsOf(dialog)[0] ?? null;
  return focused === document.body ? currentCard() ?? lastPlace() ?? startElement() : null;
}

/** Reka makes the block around tabs and toggles focusable too: its buttons are enough. */
const isGroup = (el: Element) => el.querySelector('[data-reka-collection-item]') !== null;

export const isInMenu = (el: Element | null) => Boolean(el?.closest(MENU));
export const isInDialog = (el: Element | null) => Boolean(el?.closest('[role="dialog"], [role="alertdialog"]'));

/** Can be reached with the arrows on a page without rows. Buttons that only show under a mouse pointer cannot. */
export function isInPage(el: HTMLElement): boolean {
  return isReachable(el) && !isInMenu(el) && !isGroup(el) && !el.parentElement?.closest('[data-tv-item]')
    && (el.checkVisibility?.({ opacityProperty: true }) ?? true);
}

/** First element of the page's main content, once it is there. */
export function startElement(): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)];
  return all.find((el) => el.closest('[data-tv-start]') && isInPage(el) && !layerOf(el)) ?? null;
}

export function menuEntry(): HTMLElement | null {
  const menu = document.querySelector(MENU);
  const items = menu ? itemsOf(menu) : [];
  return items.find((el) => el.getAttribute('aria-current') === 'page') ?? items[0] ?? null;
}

/** The block that scrolls or stays put on its own around an element: null for the page itself. */
function zoneOf(el: Element, known = new Map<Element, Element | null>()): Element | null {
  const parent = el.parentElement;
  if (!parent || parent === document.body) return null;
  let zone = known.get(parent);
  if (zone === undefined) {
    const { position, overflowY } = getComputedStyle(parent);
    // A few pixels of overflow are a row of cards that scrolls sideways.
    const scrolls = /auto|scroll/.test(overflowY) && parent.scrollHeight > parent.clientHeight + 4;
    zone = position === 'fixed' || scrolls ? parent : zoneOf(parent, known);
    known.set(parent, zone);
  }
  return zone;
}

/** The fixed block an element is in (dialog, A–Z index), whatever scrolls inside it: null for the page. */
function layerOf(el: Element, known?: Map<Element, Element | null>): Element | null {
  let zone = zoneOf(el, known);
  while (zone && getComputedStyle(zone).position !== 'fixed') zone = zoneOf(zone, known);
  return zone;
}

/** Empty space between two elements along the direction, negative when `to` is not that way. */
function gapTo(from: DOMRect, to: DOMRect, direction: Direction): number {
  switch (direction) {
    case 'up': return from.top - to.bottom;
    case 'down': return to.top - from.bottom;
    case 'left': return from.left - to.right;
    case 'right': return to.left - from.right;
  }
}

interface Place { el: HTMLElement; box: DOMRect; gap: number; zone: Element | null }

const sameLine = (a: DOMRect, b: DOMRect) => b.top < a.bottom && b.bottom > a.top;
/** Sideways distance, 0 for elements above one another. */
const aside = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, 0);

/** On the closest line, the closest element sideways. */
function onClosestLine(places: Place[], from: DOMRect): HTMLElement | null {
  if (!places.length) return null;
  const line = places.reduce((best, place) => (place.gap < best.gap ? place : best)).box;
  const edge = (box: DOMRect) => Math.abs(box.left - from.left);
  return places.filter(({ box }) => sameLine(line, box))
    .sort((a, b) => aside(from, a.box) - aside(from, b.box) || edge(a.box) - edge(b.box))[0].el;
}

/** What a zone shows of an element: null when it is scrolled away. */
function shownBox(box: DOMRect, zone: Element): DOMRect | null {
  const view = zone.getBoundingClientRect();
  const top = Math.max(box.top, view.top);
  const height = Math.min(box.bottom, view.bottom) - top;
  return height > 0 ? new DOMRect(box.left, top, box.width, height) : null;
}

/**
 * Next element of the layout, null at the end. Left and right never change line. Up and down stay in the same
 * layer, and go through the focused element's own zone first (with the lists inside it): what floats over a list,
 * or stays above it, is not between two of its lines.
 */
function neighbour(items: HTMLElement[], focused: Element, direction: Direction): HTMLElement | null {
  const from = focused.getBoundingClientRect();
  const known = new Map<Element, Element | null>();
  const zone = zoneOf(focused, known);
  const places = items.flatMap((el): Place[] => {
    const own = zoneOf(el, known);
    const full = el.getBoundingClientRect();
    // What contains the focus can scroll to its other elements; another list only offers what it shows.
    const box = own && !own.contains(focused) ? shownBox(full, own) : full;
    if (el === focused || !box?.width || !box.height) return [];
    const gap = gapTo(from, box, direction);
    // Neighbours may overlap by a few pixels.
    return gap >= -4 ? [{ el, box, gap, zone: own }] : [];
  });
  if (direction === 'left' || direction === 'right') {
    const middle = (box: DOMRect) => Math.abs(box.top + box.height / 2 - from.top - from.height / 2);
    return places.filter(({ box }) => sameLine(from, box)).sort((a, b) => a.gap - b.gap || middle(a.box) - middle(b.box))[0]?.el ?? null;
  }
  const layer = layerOf(focused, known);
  const reachable = places.filter(({ el }) => layerOf(el, known) === layer);
  return onClosestLine(reachable.filter((place) => !zone || zone.contains(place.zone)), from) ?? onClosestLine(reachable, from);
}

/** Next element on a line of a grid, by what it shows: a long block can start hours before, under what stays put on the left (`scroll-padding`). */
function onGridLine(items: HTMLElement[], on: HTMLElement, grid: Element, focused: Element): HTMLElement {
  const line = on.getBoundingClientRect();
  const edge = grid.getBoundingClientRect().left + (Number.parseFloat(getComputedStyle(grid).scrollPaddingLeft) || 0);
  const shown = (box: DOMRect) => new DOMRect(Math.max(box.left, edge), box.top, box.right - Math.max(box.left, edge), box.height);
  const from = grid.contains(focused) ? shown(focused.getBoundingClientRect()) : new DOMRect(edge, 0, 0, 0);
  const places = items.map((el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ box }) => sameLine(line, box) && box.right > edge + 1).map(({ el, box }) => ({ el, box: shown(box) }));
  const apart = (box: DOMRect) => Math.abs(box.left - from.left);
  return places.sort((a, b) => aside(from, a.box) - aside(from, b.box) || apart(a.box) - apart(b.box))[0]?.el ?? on;
}

/** Tabs and filters are entered by the active one: the closest one could change what the page shows. */
function nearest(items: HTMLElement[], focused: Element, direction: Direction): HTMLElement | null {
  const next = neighbour(items, focused, direction);
  const grid = next?.closest('[data-tv-grid]');
  if (grid && (direction === 'up' || direction === 'down')) return onGridLine(items.filter((el) => grid.contains(el)), next!, grid, focused);
  const group = next?.closest('[role="radiogroup"], [role="tablist"], [role="group"]:has([aria-pressed="true"])');
  if (!group || group.contains(focused)) return next;
  return items.find((el) => group.contains(el) && el.matches('[data-state="on"], [data-state="active"], [aria-pressed="true"]')) ?? next;
}

function fromDialog(dialog: Element, focused: Element | null, direction: Direction): HTMLElement | null {
  const items = itemsOf(dialog);
  const index = items.indexOf(focused as HTMLElement);
  return index < 0 ? items[0] ?? null : nearest(items, items[index], direction);
}

const pageItems = () => [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isInPage);
const lastPlace = () => (lastElement?.isConnected && isInPage(lastElement) && !lastElement.matches(':disabled') ? lastElement : null);
export const firstInPage = () => pageItems()[0] ?? null;

/** Selected for want of better (page still loading, button disabled): gives way to the right element, until a key is pressed. */
let stopgap: HTMLElement | null = null;
/** A key was pressed: the stopgap is now the user's choice, to be found again like any other. */
export function clearStopgap(): void {
  const el = stopgap;
  stopgap = null;
  if (el && el === document.activeElement) el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
}
export const isStopgap = (el: Element | null) => el !== null && el === stopgap;
export function asStopgap(el: HTMLElement | null): HTMLElement | null {
  // Never leave a text field by itself: a screen keyboard types without key events.
  stopgap = el?.matches('input') ? null : el;
  return el;
}

const ANY_FOCUSABLE = '[tabindex="0"], button, a[href], input, select';
const labelOf = (el: Element) => (el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent ?? el.textContent ?? '').trim();
const isOwnedByPage = (el: Element) => !el.closest(`${MENU}, [role="dialog"], [role="alertdialog"], [role="menu"]`);

const sameLabel = (label: string) => [...document.querySelectorAll<HTMLElement>(ANY_FOCUSABLE)]
  .filter((el) => isOwnedByPage(el) && labelOf(el) === label);

/**
 * What finds an element again: itself, what took its place in its block, or the same key or label (`nth` of those that
 * read the same) in a page rendered anew.
 */
export interface PagePlace { el: WeakRef<Element>; block: WeakRef<Element>; rank: number; key?: string; label: string; nth: number }

export function placeOf(el: HTMLElement): PagePlace | null {
  const block = el.parentElement;
  if (!block || !isOwnedByPage(el)) return null;
  const key = el.closest<HTMLElement>('[data-focus-key]')?.dataset.focusKey;
  const label = key ? '' : labelOf(el);
  return {
    el: new WeakRef(el), block: new WeakRef(block), rank: [...block.querySelectorAll(ANY_FOCUSABLE)].indexOf(el),
    key, label, nth: label ? sameLabel(label).indexOf(el) : 0,
  };
}

export function elementAt({ el, block, rank, key, label, nth }: PagePlace): HTMLElement | null {
  const same = el.deref();
  if (same?.isConnected) return same as HTMLElement;
  if (key) return [...document.querySelectorAll<HTMLElement>('[data-focus-key]')].find((item) => item.dataset.focusKey === key) ?? null;
  const inBlock = block.deref();
  if (inBlock?.isConnected) return inBlock.querySelectorAll<HTMLElement>(ANY_FOCUSABLE)[rank] ?? null;
  if (!label) return null;
  const twins = sameLabel(label);
  return twins[nth] ?? twins[0] ?? null;
}

/** A long library holds thousands of elements: look at those around the focus first. */
function nearestInPage(focused: Element, direction: Direction): HTMLElement | null {
  const { top, bottom } = focused.getBoundingClientRect();
  const reach = window.innerHeight;
  const around = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
    const box = el.getBoundingClientRect();
    return box.bottom > top - reach && box.top < bottom + reach;
  });
  const found = nearest(around.filter(isInPage), focused, direction);
  // Left and right stay on the line: nothing more to find farther.
  return found || direction === 'left' || direction === 'right' ? found : nearest(pageItems(), focused, direction);
}

function fromPage(focused: Element, direction: Direction): HTMLElement | null {
  if (direction !== 'left') return nearestInPage(focused, direction);
  return (layerOf(focused) ? lastPlace() ?? startElement() : null) ?? nearestInPage(focused, direction) ?? menuEntry();
}

function fromMenu(menu: Element, focused: Element, direction: Direction): HTMLElement | null {
  if (direction === 'left') return null;
  if (direction === 'right') return currentCard() ?? lastPlace() ?? startElement() ?? asStopgap(firstInPage());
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

/** Entirely shown, by the window and by the list it is in. */
function isOnScreen(el: Element): boolean {
  const box = el.getBoundingClientRect();
  const zone = zoneOf(el);
  const inside = box.top >= 0 && box.bottom <= window.innerHeight && box.left >= 0 && box.right <= window.innerWidth;
  return inside && box.height > 0 && (!zone || shownBox(box, zone)?.height === box.height);
}

/** After a scroll without the arrows (mouse wheel): first element on screen, null when the focus still is. */
export function onScreenTarget(focused: Element | null): HTMLElement | null {
  if (!focused || topDialog() || isInMenu(focused) || isOnScreen(focused)) return null;
  const shown = pageItems().filter((el) => isOnScreen(el) && !layerOf(el));
  // A header that stays above the list is always on screen: the list first.
  return shown.find((el) => zoneOf(el) === zoneOf(focused)) ?? shown[0] ?? null;
}

/** Next element to focus; null: stay put. */
export function tvTarget(focused: Element | null, direction: Direction): HTMLElement | null {
  const dialog = topDialog();
  if (dialog) return fromDialog(dialog, focused, direction);
  const menu = focused?.closest(MENU);
  if (menu) return fromMenu(menu, focused!, direction);
  const row = focused?.closest(ROW);
  if (row) return fromRow(row, focused!, direction);
  const card = currentCard();
  if (card) return card;
  if (focused && focused !== document.body) return fromPage(focused, direction);
  // Nothing focused, on a page still loading or without rows.
  return direction === 'left' ? menuEntry() : lastPlace() ?? startElement() ?? pageItems()[0] ?? null;
}

/** Bring a card of a row to its resting place, and anything else just into view; no animation while a key is held. */
export function revealCard(el: HTMLElement, held = false): void {
  const still = held || prefersStill();
  const place = el.closest(ROW) ? 'start' : 'nearest';
  el.scrollIntoView({ behavior: still ? 'instant' : 'smooth', block: place, inline: place });
}
