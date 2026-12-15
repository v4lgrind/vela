import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import LazyImg from './LazyImg.vue';

// Every image is on screen at once: the observer reports it visible right away.
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private cb: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { this.cb([{ isIntersecting: true }]); }
    disconnect() {}
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('LazyImg', () => {
  it('shows the image once on screen', async () => {
    const img = mount(LazyImg, { props: { src: 'https://jf.test/poster.jpg', alt: 'Dune' } });
    await nextTick();
    expect(img.get('img').attributes('src')).toBe('https://jf.test/poster.jpg');
  });

  it('without an image: a quiet themed tile with the kind icon, no "No Image" text', async () => {
    const tile = mount(LazyImg, { props: { src: '', alt: 'Dune', kind: 'movie' }, attrs: { class: 'block w-full h-full object-cover' } });
    await nextTick();
    expect(tile.find('img').exists()).toBe(false);
    const box = tile.get('[role="img"]');
    expect(box.attributes('aria-label')).toBe('Dune');
    expect(box.classes()).toEqual(expect.arrayContaining(['flex', 'items-center', 'bg-surface-raised', 'text-text-muted', 'w-full', 'h-full']));
    expect(box.find('svg.lucide-film-icon, svg.lucide-film').exists()).toBe(true);
    expect(tile.text()).toBe('');
  });

  it('switches to the tile when the image fails to load', async () => {
    const img = mount(LazyImg, { props: { src: 'https://jf.test/broken.jpg', alt: 'Abyss', kind: 'album' } });
    await nextTick();
    await img.get('img').trigger('error');
    expect(img.find('img').exists()).toBe(false);
    expect(img.get('[role="img"]').find('svg').exists()).toBe(true);
  });

  it('shows the image when its URL arrives after the tile', async () => {
    const img = mount(LazyImg, { props: { src: '', alt: 'Dune', kind: 'movie' } });
    await nextTick();
    await img.setProps({ src: 'https://jf.test/late.jpg' });
    await flushPromises();
    expect(img.get('img').attributes('src')).toBe('https://jf.test/late.jpg');
  });
});
