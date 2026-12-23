import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Episode } from '@/domain';
import { i18n } from '@/i18n';
import { useOfflineStore } from '@/store/offline-store';
import { formatMsHuman } from '@/utils/helpers';

import EpisodeGrid from './EpisodeGrid.vue';

const platform = vi.hoisted(() => ({ isTv: false }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));

const { t } = i18n.global;
const user = { played: false, playCount: 0, favorite: false };
const ep = (id: string, n: number, over: Record<string, unknown> = {}) => ({
  id, kind: 'episode', title: `Episode ${n}`, episodeNumber: n, seriesId: 'se', seriesTitle: 'Severance', durationMs: 3_120_000,
  overview: 'Mark découvre les couloirs de Lumon.', genres: [], studios: [], images: {}, versions: [], credits: [], user, ...over,
}) as unknown as Episode;
const episodes = [
  ep('e1', 1, { user: { ...user, played: true } }),
  ep('e2', 2, { durationMs: 2_000_000, user: { ...user, resumePositionMs: 1_000_000 } }),
  ep('e3', 3, { overview: undefined }),
];

beforeEach(() => setActivePinia(createPinia()));

function mountGrid() {
  return mount(EpisodeGrid, {
    props: { episodes, thumbOf: (e: Episode) => `https://srv/${e.id}.jpg` },
    global: { plugins: [i18n], stubs: { LazyImg: { props: ['src'], template: '<img :src="src" />' } } },
  });
}

describe('EpisodeGrid', () => {
  it.each([[true, 0], [false, 3]])('offers to download each episode, except on television (television: %s)', (isTv, count) => {
    platform.isTv = isTv;
    const wrapper = mountGrid();
    platform.isTv = false;
    expect(wrapper.findAll(`[aria-label="${t('detail.download')}"]`)).toHaveLength(count);
  });

  it('lays cards in 620px+ columns', () => {
    expect(mountGrid().get('[data-episode-grid]').classes()).toContain('grid-cols-[repeat(auto-fill,minmax(min(100%,620px),1fr))]');
  });

  it('shows É#, title, duration, a 3-line synopsis and the still', () => {
    const card = mountGrid().findAll('[data-episode]')[0];
    expect(card.text()).toContain(t('detail.episodeShort', { n: 1 }));
    expect(card.text()).toContain('Episode 1');
    expect(card.text()).toContain(formatMsHuman(3_120_000)!);
    expect(card.get('p').classes()).toContain('line-clamp-3');
    expect(card.get('img').attributes('src')).toBe('https://srv/e1.jpg');
  });

  it('marks watched episodes and shows progress on started ones', () => {
    const cards = mountGrid().findAll('[data-episode]');
    expect(cards[0].find('[data-watched-mark]').exists()).toBe(true);
    expect(cards[1].find('[data-watched-mark]').exists()).toBe(false);
    expect(cards[1].get('[data-progress]').attributes('style')).toContain('width: 50%');
    expect(cards[0].find('[data-progress]').exists()).toBe(false);
  });

  it('a click or Enter opens the episode; ▶ plays it without opening', async () => {
    const grid = mountGrid();
    const cards = grid.findAll('[data-episode]');
    await cards[0].trigger('click');
    await cards[1].trigger('keydown', { key: 'Enter' });
    await cards[2].get(`[aria-label="${t('common.play')}"]`).trigger('click');
    expect(grid.emitted('open')).toEqual([[episodes[0]], [episodes[1]]]);
    expect(grid.emitted('play')).toEqual([[episodes[2]]]);
  });

  it('download and watched buttons act on that episode only', async () => {
    const grid = mountGrid();
    const card = grid.findAll('[data-episode]')[2];
    await card.get(`[aria-label="${t('detail.download')}"]`).trigger('click');
    await card.get(`[aria-label="${t('common.markWatched')}"]`).trigger('click');
    expect(grid.emitted('download')).toEqual([[episodes[2]]]);
    expect(grid.emitted('watched')).toEqual([[episodes[2]]]);
    expect(grid.emitted('open')).toBeUndefined();
  });

  it('shows the downloaded mark instead of the download button', () => {
    setActivePinia(createPinia());
    vi.spyOn(useOfflineStore(), 'isItemDownloaded').mockImplementation((id) => id === 'e1');
    const cards = mountGrid().findAll('[data-episode]');
    expect(cards[0].find(`[aria-label="${t('common.downloaded')}"]`).exists()).toBe(true);
    expect(cards[0].find(`[aria-label="${t('detail.download')}"]`).exists()).toBe(false);
    expect(cards[1].find(`[aria-label="${t('detail.download')}"]`).exists()).toBe(true);
  });

  it('each card is named after its episode and Space opens it, like Enter', async () => {
    const grid = mountGrid();
    const card = grid.findAll('[data-episode]')[0];
    expect(card.attributes('aria-label')).toBe(`${t('detail.episodeShort', { n: 1 })} Episode 1`);
    await card.trigger('keydown', { key: ' ' });
    expect(grid.emitted('open')).toEqual([[episodes[0]]]);
  });

  // Desktop layout also runs on touch tablets in landscape: no hover there, so the actions stay visible.
  it('hides the actions until hover only with a fine pointer, and shows ▶ when a button inside has focus', () => {
    const card = mountGrid().findAll('[data-episode]')[2];
    const overlay = card.get(`[aria-label="${t('common.play')}"]`).element.parentElement!;
    expect(overlay.className).toContain('pointer-fine:opacity-0');
    expect(overlay.className).toContain('group-focus-within:opacity-100');
    expect(overlay.className).not.toMatch(/(^| )opacity-0/);
    for (const label of [t('detail.download'), t('common.markWatched')]) {
      const button = card.get(`[aria-label="${label}"]`);
      expect(button.classes()).toContain('pointer-fine:opacity-0');
      expect(button.classes()).not.toContain('opacity-0');
    }
  });
});
