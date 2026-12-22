import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, onMounted, ref } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';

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
