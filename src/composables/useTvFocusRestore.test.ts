import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, onMounted, ref } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';

import { tvTarget } from '@/utils/tvFocus';

import { useDpadNavigation } from './useDpadNavigation';
import { useTvFocusRestore } from './useTvFocusRestore';

vi.mock('./usePlatform', () => ({ usePlatform: () => ({ isTv: true }) }));

let wrapper: VueWrapper | null = null;
const focused = () => (document.activeElement as HTMLElement).dataset.focusKey;

/** Opens a page at a place in the history; `forward` is set by vue-router on a page returned to with Back. */
async function openPage(position: number, { back = false, keys = ['a', 'b', 'c'] } = {}) {
  wrapper?.unmount();
  window.history.replaceState({ position, forward: back ? '/next' : null }, '');
  const ready = ref(false);
  wrapper = mount({
    template: `<div data-tv-row v-if="ready"><button v-for="k in keys" :key="k" :data-focus-key="k">{{ k }}</button></div>`,
    setup: () => { useTvFocusRestore(ready); return { ready, keys }; },
  }, { attachTo: document.body });
  ready.value = true;
  await nextTick();
  await nextTick();
}
const focusKey = (key: string) => document.querySelector<HTMLElement>(`[data-focus-key="${key}"]`)!.focus();

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { wrapper?.unmount(); wrapper = null; });

