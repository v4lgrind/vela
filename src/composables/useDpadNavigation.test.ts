import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDpadNavigation } from './useDpadNavigation';

const platform = vi.hoisted(() => ({ isTv: true }));
vi.mock('./usePlatform', () => ({ usePlatform: () => platform }));

const PAGE = `
  <nav data-tv-menu><a href="#s" id="search">s</a><a href="#h" id="home" aria-current="page">h</a></nav>
  <div data-tv-row><button id="a1">1</button><button id="a2">2</button><button id="a3">3</button></div>
  <div data-tv-row id="empty"></div>
  <div data-tv-row><button id="b1">1</button><button id="b2">2</button></div>`;

const BUTTONS = '<button id="left">l</button><button id="right">r</button>';
/** jsdom has no layout: put the two buttons side by side. */
function layOut() {
  ['left', 'right'].forEach((id, i) => {
    const el = document.getElementById(id)!;
    Object.defineProperty(el, 'offsetParent', { value: document.body });
    el.getBoundingClientRect = () => new DOMRect(i * 100, 0, 50, 50);
  });
}

let wrapper: VueWrapper;
const scroll = vi.fn();

function open(template: string) {
  wrapper = mount({ template: `<div>${template}</div>`, setup: () => useDpadNavigation() }, { attachTo: document.body });
}
/** jsdom has no layout: [x, y, width, height] of each element. */
function layout(boxes: Record<string, [number, number, number, number]>) {
  for (const [id, box] of Object.entries(boxes)) document.getElementById(id)!.getBoundingClientRect = () => new DOMRect(...box);
}
const focus = (id: string) => document.getElementById(id)!.focus();
const focused = () => document.activeElement?.id;
const down = (key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  document.activeElement!.dispatchEvent(event);
  return event;
};
const up = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
function press(...keys: string[]) {
  for (const key of keys) { down(key); up(key); }
}

beforeEach(() => {
  platform.isTv = true;
  scroll.mockReset();
  Element.prototype.scrollIntoView = scroll;
});
afterEach(() => wrapper.unmount());

describe('remote navigation on a television', () => {
  it('moves inside a row and stops at its end', () => {
    open(PAGE);
    focus('a1');
    press('ArrowRight', 'ArrowRight', 'ArrowRight');
    expect(focused()).toBe('a3');
  });

  it('skips empty rows and comes back to the card left in each row', () => {
    open(PAGE);
    focus('a1');
    press('ArrowRight', 'ArrowRight', 'ArrowDown');
    expect(focused()).toBe('b1');
    press('ArrowRight', 'ArrowUp');
    expect(focused()).toBe('a3');
    press('ArrowDown');
    expect(focused()).toBe('b2');
  });

  it('opens the menu on the current page from the first card, and returns to that card', () => {
    open(PAGE);
    focus('b1');
    press('ArrowLeft');
    expect(focused()).toBe('home');
    press('ArrowUp');
    expect(focused()).toBe('search');
    press('ArrowRight');
    expect(focused()).toBe('b1');
  });

  it('focuses the first card when nothing has the focus', () => {
    open(PAGE);
    press('ArrowDown');
    expect(focused()).toBe('a1');
  });

  it('still opens the menu when the page has nothing to focus yet', () => {
    open('<nav data-tv-menu><a href="#h" id="home">h</a></nav>');
    press('ArrowLeft');
    expect(focused()).toBe('home');
  });

  it('keeps the focus inside an open dialog', () => {
    open(`${PAGE}<div role="dialog" data-state="open"><button id="d1">1</button><button id="d2">2</button></div>`);
    layout({ d1: [0, 0, 80, 40], d2: [0, 50, 80, 40] });
    focus('a1');
    press('ArrowDown');
    expect(focused()).toBe('d1');
    press('ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowLeft');
    expect(focused()).toBe('d2');
    press('ArrowUp', 'ArrowUp');
    expect(focused()).toBe('d1');
  });

  it('leaves a text field up and down, and keeps left and right for the caret until the end of the text', () => {
    open(`<nav data-tv-menu><a href="#h" id="home">h</a></nav>
      <div data-tv-row><input id="field" value="ab"></div><div data-tv-row><button id="next">n</button></div>`);
    focus('field');
    const field = document.getElementById('field') as HTMLInputElement;
    field.setSelectionRange(1, 1);
    expect(down('ArrowLeft').defaultPrevented).toBe(false);
    up('ArrowLeft');
    expect(focused()).toBe('field');
    field.setSelectionRange(0, 0);
    press('ArrowLeft');
    expect(focused()).toBe('home');
    focus('field');
    press('ArrowDown');
    expect(focused()).toBe('next');
  });

  it('scrolls smoothly, but jumps while the key is held', () => {
    open(PAGE);
    focus('a1');
    down('ArrowRight');
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }));
    down('ArrowRight');
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'instant' }));
    up('ArrowRight');
    press('ArrowLeft');
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }));
  });

  it('forgets a held key when the window loses the focus', () => {
    open(PAGE);
    focus('a1');
    down('ArrowRight');
    window.dispatchEvent(new Event('blur'));
    down('ArrowRight');
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }));
  });

  it('skips cards that are not displayed', () => {
    open(PAGE);
    document.getElementById('a2')!.checkVisibility = () => false;
    focus('a1');
    press('ArrowRight');
    expect(focused()).toBe('a3');
  });

  it('leaves the arrows to an open dropdown menu', () => {
    open(`${PAGE}<div role="menu" data-state="open"><div role="menuitem" tabindex="-1" id="m1">1</div></div>`);
    focus('m1');
    expect(down('ArrowDown').defaultPrevented).toBe(false);
    expect(focused()).toBe('m1');
  });

  it('goes to the nearest element on a page without rows', () => {
    open(BUTTONS);
    layOut();
    focus('left');
    press('ArrowRight');
    expect(focused()).toBe('right');
  });

  it('enters a page without rows when nothing has the focus', () => {
    open(`<nav data-tv-menu><a href="#h" id="home">h</a></nav>${BUTTONS}`);
    press('ArrowDown');
    expect(focused()).toBe('left');
  });

  it('presses a button once while OK is held', () => {
    open(PAGE);
    focus('a1');
    expect(down('Enter').defaultPrevented).toBe(false);
    expect(down('Enter').defaultPrevented).toBe(true);
    up('Enter');
    expect(down('Enter').defaultPrevented).toBe(false);
  });
});

