import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { tvBack } from './tvBack';

const nav = { isHome: true, canGoBack: true, menuMoved: false, back: vi.fn(), goHome: vi.fn(), exit: vi.fn() };
const calls = () => [nav.back, nav.goHome, nav.exit].map((fn) => fn.mock.calls.length);

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '<nav data-tv-menu><a href="#" id="menu" aria-current="page">h</a></nav><div data-tv-row><button id="card">c</button></div>';
  document.getElementById('card')!.focus();
});
afterEach(() => { document.body.innerHTML = ''; });

describe('Back on the remote', () => {
  it('closes what is open first, like Escape', () => {
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" data-state="open"><button id="d">x</button></div>');
    const escape = vi.fn();
    document.addEventListener('keydown', escape, { once: true });
    tvBack(nav);
    expect(escape.mock.calls[0][0].key).toBe('Escape');
    expect(calls()).toEqual([0, 0, 0]);
  });

  it('goes to the previous page', () => {
    tvBack({ ...nav, isHome: false });
    expect(calls()).toEqual([1, 0, 0]);
  });

  it('closes the menu when it leaves a page from there', () => {
    document.getElementById('menu')!.focus();
    tvBack({ ...nav, isHome: false });
    expect(document.activeElement).toBe(document.body);
    expect(calls()).toEqual([1, 0, 0]);
  });

  it('goes home from a page opened directly', () => {
    tvBack({ ...nav, isHome: false, canGoBack: false });
    expect(calls()).toEqual([0, 1, 0]);
  });

  it('opens the menu on the home page, then quits', () => {
    tvBack(nav);
    expect(document.activeElement?.id).toBe('menu');
    expect(calls()).toEqual([0, 0, 0]);
    tvBack(nav);
    expect(calls()).toEqual([0, 0, 1]);
  });

  it('returns where the menu was opened when it moved to the home page, without quitting', () => {
    document.getElementById('menu')!.focus();
    tvBack({ ...nav, menuMoved: true });
    expect(document.activeElement).toBe(document.body);
    expect(calls()).toEqual([1, 0, 0]);
  });

  it('opens the menu on the home page once the menu that moved there is left', () => {
    tvBack({ ...nav, menuMoved: true });
    expect(document.activeElement?.id).toBe('menu');
    expect(calls()).toEqual([0, 0, 0]);
  });

  it('quits when there is no menu to open (sign-in)', () => {
    document.body.innerHTML = '';
    tvBack(nav);
    expect(calls()).toEqual([0, 0, 1]);
  });
});
