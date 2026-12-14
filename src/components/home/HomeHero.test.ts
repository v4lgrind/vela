import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { MediaItem } from '@/domain';
import { i18n } from '@/i18n';
import { formatDuration, formatRemaining } from '@/i18n/format';

import HomeHero from './HomeHero.vue';

const details = new Map<string, () => Promise<MediaItem>>();
vi.mock('@/composables/useBackend', () => ({
  useBackend: () => ({ value: { catalog: { item: (id: string) => details.get(id)!() } } }),
  useImageUrl: () => (ref: string | undefined) => (ref ? `https://jf.test/${ref}` : ''),
}));

const user = { played: false, playCount: 0, favorite: false, resumePositionMs: 1_200_000 };
const episode = {
  id: 'ep', kind: 'episode', title: 'Une triste fête', seriesId: 's', seriesTitle: 'Severance', seasonNumber: 2, episodeNumber: 5,
  year: 2025, durationMs: 3_120_000, overview: 'Mark et Helly…', genres: [], studios: [], images: { backdrop: 'bd' }, versions: [], credits: [], user,
} as unknown as MediaItem;
const movie = {
  id: 'mv', kind: 'movie', title: 'Dune', year: 2024, durationMs: 9_960_000, genres: [], studios: [], images: {}, versions: [], credits: [], user,
} as unknown as MediaItem;

async function mountHero(item: MediaItem) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/play/:id', name: 'Player', component: { template: '<div />' } },
      { path: '/item/:id', name: 'ItemDetails', component: { template: '<div />' } },
    ],
  });
  await router.push('/');
  const push = vi.spyOn(router, 'push');
  const hero = mount(HomeHero, { props: { item }, global: { plugins: [router, i18n] } });
  return { hero, push };
}

const { t } = i18n.global;

describe('HomeHero', () => {
  it('resume hero: eyebrow, series title, episode line, progress and time left', async () => {
    details.set('ep', async () => episode);
    const { hero } = await mountHero(episode);
    expect(hero.text()).toContain(t('home.hero.resume'));
    expect(hero.get('h2').text()).toBe('Severance');
    expect(hero.text()).toContain(t('home.hero.episode', { season: 2, episode: 5, title: 'Une triste fête' }));
    expect(hero.get('[data-hero-progress] > *').attributes('style')).toContain('width: 38.46');
    expect(hero.text()).toContain(formatRemaining(1920));
  });

  it('movie hero: no episode line, title is the movie title', async () => {
    details.set('mv', async () => movie);
    const { hero } = await mountHero(movie);
    expect(hero.get('h2').text()).toBe('Dune');
    expect(hero.find('[data-hero-episode]').exists()).toBe(false);
  });

  it('shows the genres and duration from the detailed item', async () => {
    details.set('ep', async () => ({ ...episode, genres: ['Thriller', 'Science-fiction', 'Drame'] }));
    const { hero } = await mountHero(episode);
    await flushPromises();
    expect(hero.get('[data-hero-meta]').text()).toBe(`2025 · Thriller · Science-fiction · ${formatDuration(3120)}`);
  });

  it('ignores a detail answer for an item that is no longer the hero', async () => {
    let answerEpisode!: (value: MediaItem) => void;
    details.set('ep', () => new Promise((resolve) => { answerEpisode = resolve; }));
    details.set('mv', async () => movie);
    const { hero } = await mountHero(episode);
    await hero.setProps({ item: movie });
    await flushPromises();
    answerEpisode({ ...episode, genres: ['Thriller'] });
    await flushPromises();
    expect(hero.get('[data-hero-meta]').text()).not.toContain('Thriller');
  });

  it('resume button opens the player at the saved position; Détails opens the item', async () => {
    details.set('ep', async () => episode);
    const { hero, push } = await mountHero(episode);
    await hero.get('[data-hero-play]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'Player', params: { id: 'ep' }, query: { startMs: '1200000' } });
    await hero.get('[data-hero-details]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'ItemDetails', params: { id: 'ep' } });
  });

  it('mark as played button asks the page to mark the hero item, and spins while it does', async () => {
    details.set('ep', async () => episode);
    const { hero } = await mountHero(episode);
    const button = hero.get('[data-hero-played]');
    expect(button.attributes('aria-label')).toBe(t('home.markPlayed'));
    await button.trigger('click');
    expect(hero.emitted('markPlayed')).toHaveLength(1);
    await hero.setProps({ marking: true });
    expect(hero.get('[data-hero-played]').attributes('disabled')).toBeDefined();
    expect(hero.get('[data-hero-played] svg').classes()).toContain('animate-spin');
  });

  it('renders no backdrop image when the item has none', async () => {
    details.set('mv', async () => movie);
    const { hero } = await mountHero(movie);
    expect(hero.find('img').exists()).toBe(false);
  });
});