describe('a page without rows on a television', () => {
  /** jsdom has no layout: [x, y, width, height] of each element, as on the library page. */
  const BOXES: Record<string, [number, number, number, number]> = {
    // The menu is open while it has the focus: it covers the start of the page.
    search: [12, 102, 204, 46], home: [12, 154, 204, 46],
    filter: [96, 57, 120, 40], play: [120, 250, 28, 28], film1: [96, 120, 150, 225], film2: [262, 120, 150, 225],
    film3: [96, 390, 150, 225], letter: [420, 360, 30, 20], film4: [262, 390, 150, 225],
  };
  beforeEach(() => {
    open(`<nav data-tv-menu><a href="#s" id="search">s</a><a href="#h" id="home" aria-current="page">h</a></nav>
      ${Object.keys(BOXES).slice(2).map((id) => `<button id="${id}">${id}</button>`).join('')}`);
    for (const [id, box] of Object.entries(BOXES)) {
      const el = document.getElementById(id)!;
      Object.defineProperty(el, 'offsetParent', { value: document.body });
      el.getBoundingClientRect = () => new DOMRect(...box);
      // The play button only shows under a mouse pointer.
      el.checkVisibility = (options) => id !== 'play' || !options?.opacityProperty;
    }
  });

  it('goes down to the posters, never to the menu or to an invisible button', () => {
    focus('filter');
    press('ArrowDown');
    expect(focused()).toBe('film1');
    press('ArrowUp');
    expect(focused()).toBe('filter');
  });

  it('enters the page by its main content, and skips the buttons inside a card', () => {
    document.getElementById('film2')!.setAttribute('data-tv-start', '');
    const inner = document.getElementById('film1')!;
    inner.outerHTML = '<div id="card" tabindex="0" data-tv-item></div>';
    const card = document.getElementById('card')!;
    card.append(document.getElementById('letter')!);
    Object.defineProperty(card, 'offsetParent', { value: document.body });
    card.getBoundingClientRect = () => new DOMRect(...BOXES.film1);
    document.getElementById('letter')!.getBoundingClientRect = () => new DOMRect(110, 125, 30, 20);
    press('ArrowDown');
    expect(focused()).toBe('film2');
    focus('filter');
    press('ArrowDown');
    expect(focused()).toBe('card');
  });

  it('leaves a text field with down', () => {
    const filter = document.getElementById('filter')!;
    filter.outerHTML = '<input id="field">';
    const field = document.getElementById('field')!;
    field.getBoundingClientRect = () => new DOMRect(...BOXES.filter);
    focus('field');
    press('ArrowRight');
    expect(focused()).toBe('field');
    press('ArrowDown');
    expect(focused()).toBe('film1');
  });

  it('opens the menu with left, from the first column only', () => {
    focus('film4');
    press('ArrowLeft');
    expect(focused()).toBe('film3');
    press('ArrowLeft');
    expect(focused()).toBe('home');
    // Back to where the menu was opened from.
    press('ArrowRight');
    expect(focused()).toBe('film3');
  });

  it('stops at the next line, even when it has nothing in the same column', () => {
    focus('film2');
    press('ArrowDown');
    expect(focused()).toBe('letter');
  });
});

