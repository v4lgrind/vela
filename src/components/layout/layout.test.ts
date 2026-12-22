import { mount } from '@vue/test-utils';
import { Inbox } from 'lucide-vue-next';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { i18n } from '@/i18n';

import { AppPage, EmptyState, ListRow, MediaRail, PageHeader, Section } from './index';

const platform = vi.hoisted(() => ({ isTv: false }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));
afterEach(() => { platform.isTv = false; });

function makeRouter() {
  const Blank = { template: '<div />' };
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'libraries', component: Blank },
      { path: '/settings', name: 'settings', component: Blank },
    ],
  });
}

function mountWith(component: object, options: Record<string, unknown> = {}) {
  const router = makeRouter();
  const wrapper = mount(component, { global: { plugins: [router, i18n] }, ...options });
  return { wrapper, router };
}

describe('PageHeader', () => {
  it('goes back to Home when there is no history entry', async () => {
    const { wrapper, router } = mountWith(PageHeader, { props: { title: 'Andor', back: true } });
    const replace = vi.spyOn(router, 'replace');
    await wrapper.get('button[aria-label]').trigger('click');
    expect(replace).toHaveBeenCalledWith({ name: 'libraries' });
  });

  it('has no back arrow on television: the remote has its own button', () => {
    platform.isTv = true;
    expect(mountWith(PageHeader, { props: { title: 'Andor', back: true } }).wrapper.find('button').exists()).toBe(false);
  });

  it('calls onBack instead of the router when given one', async () => {
    const onBack = vi.fn();
    const { wrapper, router } = mountWith(PageHeader, { props: { title: 'Season 1', back: true, onBack } });
    const replace = vi.spyOn(router, 'replace');
    await wrapper.get('button[aria-label]').trigger('click');
    expect(onBack).toHaveBeenCalledOnce();
    expect(replace).not.toHaveBeenCalled();
  });

  it('clamps long titles to two lines and keeps actions from shrinking', () => {
    const { wrapper } = mountWith(PageHeader, {
      props: { title: 'Astérix & Obélix : Le Combat des Chefs' },
      slots: { actions: '<button class="act">x</button>' },
    });
    expect(wrapper.get('h1').classes()).toContain('line-clamp-2');
    expect(wrapper.get('.act').element.parentElement?.classList.contains('shrink-0')).toBe(true);
  });
});

describe('ListRow', () => {
  it('is at least 48px high and shows a chevron when it links somewhere', () => {
    const { wrapper } = mountWith(ListRow, { props: { label: 'Theme', to: { name: 'settings' } } });
    expect(wrapper.classes()).toContain('min-h-12');
    expect(wrapper.find('.lucide-chevron-right').exists()).toBe(true);
  });

  it('has no chevron for a plain row', () => {
    const { wrapper } = mountWith(ListRow, { props: { label: 'Version', value: '1.0' } });
    expect(wrapper.find('.lucide-chevron-right').exists()).toBe(false);
  });
});

describe('EmptyState', () => {
  it('renders the given icon and the action slot', () => {
    const { wrapper } = mountWith(EmptyState, {
      props: { icon: Inbox, title: 'Nothing here' },
      slots: { action: '<button class="cta">Browse</button>' },
    });
    expect(wrapper.find('.lucide-inbox').exists()).toBe(true);
    expect(wrapper.find('.cta').exists()).toBe(true);
    expect(wrapper.text()).toContain('Nothing here');
  });
});

describe('desktop gutter', () => {
  it('AppPage uses the desktop gutter from xl', () => {
    expect(mount(AppPage).classes()).toContain('xl:px-gutter-desktop');
  });
});

