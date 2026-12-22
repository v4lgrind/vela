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

let wrapper: VueWrapper;
const scroll = vi.fn();

function open(template: string) {
  wrapper = mount({ template: `<div>${template}</div>`, setup: () => useDpadNavigation() }, { attachTo: document.body });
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

  it('keeps the focus inside an open dialog', () => {
    open(`${PAGE}<div role="dialog" data-state="open"><button id="d1">1</button><button id="d2">2</button></div>`);
    focus('a1');
    press('ArrowDown');
    expect(focused()).toBe('d1');
    press('ArrowDown', 'ArrowDown');
    expect(focused()).toBe('d2');
    press('ArrowLeft', 'ArrowLeft');
    expect(focused()).toBe('d1');
  });

  it('leaves a text field up and down, but keeps left and right for the caret', () => {
    open('<div data-tv-row><input id="field"></div><div data-tv-row><button id="next">n</button></div>');
    focus('field');
    expect(down('ArrowRight').defaultPrevented).toBe(false);
    up('ArrowRight');
    expect(focused()).toBe('field');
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

  it('presses a button once while OK is held', () => {
    open(PAGE);
    focus('a1');
    expect(down('Enter').defaultPrevented).toBe(false);
    expect(down('Enter').defaultPrevented).toBe(true);
    up('Enter');
    expect(down('Enter').defaultPrevented).toBe(false);
  });
});

describe('arrow keys elsewhere', () => {
  it('ignore the television rows', () => {
    platform.isTv = false;
    open(PAGE);
    focus('b1');
    press('ArrowLeft');
    expect(focused()).toBe('b1');
  });
});