describe('a list that scrolls on a television', () => {
  /** The list is scrolled by one line: `c1` is behind the header, the letters float on the right. */
  const LIST = `<nav data-tv-menu><a href="#h" id="home">h</a></nav><button id="tab">t</button>
    <div id="list" style="overflow-y: auto">${['a1', 'a2', 'b1', 'b2', 'c1', 'c2'].map((id) => `<button id="${id}">${id}</button>`).join('')}</div>
    <div id="letters" style="position: fixed"><button id="A">A</button><button id="B">B</button></div>`;
  beforeEach(() => {
    open(LIST);
    const list = document.getElementById('list')!;
    Object.defineProperties(list, { scrollHeight: { value: 900 }, clientHeight: { value: 400 } });
    layout({
      tab: [0, 0, 80, 40], list: [0, 50, 300, 400],
      a1: [0, -170, 100, 100], a2: [110, -170, 100, 100], b1: [0, -60, 100, 100], b2: [110, -60, 100, 100],
      c1: [0, 50, 100, 100], c2: [110, 50, 100, 100], letters: [320, 40, 30, 160], A: [320, 40, 30, 80], B: [320, 120, 30, 80],
    });
  });

  it('goes back up line by line, and leaves the list from its first line only', () => {
    focus('c2');
    press('ArrowUp');
    expect(focused()).toBe('b2');
    press('ArrowUp');
    expect(focused()).toBe('a2');
  });

  it('enters the list by what it shows, never by what is behind the header', () => {
    focus('tab');
    press('ArrowRight');
    expect(focused()).toBe('tab');
    press('ArrowDown');
    expect(focused()).toBe('c1');
  });

  it('goes to the letters with right, stays in them, and comes back to the same card', () => {
    focus('c2');
    press('ArrowRight');
    expect(focused()).toBe('A');
    press('ArrowUp');
    expect(focused()).toBe('A');
    press('ArrowDown');
    expect(focused()).toBe('B');
    press('ArrowLeft');
    expect(focused()).toBe('c2');
    // A letter reloads the list: the card is gone, its first one takes over.
    press('ArrowRight');
    document.getElementById('c2')!.remove();
    document.getElementById('list')!.setAttribute('data-tv-start', '');
    press('ArrowLeft');
    expect(focused()).toBe('a1');
  });

  it('leaves the list from its first line', () => {
    layout({ a1: [0, 50, 100, 100], a2: [110, 50, 100, 100], b1: [0, 160, 100, 100], b2: [110, 160, 100, 100], c1: [0, 270, 100, 100], c2: [110, 270, 100, 100] });
    focus('b2');
    press('ArrowUp', 'ArrowUp');
    expect(focused()).toBe('tab');
  });

  it('starts again from what the list shows after the mouse wheel, not from its header', () => {
    focus('a1');
    window.dispatchEvent(new Event('wheel'));
    press('ArrowUp');
    expect(focused()).toBe('c1');
    window.dispatchEvent(new Event('wheel'));
    press('ArrowRight');
    expect(focused()).toBe('c2');
  });

  it('counts an element cut by its list as off screen after the mouse wheel', () => {
    layout({ b1: [0, 10, 100, 100], b2: [110, 10, 100, 100] });
    focus('b1');
    window.dispatchEvent(new Event('wheel'));
    press('ArrowDown');
    expect(focused()).toBe('c1');
  });

  it('comes back to the last element when a click on nothing took the focus', () => {
    document.getElementById('list')!.setAttribute('data-tv-start', '');
    focus('c2');
    document.getElementById('c2')!.blur();
    press('ArrowDown');
    expect(focused()).toBe('c2');
  });

  it('opens the menu from the letters when the list is empty', () => {
    const list = document.getElementById('list')!;
    list.setAttribute('data-tv-start', '');
    list.replaceChildren(document.getElementById('letters')!);
    document.getElementById('tab')!.remove();
    focus('B');
    press('ArrowLeft');
    expect(focused()).toBe('home');
  });

  it('keeps the arrows away from tabs and toggle groups, which would move once more', () => {
    const onKey = vi.fn();
    document.getElementById('c1')!.addEventListener('keydown', onKey);
    focus('c1');
    press('ArrowRight');
    expect(focused()).toBe('c2');
    expect(onKey).not.toHaveBeenCalled();
  });
});