describe('MediaRail on desktop', () => {
  it('stops bleeding at xl so whole cards fill the content width', () => {
    const rail = mount(MediaRail, { props: { shape: 'square' }, global: { plugins: [i18n] } });
    expect(rail.get('[data-shape]').attributes('data-shape')).toBe('square');
    expect(rail.get('[data-rail-scroll]').classes()).toEqual(expect.arrayContaining(['xl:mx-0', 'xl:scroll-px-0']));
    expect(rail.get('[data-rail-scroll] > div').classes()).toContain('xl:px-0');
  });

  it('without a shape keeps the desktop gutter bleed (rails outside the home page)', () => {
    const rail = mount(MediaRail, { global: { plugins: [i18n] } });
    expect(rail.get('[data-rail-scroll]').classes()).toEqual(expect.arrayContaining(['xl:-mx-gutter-desktop', 'xl:scroll-px-gutter-desktop']));
    expect(rail.find('[data-shape]').exists()).toBe(false);
  });

  it('hides the previous arrow at the start and pages forward by one width plus the gap', async () => {
    const rail = mount(MediaRail, { slots: { default: '<div data-art />' }, global: { plugins: [i18n] }, attachTo: document.body });
    const scroller = rail.get('[data-rail-scroll]').element as HTMLElement;
    Object.defineProperties(scroller, { clientWidth: { value: 1000 }, scrollWidth: { value: 3000 }, scrollLeft: { value: 0, writable: true } });
    scroller.scrollBy = vi.fn();
    scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(rail.find(`[aria-label="${i18n.global.t('common.previous')}"]`).exists()).toBe(false);
    await rail.get(`[aria-label="${i18n.global.t('common.next')}"]`).trigger('click');
    expect(scroller.scrollBy).toHaveBeenCalledWith({ left: 1024, behavior: 'smooth' });
    rail.unmount();
  });

  it('hides the next arrow at the end', async () => {
    const rail = mount(MediaRail, { global: { plugins: [i18n] }, attachTo: document.body });
    const scroller = rail.get('[data-rail-scroll]').element as HTMLElement;
    Object.defineProperties(scroller, { clientWidth: { value: 1000 }, scrollWidth: { value: 3000 }, scrollLeft: { value: 2000 } });
    scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(rail.find(`[aria-label="${i18n.global.t('common.next')}"]`).exists()).toBe(false);
    expect(rail.find(`[aria-label="${i18n.global.t('common.previous')}"]`).exists()).toBe(true);
    rail.unmount();
  });
});

describe('MediaRail review fixes', () => {
  it('shows the next arrow when items arrive after mount without the rail changing size', async () => {
    const count = ref(2);
    const Host = defineComponent(() => () => h(MediaRail, { shape: 'poster' }, () => Array.from({ length: count.value }, (_, i) => h('div', { key: i }))));
    const host = mount(Host, { global: { plugins: [i18n] }, attachTo: document.body });
    const scroller = host.get('[data-rail-scroll]').element as HTMLElement;
    Object.defineProperties(scroller, { clientWidth: { value: 1000 }, scrollLeft: { value: 0 }, scrollWidth: { get: () => count.value * 400 } });
    scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(host.find(`[aria-label="${i18n.global.t('common.next')}"]`).exists()).toBe(false);
    count.value = 12;
    await nextTick();
    await nextTick();
    expect(host.find(`[aria-label="${i18n.global.t('common.next')}"]`).exists()).toBe(true);
    host.unmount();
  });

  it('puts a role passed by the page on the scroller, so the arrow buttons stay outside the list', () => {
    const rail = mount(MediaRail, { attrs: { role: 'list' }, global: { plugins: [i18n] } });
    expect(rail.get('[data-rail-scroll]').attributes('role')).toBe('list');
    expect(rail.findAll('[role="list"]')).toHaveLength(1);
  });

  it('shows arrows only for a fine pointer (touch tablets at 1280+ keep the swipe and their taps)', async () => {
    const rail = mount(MediaRail, { global: { plugins: [i18n] }, attachTo: document.body });
    const scroller = rail.get('[data-rail-scroll]').element as HTMLElement;
    Object.defineProperties(scroller, { clientWidth: { value: 1000 }, scrollWidth: { value: 3000 }, scrollLeft: { value: 0 } });
    scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    const arrow = rail.get(`[aria-label="${i18n.global.t('common.next')}"]`);
    expect(arrow.classes()).toEqual(expect.arrayContaining(['hidden', 'xl:pointer-fine:grid']));
    expect(arrow.classes()).not.toContain('xl:grid');
    rail.unmount();
  });
});

describe('Section on desktop', () => {
  it('Section: 22px title and a desktop-only "see all" link with an arrow', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] });
    const section = mount(Section, { props: { title: 'Films', seeAllDesktop: '/' }, global: { plugins: [router, i18n] } });
    expect(section.get('h2').classes()).toContain('xl:text-section-desktop');
    const link = section.get('a');
    expect(link.text()).toBe(i18n.global.t('common.seeAll'));
    expect(link.classes()).toEqual(expect.arrayContaining(['hidden', 'xl:inline-flex']));
    expect(link.find('svg').exists()).toBe(true);
  });
});
