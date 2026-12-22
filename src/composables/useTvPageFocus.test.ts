import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';

import { useTvPageFocus } from './useTvPageFocus';

vi.mock('./usePlatform', () => ({ usePlatform: () => ({ isTv: true }) }));

const ready = ref(false);
const List = {
  name: 'List',
  template: `<div><button id="filter">f</button>
    <div v-if="ready" data-tv-start><button id="one">1</button><button id="two">2</button></div></div>`,
  setup: () => { useTvPageFocus(ready); return { ready }; },
};
const App = { template: '<router-view v-slot="{ Component }"><keep-alive include="List"><component :is="Component" /></keep-alive></router-view>' };
const focused = () => document.activeElement?.id;

let wrapper: VueWrapper;
async function open() {
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [{ path: '/', component: List }, { path: '/film', component: { template: '<button id="film">f</button>' } }],
  });
  await router.push('/');
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [router] } });
  await nextTick();
  return router;
}
afterEach(() => { wrapper.unmount(); ready.value = false; });

it('starts on the main content as soon as it is there', async () => {
  await open();
  expect(document.activeElement).toBe(document.body);
  ready.value = true;
  await nextTick();
  expect(focused()).toBe('one');
});

it('does not take the focus from what is used meanwhile', async () => {
  await open();
  document.getElementById('filter')!.focus();
  ready.value = true;
  await nextTick();
  expect(focused()).toBe('filter');
});

it('a kept page finds its focus again after Back, and starts over when opened from elsewhere', async () => {
  ready.value = true;
  const router = await open();
  document.getElementById('two')!.focus();
  await router.push('/film');
  document.getElementById('film')!.focus();
  router.back();
  await vi.waitFor(() => expect(focused()).toBe('two'));

  await router.push('/film');
  await router.push('/');
  await nextTick();
  expect(focused()).toBe('one');
});
