import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { i18n } from '@/i18n';

import { sortOptions } from '@/utils/libraryView';

import LibraryToolbar from './LibraryToolbar.vue';

const platform = vi.hoisted(() => ({ isTv: false }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));

const { t } = i18n.global;

const base = {
  music: false, songs: false, offline: false, downloaded: false, unplayed: false, favorites: false,
  genres: ['Drame', 'Thriller'], selectedGenres: [] as string[], sortBy: 'title' as const, sortOrder: 'asc' as const, viewMode: 'grid' as const,
};

let toolbar: ReturnType<typeof mount> | null = null;
function mountToolbar(over: Partial<typeof base> | Record<string, unknown> = {}) {
  toolbar = mount(LibraryToolbar, { props: { ...base, ...over }, global: { plugins: [i18n] }, attachTo: document.body });
  return toolbar;
}
afterEach(() => { toolbar?.unmount(); toolbar = null; platform.isTv = false; vi.useRealTimers(); });

const button = (bar: ReturnType<typeof mount>, text: string) => bar.findAll('button').find((b) => b.text().includes(text));

async function openMenu(bar: ReturnType<typeof mount>, selector: string) {
  await bar.get(selector).trigger('keydown', { key: 'Enter' });
  await flushPromises();
}
const menuItem = (text: string) =>
  [...document.body.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((el) => el.textContent?.includes(text));

describe('LibraryToolbar', () => {
  it('video libraries: Téléchargés and Non vus; music: Favoris instead of Non vus', () => {
    const video = mountToolbar();
    expect(button(video, t('library.downloaded'))).toBeDefined();
    expect(button(video, t('library.unwatched'))).toBeDefined();
    expect(button(video, t('library.favorites'))).toBeUndefined();
    video.unmount();
    const music = mountToolbar({ music: true });
    expect(button(music, t('library.favorites'))).toBeDefined();
    expect(button(music, t('library.unwatched'))).toBeUndefined();
  });

  it('labels the genres button with the first picked genre and how many more', async () => {
    const bar = mountToolbar();
    expect(bar.get('[data-genres]').text()).toBe(t('library.genres'));
    await bar.setProps({ selectedGenres: ['Thriller'] });
    expect(bar.get('[data-genres]').text()).toBe('Thriller');
    await bar.setProps({ selectedGenres: ['Thriller', 'Drame'] });
    expect(bar.get('[data-genres]').text()).toBe('Thriller +1');
  });

  it('shows Réinitialiser only while a filter is on', async () => {
    const bar = mountToolbar();
    expect(button(bar, t('library.reset'))).toBeUndefined();
    for (const on of [{ downloaded: true }, { unplayed: true }, { favorites: true }, { selectedGenres: ['Drame'] }]) {
      await bar.setProps({ ...base, ...on });
      expect(button(bar, t('library.reset'))).toBeDefined();
    }
    await button(bar, t('library.reset'))!.trigger('click');
    expect(bar.emitted('reset')).toHaveLength(1);
  });

  it('genre menu toggles a genre; sort menu picks a sort', async () => {
    const bar = mountToolbar();
    await openMenu(bar, '[data-genres]');
    menuItem('Drame')!.click();
    await flushPromises();
    expect(bar.emitted('toggleGenre')).toEqual([['Drame']]);

    expect(bar.get('[data-sort]').text()).toBe(`${t('library.sortLabel')} ${t('library.sort.name')}`);
    await openMenu(bar, '[data-sort]');
    menuItem(t('library.sort.dateAdded'))!.click();
    await flushPromises();
    expect(bar.emitted('sort')).toEqual([['dateAdded']]);
  });

  it('sort menu lists the sorts the page gives (« Artiste » on the albums tab)', async () => {
    const bar = mountToolbar({ music: true, sortChoices: sortOptions('albums') });
    await openMenu(bar, '[data-sort]');
    expect(menuItem(t('library.sort.albumArtist'))).toBeDefined();
    menuItem(t('library.sort.albumArtist'))!.click();
    await flushPromises();
    expect(bar.emitted('sort')).toEqual([['artist']]);
  });

  it('order toggle flips the order', async () => {
    const bar = mountToolbar();
    const order = bar.get('[data-order]');
    expect(order.attributes('aria-label')).toBe(t('library.order', { order: t('library.ascending') }));
    await order.trigger('click');
    expect(bar.emitted('order')).toEqual([['desc']]);
  });

  it('view switch marks the current view and switches to the list', async () => {
    const bar = mountToolbar();
    expect(bar.get(`[aria-label="${t('library.view.grid')}"]`).attributes('aria-pressed')).toBe('true');
    await bar.get(`[aria-label="${t('library.view.list')}"]`).trigger('click');
    expect(bar.emitted('view')).toEqual([['list']]);
  });

  it('television: no Téléchargés, nothing is downloaded there', () => {
    platform.isTv = true;
    const bar = mountToolbar();
    expect(button(bar, t('library.downloaded'))).toBeUndefined();
    expect(button(bar, t('library.unwatched'))).toBeDefined();
  });

  it.each([[true, [['list']]], [false, undefined]])('view switch follows the arrows, without OK (television: %s)', async (isTv, emitted) => {
    platform.isTv = isTv;
    vi.useFakeTimers();
    const bar = mountToolbar();
    const view = (name: string) => bar.get(`[aria-label="${t(`library.view.${name}`)}"]`).element as HTMLElement;
    view('grid').focus();
    vi.advanceTimersByTime(1000);
    // Going past it on the way to the sort changes nothing.
    view('list').focus();
    vi.advanceTimersByTime(100);
    view('grid').focus();
    vi.advanceTimersByTime(1000);
    expect(bar.emitted('view')).toBeUndefined();
    view('list').focus();
    vi.advanceTimersByTime(1000);
    expect(bar.emitted('view')).toEqual(emitted);
  });

  it('songs tab: no sort menu, order toggle nor view switch', () => {
    const bar = mountToolbar({ music: true, songs: true });
    expect(bar.find('[data-sort]').exists()).toBe(false);
    expect(bar.find('[data-order]').exists()).toBe(false);
    expect(bar.find(`[aria-label="${t('library.view.list')}"]`).exists()).toBe(false);
  });

  it('offline: Téléchargés is locked on', () => {
    const bar = mountToolbar({ offline: true });
    const downloaded = button(bar, t('library.downloaded'))!;
    expect(downloaded.attributes('disabled')).toBeDefined();
    expect(downloaded.attributes('aria-pressed')).toBe('true');
  });
});
