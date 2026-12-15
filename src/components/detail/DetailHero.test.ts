import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import DetailHero from './DetailHero.vue';

function mountHero(props: Record<string, unknown> = {}) {
  return mount(DetailHero, {
    props: { backdrop: 'https://srv/bd.jpg', cover: 'https://srv/cover.jpg', coverShape: 'poster', kind: 'movie', ...props },
    slots: { top: '<button data-top>back</button>', default: '<h1>Dune</h1>' },
    global: { stubs: { LazyImg: { props: ['src', 'kind'], template: '<img :src="src" :data-kind="kind" />' } } },
  });
}

describe('DetailHero', () => {
  it('is a ~72vh full-bleed hero with the backdrop behind', () => {
    const hero = mountHero();
    expect(hero.get('section').classes()).toContain('min-h-[clamp(520px,72vh,900px)]');
    expect(hero.get('[data-backdrop] img').attributes('src')).toBe('https://srv/bd.jpg');
  });

  it('puts a 2:3 poster or a square cover left of the info', () => {
    expect(mountHero().get('[data-cover]').classes()).toContain('aspect-[2/3]');
    const square = mountHero({ coverShape: 'square' }).get('[data-cover]');
    expect(square.classes()).toContain('aspect-square');
    expect(square.get('img').attributes('src')).toBe('https://srv/cover.jpg');
  });

  it('without a cover the info column takes the whole width', () => {
    const hero = mountHero({ coverShape: 'none' });
    expect(hero.find('[data-cover]').exists()).toBe(false);
    expect(hero.get('[data-hero-grid]').classes()).not.toContain('grid-cols-[clamp(220px,14vw,320px)_minmax(0,1fr)]');
  });

  it('blurs the backdrop when it is the cover itself', () => {
    expect(mountHero({ blurBackdrop: true }).get('[data-backdrop] img').classes()).toContain('blur-3xl');
    expect(mountHero().get('[data-backdrop] img').classes()).not.toContain('blur-3xl');
  });

  it('renders the top buttons and the info slot', () => {
    const hero = mountHero();
    expect(hero.find('[data-top]').exists()).toBe(true);
    expect(hero.get('h1').text()).toBe('Dune');
  });

  it('an item without artwork keeps the cover slot, showing the kind placeholder', () => {
    const cover = mountHero({ cover: '', coverShape: 'square', kind: 'playlist' }).get('[data-cover] img');
    expect(cover.attributes('src')).toBe('');
    expect(cover.attributes('data-kind')).toBe('playlist');
  });

  it('the backdrop placeholder matches the item kind', () => {
    expect(mountHero({ kind: 'album' }).get('[data-backdrop] img').attributes('data-kind')).toBe('album');
  });
});
