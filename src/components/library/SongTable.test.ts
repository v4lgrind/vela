import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SortField, Track } from '@/domain';
import { i18n } from '@/i18n';

import SongTable from './SongTable.vue';

const { t } = i18n.global;
const song = (id: string, title: string, over: Record<string, unknown> = {}) => ({
  id, kind: 'track', title, albumId: `al-${id}`, albumTitle: `Album ${id}`, artists: [{ name: 'Kavinsky' }], albumArtists: [],
  durationMs: 258_000, genres: [], studios: [], images: {}, versions: [], user: { played: false, playCount: 0, favorite: false }, ...over,
}) as unknown as Track;
const songs = [song('a', 'Nightcall'), song('b', 'Odd Look'), song('c', 'Roadgame', { user: { played: false, playCount: 0, favorite: true } })];

beforeEach(() => setActivePinia(createPinia()));

function mountTable(over: Record<string, unknown> = {}) {
  return mount(SongTable, {
    props: { songs, sortBy: 'title' as SortField, sortOrder: 'asc' as const, canFavorite: true, ...over },
    global: { plugins: [i18n], stubs: { MusicContextMenu: { template: '<slot />' }, LazyImg: true } },
  });
}

describe('SongTable', () => {
  it('has # · Titre · Album · ♥ · Durée, the duration header being a named clock', () => {
    const table = mountTable();
    const th = table.findAll('th');
    expect(th.map((h) => h.text())).toEqual(['#', t('library.table.title'), t('library.table.album'), '', '']);
    expect(th[3].attributes('aria-label')).toBe(t('library.table.like'));
    expect(th[4].find('button').attributes('aria-label')).toBe(t('library.table.duration'));
    expect(th[1].attributes('aria-sort')).toBe('ascending');
    expect(th[2].attributes('aria-sort')).toBeUndefined();
  });

  it('shows the number, cover, title, artist, album and m:ss duration of each song', () => {
    const row = mountTable().findAll('tbody tr')[1];
    const cells = row.findAll('td').map((td) => td.text());
    expect(cells[0]).toContain('2');
    expect(cells[1]).toContain('Odd Look');
    expect(cells[1]).toContain('Kavinsky');
    expect(cells[2]).toBe('Album b');
    expect(cells[4]).toBe('4:18');
  });

  it('sorted header flips the order; another header sorts ascending by it', async () => {
    const table = mountTable();
    await table.get(`th:nth-child(2) button`).trigger('click');
    await table.get(`[aria-label="${t('library.table.duration')}"]`).trigger('click');
    expect(table.emitted('sort')).toEqual([[{ by: 'title', order: 'desc' }], [{ by: 'duration', order: 'asc' }]]);
  });

  it('double-click, Enter and the ▶ button play from that song', async () => {
    const table = mountTable();
    const rows = table.findAll('tbody tr');
    await rows[2].trigger('dblclick');
    await rows[1].trigger('keydown', { key: 'Enter' });
    await rows[0].get(`[aria-label="${t('common.play')}"]`).trigger('click');
    expect(table.emitted('play')).toEqual([[2], [1], [0]]);
  });

  it('Enter or double-click on ♥ or ▶ does not also play the row', async () => {
    const table = mountTable();
    const row = table.findAll('tbody tr')[0];
    await row.get('[data-like]').trigger('keydown', { key: 'Enter' });
    await row.get('[data-like]').trigger('dblclick');
    await row.get(`[aria-label="${t('common.play')}"]`).trigger('dblclick');
    expect(table.emitted('play')).toBeUndefined();
  });

  it('paints the playing song in blue', () => {
    const table = mountTable({ currentId: 'b' });
    expect(table.findAll('tbody tr')[1].get('[data-song-title]').classes()).toContain('text-accent-purple');
    expect(table.findAll('tbody tr')[0].get('[data-song-title]').classes()).not.toContain('text-accent-purple');
  });

  it('♥ toggles the favorite; no ♥ column when the server cannot store it', async () => {
    const table = mountTable();
    const likes = table.findAll('[data-like]');
    expect(likes[2].attributes('aria-pressed')).toBe('true');
    await likes[0].trigger('click');
    expect(table.emitted('favorite')).toEqual([[songs[0]]]);
    const offline = mountTable({ canFavorite: false });
    expect(offline.findAll('th')).toHaveLength(4);
    expect(offline.find('[data-like]').exists()).toBe(false);
  });

  it('album mode: # · Titre · ♥ · Durée, track numbers, no cover, no sorting', () => {
    const tracks = songs.map((s, i) => ({ ...s, trackNumber: [3, 7, 0][i] }) as Track);
    const table = mountTable({ songs: tracks, album: true, sortBy: undefined, sortOrder: undefined });
    expect(table.findAll('th').map((h) => h.text())).toEqual(['#', t('library.table.title'), '', '']);
    expect(table.findAll('th button')).toHaveLength(0);
    expect(table.find('[aria-sort]').exists()).toBe(false);
    expect(table.findAll('th')[3].attributes('aria-label')).toBe(t('library.table.duration'));
    const numbers = table.findAll('tbody tr').map((row) => row.findAll('td')[0].find('span').text());
    expect(numbers).toEqual(['3', '7', '3']);
    expect(table.find('tbody lazy-img-stub').exists()).toBe(false);
    // No Album cell either: # · Titre · ♥ · Durée.
    expect(table.findAll('tbody tr')[0].findAll('td')).toHaveLength(4);
  });

  it('playlist: covers and the album column stay, without sorting', () => {
    const table = mountTable({ sortable: false, sortBy: undefined, sortOrder: undefined });
    expect(table.findAll('th').map((h) => h.text())).toEqual(['#', t('library.table.title'), t('library.table.album'), '', '']);
    expect(table.findAll('th button')).toHaveLength(0);
    expect(table.findAll('tbody tr')[0].find('lazy-img-stub').exists()).toBe(true);
  });

  describe('touch (landscape tablets)', () => {
    const pointer = (coarse: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q === '(pointer: coarse)' }));
    afterEach(() => vi.unstubAllGlobals());

    it('a tap on a row plays it; a mouse needs a double click', async () => {
      pointer(true);
      const touch = mountTable();
      await touch.findAll('tbody tr')[1].trigger('click');
      expect(touch.emitted('play')).toEqual([[1]]);
      pointer(false);
      const mouse = mountTable();
      await mouse.findAll('tbody tr')[1].trigger('click');
      expect(mouse.emitted('play')).toBeUndefined();
    });

    it('a tap on ♥ or ▶ does only that', async () => {
      pointer(true);
      const table = mountTable();
      await table.find('[data-like]').trigger('click');
      expect(table.emitted('play')).toBeUndefined();
      await table.find(`button[aria-label="${t('common.play')}"]`).trigger('click');
      expect(table.emitted('play')).toEqual([[0]]);
    });

    it('♥ stays visible on touch and ♥ / ▶ get 44 px hit areas', () => {
      const table = mountTable();
      expect(table.find('[data-like]').classes()).toContain('pointer-coarse:opacity-100');
      for (const button of [table.find('[data-like]'), table.find(`button[aria-label="${t('common.play')}"]`)]) {
        expect(button.classes()).toEqual(expect.arrayContaining(['relative', 'after:absolute', 'after:-inset-1.5']));
      }
    });
  });
});