describe('tabs and filters on a television', () => {
  it('are entered by the active one, then left and right go to the others', () => {
    open(`<button id="card">c</button><div role="radiogroup"><button id="all" data-state="off">a</button>
      <button id="films" data-state="on">f</button><button id="shows" data-state="off">s</button></div>`);
    layout({ all: [0, 0, 50, 40], films: [60, 0, 50, 40], shows: [120, 0, 50, 40], card: [120, 60, 50, 100] });
    focus('card');
    press('ArrowUp');
    expect(focused()).toBe('films');
    press('ArrowRight');
    expect(focused()).toBe('shows');
  });

  it('so is a switch made of two buttons, but not a group of separate ones', () => {
    open(`<button id="sort">s</button><div role="group"><button id="grid" aria-pressed="false">g</button><button id="list" aria-pressed="true">l</button></div>
      <button id="card">c</button><div><button id="saved" aria-pressed="false">d</button><button id="unseen" aria-pressed="true">u</button></div>`);
    layout({ sort: [0, 0, 50, 40], grid: [60, 0, 50, 40], list: [120, 0, 50, 40], card: [60, 60, 50, 40], saved: [60, 120, 50, 40], unseen: [120, 120, 50, 40] });
    focus('sort');
    press('ArrowRight');
    expect(focused()).toBe('list');
    press('ArrowLeft');
    expect(focused()).toBe('grid');
    focus('card');
    press('ArrowDown');
    expect(focused()).toBe('saved');
  });
});

describe('text that scrolls on a television', () => {
  it('scrolls with up and down before leaving it', () => {
    open('<button id="top">t</button><div id="log" tabindex="0" style="overflow-y: auto"></div>');
    layout({ top: [0, 0, 100, 40], log: [0, 50, 300, 200] });
    const log = document.getElementById('log')!;
    Object.defineProperties(log, { scrollHeight: { value: 300 }, clientHeight: { value: 200 } });
    log.scrollBy = vi.fn(({ top }: ScrollToOptions) => { log.scrollTop = Math.min(Math.max(log.scrollTop + top!, 0), 100); }) as typeof log.scrollBy;
    focus('log');
    press('ArrowDown');
    expect(log.scrollTop).toBe(100);
    press('ArrowUp');
    expect([log.scrollTop, focused()]).toEqual([0, 'log']);
    press('ArrowUp');
    expect(focused()).toBe('top');
  });

  it('opens a tall dialog on what it shows, not on its last button', async () => {
    open('');
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" data-state="open" id="dialog"><button id="bottom">b</button><button id="close">x</button></div>');
    layout({ bottom: [0, 2000, 100, 40], close: [200, 10, 20, 20] });
    focus('bottom');
    await new Promise((resolve) => { setTimeout(resolve, 10); });
    expect(focused()).toBe('close');
    // Nothing on screen: bring the focused button into view.
    document.getElementById('dialog')!.remove();
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" data-state="open" id="dialog"><button id="only">o</button></div>');
    layout({ only: [0, 2000, 100, 40] });
    focus('only');
    scroll.mockReset();
    await new Promise((resolve) => { setTimeout(resolve, 10); });
    expect(scroll).toHaveBeenCalled();
    document.getElementById('dialog')!.remove();
  });
});

