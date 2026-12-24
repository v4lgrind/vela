import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useDpadNavigation } from '@/composables/useDpadNavigation';
import { i18n } from '@/i18n';

import LibraryPage from './LibraryPage.vue';

const platform = vi.hoisted(() => ({ isTv: false }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));
vi.mock('./LibraryItemsPage.vue', () => ({ default: { name: 'LibraryItemsPage', template: '<p>grid</p>' } }));
const libraries = [{ id: 'tv', title: 'Live TV', kind: 'livetv' }, { id: 'films', title: 'Films', kind: 'movies' }];
vi.mock('@/store/libraries-store', () => ({ useLibrariesStore: () => ({ libraries }) }));

const NOW = new Date('2026-12-24T11:20:00Z');
const channel = (id: string, title: string, program?: object) => ({ id, kind: 'channel', number: id, title, images: {}, user: {}, program });
const news = { id: 'p1', title: 'Le journal', startAt: '2026-12-24T11:05:00Z', endAt: '2026-12-24T11:35:00Z' };
const channels = vi.fn();
const guide = vi.fn();
vi.mock('@/composables/useBackend', () => ({ useBackend: () => ({ value: { live: { channels, guide } } }), useImageUrl: () => () => '' }));

async function open(id = 'tv') {
  const Blank = { template: '<div />' };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/libraryItem/:name/:id', name: 'libraryItem', component: Blank }, { path: '/play/:id', name: 'Player', component: Blank }],
  });
  await router.push(`/libraryItem/Live TV/${id}`);
  const App = {
    components: { LibraryPage }, setup: () => useDpadNavigation(),
    template: '<keep-alive><LibraryPage v-if="$route.name === \'libraryItem\'" /></keep-alive>',
  };
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router, i18n] } });
  await flushPromises();
  return { wrapper, router };
}

enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia());
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] });
  platform.isTv = false;
  channels.mockReset().mockResolvedValue([channel('1', 'Une HD', news), channel('2', 'Deux')]);
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({ position: 1, forward: null }, '');
  document.body.innerHTML = '';
});
afterEach(() => { vi.useRealTimers(); });

