import { mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';

import { useTvKeptFocus } from './useTvKeptFocus';

vi.mock('./usePlatform', () => ({ usePlatform: () => ({ isTv: true }) }));

it('a kept page finds its focus again after Back, not when opened again from elsewhere', async () => {
  const List = { name: 'List', template: '<div><button id="one">1</button><button id="two">2</button></div>', setup: () => useTvKeptFocus() };
  const Film = { template: '<button id="film">f</button>' };
  const router = createRouter({ history: createWebHashHistory(), routes: [{ path: '/', component: List }, { path: '/film', component: Film }] });
  await router.push('/');
  const App = { template: '<router-view v-slot="{ Component }"><keep-alive include="List"><component :is="Component" /></keep-alive></router-view>' };
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router] } });
  await nextTick();

  document.getElementById('two')!.focus();
  await router.push('/film');
  document.getElementById('film')!.focus();
  router.back();
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('two'));

  await router.push('/film');
  await router.push('/');
  expect(document.activeElement).toBe(document.body);
  wrapper.unmount();
});