describe('a list that scrolls inside a dialog', () => {
  it('goes through the list, and out of it on both sides', () => {
    open(`<div role="dialog" data-state="open" id="dialog" style="position: fixed"><button id="quality"></button>
      <div id="tracks" style="overflow-y: auto"><button id="t1"></button><button id="t2"></button><button id="t3"></button></div><button id="ok"></button></div>`);
    Object.defineProperties(document.getElementById('tracks')!, { scrollHeight: { value: 150 }, clientHeight: { value: 100 } });
    layout({
      dialog: [0, 0, 300, 300], quality: [0, 0, 300, 40], tracks: [0, 50, 300, 100],
      t1: [0, 50, 300, 50], t2: [0, 100, 300, 50], t3: [0, 150, 300, 50], ok: [0, 160, 300, 40],
    });
    focus('quality');
    const path = ['ArrowDown', 'ArrowDown', 'ArrowDown'].map((key) => { press(key); return focused(); });
    expect(path).toEqual(['t1', 't2', 't3']);
    // The list is now scrolled to its end.
    layout({ t1: [0, 0, 300, 50], t2: [0, 50, 300, 50], t3: [0, 100, 300, 50] });
    // The dialog scrolls too: its button is below what it shows.
    layout({ dialog: [0, 0, 300, 155] });
    Object.defineProperties(document.getElementById('dialog')!, { scrollHeight: { value: 200 }, clientHeight: { value: 155 } });
    document.getElementById('dialog')!.style.overflowY = 'auto';
    const back = ['ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp'].map((key) => { press(key); return focused(); });
    expect(back).toEqual(['ok', 't3', 't2', 't1']);
    layout({ t1: [0, 50, 300, 50], t2: [0, 100, 300, 50], t3: [0, 150, 300, 50] });
    press('ArrowUp');
    expect(focused()).toBe('quality');
  });
});

describe('OK on a card', () => {
  const CARD = '<div data-tv-row><button id="card" data-tv-card>c</button><button id="plain">p</button></div>';
  const click = vi.fn();
  const hold = vi.fn();
  function openCard() {
    click.mockReset();
    hold.mockReset();
    open(CARD);
    const card = document.getElementById('card')!;
    card.addEventListener('click', click);
    card.addEventListener('tv-hold', hold);
    card.focus();
  }

  it('is a click when released, not when pressed', () => {
    openCard();
    expect(down('Enter').defaultPrevented).toBe(true);
    expect(click).not.toHaveBeenCalled();
    up('Enter');
    expect(click).toHaveBeenCalledOnce();
    expect(hold).not.toHaveBeenCalled();
  });

  it('held: asks for the actions once, and is not a click', () => {
    openCard();
    down('Enter'); down('Enter'); down('Enter');
    up('Enter');
    expect(hold).toHaveBeenCalledOnce();
    expect(click).not.toHaveBeenCalled();
    press('Enter');
    expect(click).toHaveBeenCalledOnce();
  });

  it('still counts when an arrow pressed before is released in between', () => {
    openCard();
    down('ArrowUp'); down('Enter');
    up('ArrowUp'); up('Enter');
    expect(click).toHaveBeenCalledOnce();
  });

  it('is dropped when the focus moved away before the release', () => {
    openCard();
    down('Enter');
    focus('plain');
    up('Enter');
    expect(click).not.toHaveBeenCalled();
  });

  it('goes to the neighbour when the card in use disappears', () => {
    open(PAGE);
    // An open dialog hides the page: the focus comes back while it is closing.
    wrapper.element.setAttribute('aria-hidden', 'true');
    focus('a2');
    wrapper.element.removeAttribute('aria-hidden');
    document.getElementById('a2')!.remove();
    press('ArrowRight');
    expect(focused()).toBe('a3');
  });
});