describe('channels page', () => {
  it('opens for the live TV library only', async () => {
    expect((await open('films')).wrapper.text()).toBe('grid');
    expect(channels).not.toHaveBeenCalled();
  });

  it('lists the channels with the programme on air, and plays the one chosen', async () => {
    const { wrapper, router } = await open();
    const lines = wrapper.findAll('[data-tv-line]');
    expect(lines.map((line) => line.text())).toEqual([expect.stringContaining('Le journal'), expect.stringMatching(/^2\s*Deux$/)]);
    expect(lines[0].find('[data-progress]').attributes('style')).toContain('width: 50%');
    await lines[1].trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/play/2');
  });

  it('asks for the channels again when a programme ends, not before', async () => {
    await open();
    await vi.advanceTimersByTimeAsync(14 * 60_000);
    expect(channels).toHaveBeenCalledTimes(1);
    channels.mockResolvedValue([channel('1', 'Une HD', { ...news, title: 'Le film', endAt: '2026-12-24T13:00:00Z' })]);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(channels).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('Le film');
  });

  it('keeps the channels on screen when a refresh fails', async () => {
    const { router } = await open();
    channels.mockRejectedValue(new Error('offline'));
    await router.push('/play/1');
    await router.push('/libraryItem/Live TV/tv');
    await flushPromises();
    expect(channels).toHaveBeenCalledTimes(2);
    expect(document.querySelectorAll('[data-tv-line]')).toHaveLength(2);
  });

  it('asks for nothing while the player is over it', async () => {
    const { router } = await open();
    await router.push('/play/1');
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(channels).toHaveBeenCalledTimes(1);
    channels.mockRejectedValue(new Error('offline'));
    await router.push('/libraryItem/Live TV/tv');
    await flushPromises();
    await router.push('/play/1');
    const before = channels.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(channels).toHaveBeenCalledTimes(before);
  });

  it('says when there are no channels, or when they cannot be loaded', async () => {
    channels.mockResolvedValueOnce([]);
    const { wrapper } = await open();
    expect(wrapper.text()).toContain(i18n.global.t('live.empty'));
    wrapper.unmount();
    channels.mockRejectedValueOnce(new Error('offline'));
    expect((await open()).wrapper.text()).toContain(i18n.global.t('live.loadError'));
  });

  it('on television, moves with the arrows, plays with OK and comes back to the same channel', async () => {
    platform.isTv = true;
    const { wrapper, router } = await open();
    const lines = wrapper.findAll<HTMLElement>('[data-tv-line]');
    lines.forEach((line, i) => {
      line.element.getBoundingClientRect = () => new DOMRect(100, 100 + i * 90, 400, 80);
      Object.defineProperty(line.element, 'offsetParent', { value: document.body, configurable: true });
    });
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(lines[1].element);
    // OK on a link is a click for the web view.
    (document.activeElement as HTMLElement).click();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/play/2');
    // What the browser history holds after Back.
    window.history.replaceState({ position: 1, forward: '/play/2' }, '');
    await router.push('/libraryItem/Live TV/tv');
    await flushPromises();
    expect((document.activeElement as HTMLElement).textContent).toContain('Deux');
  });

  it('on television, starts on the first channel and always has something to focus', async () => {
    platform.isTv = true;
    const { wrapper } = await open();
    expect(document.activeElement).toBe(wrapper.find('[data-tv-line]').element);
    wrapper.unmount();
    channels.mockRejectedValueOnce(new Error('offline'));
    await open();
    expect(document.activeElement?.textContent?.trim()).toBe(i18n.global.t('tv.retry'));
  });

  // 16 minutes: in the same half-hour, the guide is not asked for again.
  it.each([16, 45])('on television, shows the guide from its tab and comes back to the same channel, its programme ended %i minutes later', async (minutes) => {
    platform.isTv = true;
    // The view waits before it follows the focus. A second call to `useFakeTimers` alone changes nothing.
    vi.useRealTimers();
    vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const film = { id: 'p2', title: 'Le film', startAt: news.endAt, endAt: '2026-12-24T13:00:00Z' };
    const all = ['1', '2'].flatMap((channelId) => [news, film].map((p) => ({ ...p, id: `${p.id}-${channelId}`, channelId })));
    guide.mockImplementation(async (from: Date) => all.filter((p) => Date.parse(p.endAt) > from.getTime()));
    Element.prototype.scrollTo = Element.prototype.scrollBy = vi.fn() as never;
    const { wrapper, router } = await open();
    const tab = wrapper.findAll('button').find((button) => button.text() === i18n.global.t('live.guide'))!;
    tab.element.focus();
    await vi.advanceTimersByTimeAsync(400);
    expect(tab.attributes('aria-pressed')).toBe('true');
    const second = wrapper.findAll('li')[1].find('button');
    second.element.focus();
    await second.trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/play/2');
    await vi.advanceTimersByTimeAsync(minutes * 60_000);
    window.history.replaceState({ position: 1, forward: '/play/2' }, '');
    await router.push('/libraryItem/Live TV/tv');
    await flushPromises();
    await vi.advanceTimersByTimeAsync(100);
    expect((document.activeElement as HTMLElement).textContent).toContain('Le film');
    expect(wrapper.findAll('li')[1].element.contains(document.activeElement)).toBe(true);
  });

  it('comes back to the same place in the guide, even if the screen has turned behind the player', async () => {
    guide.mockResolvedValue([{ ...news, channelId: '1' }]);
    const scrollTo = Element.prototype.scrollTo = vi.fn() as never;
    const { wrapper, router } = await open();
    await wrapper.findAll('button').find((button) => button.text() === i18n.global.t('live.guide'))!.trigger('click');
    await flushPromises();
    const grid = wrapper.find('[data-tv-grid]');
    // As a browser does: nothing is scrolled in a block taken out of the page.
    for (const [side, value] of [['scrollLeft', 300], ['scrollTop', 900]] as const) {
      Object.defineProperty(grid.element, side, { get: () => (grid.element.isConnected ? value : 0) });
    }
    await grid.trigger('scroll');
    await router.push('/play/1');
    const width = window.innerWidth;
    window.innerWidth = 700;
    window.dispatchEvent(new Event('resize'));
    await flushPromises();
    await router.push('/libraryItem/Live TV/tv');
    await flushPromises();
    window.innerWidth = width;
    expect(scrollTo).toHaveBeenCalledWith({ left: 300, top: 900, behavior: 'instant' });
  });
});