describe('useTvFocusRestore', () => {
  it('focuses the first card of a page just opened', async () => {
    await openPage(1);
    expect(focused()).toBe('a');
  });

  it('returns to the same card after Back', async () => {
    await openPage(2);
    focusKey('b');
    await openPage(3);
    await openPage(2, { back: true });
    expect(focused()).toBe('b');
  });

  it('forgets the card when the page is opened again from elsewhere', async () => {
    await openPage(4);
    focusKey('c');
    await openPage(4);
    expect(focused()).toBe('a');
  });

  it('waits for the cards when the content is restored as the page mounts', async () => {
    wrapper?.unmount();
    window.history.replaceState({ position: 6, forward: null }, '');
    const ready = ref(false);
    wrapper = mount({
      template: '<div data-tv-row v-if="ready"><button data-focus-key="a">a</button></div>',
      setup: () => { onMounted(() => { ready.value = true; }); useTvFocusRestore(ready); return { ready }; },
    }, { attachTo: document.body });
    await nextTick();
    expect(focused()).toBe('a');
  });

  it('never takes the focus from the menu', async () => {
    document.body.insertAdjacentHTML('beforeend', '<nav data-tv-menu><a href="#" id="menu">m</a></nav>');
    document.getElementById('menu')!.focus();
    await openPage(7);
    expect(document.activeElement?.id).toBe('menu');
    document.querySelector('nav')!.remove();
  });

  it('goes from the menu to the card the page was left on, when the menu came back to it', async () => {
    await openPage(10);
    focusKey('c');
    document.body.insertAdjacentHTML('beforeend', '<nav data-tv-menu><a href="#" id="menu">m</a></nav>');
    const menu = document.getElementById('menu')!;
    menu.focus();
    await openPage(11);
    expect(tvTarget(menu, 'right')?.dataset.focusKey).toBe('a');
    await openPage(10, { back: true });
    expect(document.activeElement).toBe(menu);
    expect(tvTarget(menu, 'right')?.dataset.focusKey).toBe('c');
    document.querySelector('nav')!.remove();
  });

  it('finds the focus again when an update takes it away', async () => {
    wrapper?.unmount();
    window.history.replaceState({ position: 8, forward: null }, '');
    const keys = ref(['a', 'b', 'c']);
    const loading = ref(false);
    wrapper = mount({
      template: `<div v-if="loading">…</div><div v-else data-tv-row><button v-for="k in keys" :key="k" :data-focus-key="k">{{ k }}</button></div>`,
      setup: () => { useDpadNavigation(); useTvFocusRestore(ref(true)); return { keys, loading }; },
    }, { attachTo: document.body });
    await nextTick();
    focusKey('b');
    keys.value = ['a', 'c'];
    await nextTick();
    expect(focused()).toBe('c');
    loading.value = true;
    await nextTick();
    loading.value = false;
    await nextTick();
    expect(focused()).toBe('c');
  });

  it('falls back to the first card when the old one is gone', async () => {
    await openPage(5);
    focusKey('c');
    await openPage(5, { back: true, keys: ['a', 'b'] });
    expect(focused()).toBe('a');
  });

  describe('on a page without rows', () => {
    const page = `<div><button id="filter">f</button>
      <div v-if="ready" data-tv-start><button v-for="k in ['one', 'two']" :key="k" :id="k" :data-focus-key="k">{{ k }}</button></div></div>`;
    const id = () => document.activeElement?.id;

    it('starts on the main content once it is there, unless something is used meanwhile', async () => {
      wrapper?.unmount();
      window.history.replaceState({ position: 9, forward: null }, '');
      const ready = ref(false);
      wrapper = mount({ template: page, setup: () => { useTvFocusRestore(ready); return { ready }; } }, { attachTo: document.body });
      await nextTick();
      expect(document.activeElement).toBe(document.body);
      ready.value = true;
      await nextTick();
      expect(id()).toBe('one');
      // Brought into view, without moving what is already visible.
      expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith(expect.objectContaining({ block: 'nearest' }));
      ready.value = false;
      document.getElementById('filter')!.focus();
      ready.value = true;
      await nextTick();
      expect(id()).toBe('filter');
    });

    /** Buttons without a key, as on the detail and settings pages. */
    async function openButtons(position: number, back = false) {
      wrapper?.unmount();
      window.history.replaceState({ position, forward: back ? '/next' : null }, '');
      const busy = ref(false);
      const shown = ref(true);
      wrapper = mount({
        template: `<div data-tv-start><button id="play">p</button><button id="watched" :disabled="busy">w</button>
          <button v-if="shown" id="download">d</button><button v-else id="cancel">c</button><a href="#x" id="link">l</a></div>`,
        setup: () => { useTvFocusRestore(ref(true)); return { busy, shown }; },
      }, { attachTo: document.body });
      await nextTick();
      return { busy, shown };
    }

    it('returns after Back to a button that has no key', async () => {
      await openButtons(20);
      document.getElementById('link')!.focus();
      await openButtons(21);
      expect(id()).toBe('play');
      await openButtons(20, true);
      expect(id()).toBe('link');
    });

    it('gives the focus back to a button once it is enabled again', async () => {
      const { busy } = await openButtons(22);
      const watched = document.getElementById('watched')!;
      watched.focus();
      // What the browser does with a disabled button.
      watched.blur();
      busy.value = true;
      await nextTick();
      expect(document.activeElement).toBe(document.body);
      busy.value = false;
      await vi.waitFor(() => expect(id()).toBe('watched'));
    });

    it('selects something else when the button stays disabled, and comes back if it is enabled before a key is pressed', async () => {
      const { busy } = await openButtons(25);
      const watched = document.getElementById('watched')!;
      watched.focus();
      watched.blur();
      busy.value = true;
      await vi.waitFor(() => expect(id()).toBe('play'), { timeout: 2000 });
      busy.value = false;
      await vi.waitFor(() => expect(id()).toBe('watched'));
    });

    it('returns after Back to the same button when others came or went', async () => {
      const open = async (labels: string[], back = false) => {
        wrapper?.unmount();
        window.history.replaceState({ position: 26, forward: back ? '/next' : null }, '');
        wrapper = mount({ template: `<div data-tv-start>${labels.map((l) => `<button id="${l}">${l}</button>`).join('')}</div>`, setup: () => useTvFocusRestore(ref(true)) }, { attachTo: document.body });
        await nextTick();
      };
      await open(['cast', 'play', 'watched']);
      document.getElementById('play')!.focus();
      await open(['play', 'watched'], true);
      expect(id()).toBe('play');
      document.getElementById('play')!.focus();
      await open(['resume', 'watched'], true);
      expect(id()).toBe('resume');
    });

    async function openHtml(position: number, html: string, { back = false, current = '/a' } = {}) {
      wrapper?.unmount();
      window.history.replaceState({ position, current, forward: back ? '/next' : null }, '');
      wrapper = mount({ template: `<div data-tv-start>${html}</div>`, setup: () => { useDpadNavigation(); useTvFocusRestore(ref(true)); } }, { attachTo: document.body });
      await nextTick();
    }

    it('returns after Back to the right one of several buttons that look the same', async () => {
      const retry = ['one', 'two', 'three'].map((name) => `<p><button id="${name}">Retry</button></p>`).join('');
      await openHtml(29, retry);
      document.getElementById('two')!.focus();
      await openHtml(29, `<button id="new">n</button>${retry}`, { back: true });
      expect(id()).toBe('two');
    });

    it('returns after Back to a switch, known by its label only', async () => {
      const switches = '<p><button id="first"></button></p><p><label for="second">Autoplay</label><button id="second"></button></p>';
      await openHtml(30, switches);
      document.getElementById('second')!.focus();
      await openHtml(30, switches, { back: true });
      expect(id()).toBe('second');
      // Without any label nothing tells which one it was: start over.
      await openHtml(31, '<button id="a">a</button><p><button id="blank"></button></p>');
      document.getElementById('blank')!.focus();
      await openHtml(31, '<button id="a">a</button><p><button id="other"></button></p>', { back: true });
      expect(id()).toBe('a');
    });

    it('forgets the place when the history entry now holds another page', async () => {
      const page = '<button id="one">1</button><p><button id="two">2</button></p>';
      await openHtml(32, page, { current: '/films?sort=name' });
      document.getElementById('two')!.focus();
      await openHtml(32, page, { back: true, current: '/films' });
      expect(id()).toBe('two');
      await openHtml(32, page, { back: true, current: '/series' });
      expect(id()).toBe('one');
    });

    it('returns after Back to the element selected for want of better, once OK was pressed on it', async () => {
      const open = async (back = false) => {
        wrapper?.unmount();
        window.history.replaceState({ position: 33, forward: back ? '/next' : null }, '');
        wrapper = mount({
          template: `<div><button id="back">b</button><p v-if="${back}" data-tv-start><button id="play">p</button></p></div>`,
          setup: () => { useDpadNavigation(); useTvFocusRestore(ref(true)); },
        }, { attachTo: document.body });
        await nextTick();
      };
      await open();
      await vi.waitFor(() => expect(id()).toBe('back'), { timeout: 2000 });
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await open(true);
      expect(id()).toBe('back');
    });

    it('starts over when the whole view is replaced', async () => {
      wrapper?.unmount();
      window.history.replaceState({ position: 27, forward: null }, '');
      const form = ref(false);
      wrapper = mount({
        template: `<div v-if="!form" key="a" data-tv-start><button id="account">a</button><button id="add">+</button></div>
          <div v-else key="b" data-tv-start><input id="server"><input id="password"></div>`,
        setup: () => { useTvFocusRestore(ref(true)); return { form }; },
      }, { attachTo: document.body });
      await nextTick();
      document.getElementById('add')!.focus();
      form.value = true;
      await vi.waitFor(() => expect(id()).toBe('server'));
    });

    it('moves on to the main content when it comes late', async () => {
      wrapper?.unmount();
      window.history.replaceState({ position: 28, forward: null }, '');
      const late = ref(false);
      wrapper = mount({
        template: '<div><button id="back">b</button><button v-if="late" id="play" data-tv-start>p</button></div>',
        setup: () => { useTvFocusRestore(ref(true)); return { late }; },
      }, { attachTo: document.body });
      await vi.waitFor(() => expect(id()).toBe('back'), { timeout: 2000 });
      late.value = true;
      await vi.waitFor(() => expect(id()).toBe('play'));
    });

    it('leaves the menu, selected for want of better, when the content comes late', async () => {
      wrapper?.unmount();
      window.history.replaceState({ position: 34, forward: null }, '');
      document.body.insertAdjacentHTML('beforeend', '<nav data-tv-menu><a href="#" id="menu">m</a></nav>');
      const late = ref(false);
      wrapper = mount({
        template: '<div><button v-if="late" id="play" data-tv-start>p</button></div>',
        setup: () => { useTvFocusRestore(ref(true)); return { late }; },
      }, { attachTo: document.body });
      await vi.waitFor(() => expect(id()).toBe('menu'), { timeout: 2000 });
      late.value = true;
      await vi.waitFor(() => expect(id()).toBe('play'));
      document.querySelector('nav')!.remove();
    });

    it.each([['gives the menu entry back', null], ['keeps the menu', 'ArrowDown']])('when the window takes the focus back before the page is there, %s after key %s', async (_name, key) => {
      wrapper?.unmount();
      window.history.replaceState({ position: 35, forward: null }, '');
      document.body.insertAdjacentHTML('beforeend', '<nav data-tv-menu><a href="#" id="menu">m</a></nav>');
      const late = ref(false);
      wrapper = mount({
        template: '<div><button v-if="late" id="play" data-tv-start>p</button></div>',
        setup: () => { useDpadNavigation(); useTvFocusRestore(ref(true)); return { late }; },
      }, { attachTo: document.body });
      // The player closes: Android focuses the window, and the WebView its first element.
      window.dispatchEvent(new Event('focus'));
      if (key) window.dispatchEvent(new KeyboardEvent('keydown', { key }));
      document.getElementById('menu')!.focus();
      late.value = true;
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve));
      expect(id()).toBe(key ? 'menu' : 'play');
      document.querySelector('nav')!.remove();
    });

    it('goes to what replaces the button that had the focus', async () => {
      const { shown } = await openButtons(23);
      document.getElementById('download')!.focus();
      shown.value = false;
      await vi.waitFor(() => expect(id()).toBe('cancel'));
    });

    it('selects something on a page without main content', async () => {
      wrapper?.unmount();
      window.history.replaceState({ position: 24, forward: null }, '');
      wrapper = mount({ template: '<button id="back">b</button>', setup: () => useTvFocusRestore(ref(true)) }, { attachTo: document.body });
      await vi.waitFor(() => expect(id()).toBe('back'), { timeout: 2000 });
    });

    it.each([['kept alive', 'List'], ['mounted again', 'None']])('returns to the same card after Back when %s, starts over otherwise', async (_name, include) => {
      wrapper?.unmount();
      const List = { name: 'List', template: page, setup: () => { const ready = ref(true); useTvFocusRestore(ready); return { ready }; } };
      const router = createRouter({
        history: createWebHashHistory(),
        routes: [{ path: '/', component: List }, { path: '/film', component: { template: '<button id="film" data-focus-key="film">f</button>' } }],
      });
      await router.push('/');
      const App = { template: `<router-view v-slot="{ Component }"><keep-alive include="${include}"><component :is="Component" /></keep-alive></router-view>` };
      wrapper = mount(App, { attachTo: document.body, global: { plugins: [router] } });
      await nextTick();
      document.getElementById('two')!.focus();
      await router.push('/film');
      document.getElementById('film')!.focus();
      router.back();
      await vi.waitFor(() => expect(id()).toBe('two'));
      await router.push('/film');
      await router.push('/');
      await vi.waitFor(() => expect(id()).toBe('one'));
    });
  });
});