describe('a dialog that does not take the focus itself', () => {
  const DIALOG = '<div role="dialog" data-state="open" id="dialog"><button id="yes">y</button></div>';
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 10); });

  it('gets it when nothing has it, and leaves it to the cards when it closes', async () => {
    open(PAGE);
    document.body.insertAdjacentHTML('beforeend', DIALOG);
    await settle();
    expect(focused()).toBe('yes');
    document.getElementById('dialog')!.remove();
    await settle();
    expect(focused()).toBe('a1');
  });

  it('takes it from a card, then gives it back', async () => {
    open(PAGE);
    focus('a2');
    document.body.insertAdjacentHTML('beforeend', DIALOG);
    await settle();
    expect(focused()).toBe('yes');
    document.getElementById('dialog')!.remove();
    await settle();
    expect(focused()).toBe('a2');
  });

  it('finds the focus again when the button that had it is replaced or disabled', async () => {
    open(PAGE);
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" data-state="open" id="dialog" tabindex="-1"><div><button id="update">u</button></div><button id="later">l</button></div>');
    const dialog = document.getElementById('dialog')!;
    focus('update');
    await settle();
    // The dialog library then focuses the dialog itself: nothing is selected on screen.
    document.getElementById('update')!.outerHTML = '<button id="cancel">c</button>';
    dialog.focus();
    await settle();
    expect(focused()).toBe('cancel');
    // A disabled button keeps the focus until the browser draws the page.
    (document.getElementById('cancel') as HTMLButtonElement).disabled = true;
    await settle();
    expect(focused()).toBe('later');
    dialog.remove();
  });

  it('goes line by line with up and down in a sheet of wrapped buttons', () => {
    const BOXES = {
      name: [0, 0, 80, 40], date: [100, 0, 80, 40], random: [0, 50, 80, 40], asc: [0, 100, 80, 40], desc: [100, 100, 80, 40],
    } satisfies Parameters<typeof layout>[0];
    open(`<div role="dialog" data-state="open">${Object.keys(BOXES).map((id) => `<button id="${id}"></button>`).join('')}</div>`);
    layout(BOXES);
    const from = (id: string, key: string) => {
      focus(id);
      press(key);
      return focused();
    };
    expect(from('name', 'ArrowRight')).toBe('date');
    expect(from('name', 'ArrowDown')).toBe('random');
    expect(from('random', 'ArrowDown')).toBe('asc');
    expect(from('date', 'ArrowRight')).toBe('date');
    expect(from('date', 'ArrowDown')).toBe('random');
    expect(from('desc', 'ArrowUp')).toBe('random');
    expect(from('random', 'ArrowUp')).toBe('name');
  });

  it('leaves it where it is inside the dialog, or in a dropdown opened from it', async () => {
    open(PAGE);
    document.body.insertAdjacentHTML('beforeend', DIALOG.replace('</div>', '<button id="no">n</button></div>'));
    focus('no');
    await settle();
    expect(focused()).toBe('no');
    document.body.insertAdjacentHTML('beforeend', '<div role="menu" data-state="open" id="menu"><button id="entry">e</button></div>');
    focus('entry');
    await settle();
    expect(focused()).toBe('entry');
    document.getElementById('menu')!.remove();
    document.getElementById('dialog')!.remove();
  });
});

describe('arrow keys elsewhere', () => {
  it('go to the nearest element, as before', () => {
    platform.isTv = false;
    open(BUTTONS);
    layOut();
    focus('left');
    press('ArrowRight');
    expect(focused()).toBe('right');
  });

  it('ignore the television rows', () => {
    platform.isTv = false;
    open(PAGE);
    focus('b1');
    press('ArrowLeft');
    expect(focused()).toBe('b1');
  });
});

describe('a time grid on a television', () => {
  it('is entered by what is on air, not by the programme under the tab', () => {
    open(`<button id="tab">t</button><div id="grid" data-tv-grid style="scroll-padding-left: 170px">
      ${['past', 'onAir', 'later', 'below'].map((id) => `<button id="${id}">${id}</button>`).join('')}</div>`);
    layout({
      tab: [500, 0, 80, 40], grid: [0, 50, 900, 400],
      // `past` is entirely behind the channel names, `onAir` starts behind them.
      past: [20, 60, 140, 60], onAir: [165, 60, 200, 60], later: [370, 60, 300, 60], below: [370, 130, 300, 60],
    });
    focus('tab');
    press('ArrowDown');
    expect(focused()).toBe('onAir');
    // Inside the grid, the layout decides again.
    press('ArrowRight', 'ArrowDown');
    expect(focused()).toBe('below');
  });

  it('stays at the hours shown when it leaves a block that started long before', () => {
    open(`<div id="grid" data-tv-grid style="scroll-padding-left: 170px">
      ${['night', 'early', 'shown', 'after'].map((id) => `<button id="${id}">${id}</button>`).join('')}</div>`);
    layout({ grid: [0, 50, 900, 400], night: [-3000, 60, 3600, 60], early: [-3000, 130, 200, 60], shown: [100, 130, 300, 60], after: [410, 130, 300, 60] });
    focus('night');
    press('ArrowDown');
    expect(focused()).toBe('shown');
  });
});
