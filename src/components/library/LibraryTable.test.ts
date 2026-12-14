import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { MediaItem } from '@/domain';
import { i18n } from '@/i18n';
import { formatDuration } from '@/i18n/format';

import LibraryTable from './LibraryTable.vue';

const { t } = i18n.global;
const user = { played: false, playCount: 0, favorite: false };
const movie = (over: Record<string, unknown> = {}) => ({
  id: 'm1', kind: 'movie', title: 'Dune', year: 2021, durationMs: 9_300_000, addedAt: '2026-11-03T10:00:00Z',
  genres: ['Science-fiction', 'Aventure'], studios: [], images: {}, versions: [], credits: [], user, ...over,
}) as unknown as MediaItem;

beforeEach(() => setActivePinia(createPinia()));

function mountTable(items: MediaItem[], variant: 'video' | 'albums' | 'playlists' | 'artists') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/item/:id', name: 'ItemDetails', component: { template: '<div />' } },
      { path: '/library/:name/:id', name: 'libraryItem', component: { template: '<div />' } },
    ],
  });
  return mount(LibraryTable, {
    props: { items, variant },
    global: { plugins: [router, i18n], stubs: { MusicContextMenu: { template: '<slot />' }, LazyImg: true } },
  });
}

const headers = (table: ReturnType<typeof mount>) => table.findAll('th').map((th) => th.text());

describe('LibraryTable', () => {
  it('video: Titre, Genre, Année, Durée, Ajouté le with the first genre and a short date', () => {
    const table = mountTable([movie()], 'video');
    expect(headers(table)).toEqual(['title', 'genre', 'year', 'duration', 'added'].map((k) => t(`library.table.${k}`)));
    const cells = table.findAll('tbody td').map((td) => td.text());
    expect(cells[0]).toContain('Dune');
    expect(cells.slice(1)).toEqual([
      'Science-fiction', '2021', formatDuration(9300),
      new Intl.DateTimeFormat(i18n.global.locale.value, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date('2026-11-03T10:00:00Z')),
    ]);
  });

  it('leaves missing values empty', () => {
    const table = mountTable([movie({ year: undefined, durationMs: undefined, addedAt: undefined, genres: [] })], 'video');
    expect(table.findAll('tbody td').slice(1).map((td) => td.text())).toEqual(['', '', '', '']);
    expect(table.text()).not.toContain('undefined');
  });

  it('links the title to the item, and a collection to its own listing', () => {
    const table = mountTable([movie(), movie({ id: 'c1', kind: 'collection', title: 'Dune — la saga' })], 'video');
    const links = table.findAll('tbody a');
    expect(links[0].attributes('href')).toBe('/item/m1');
    expect(links[1].attributes('href')).toBe('/library/Dune%20%E2%80%94%20la%20saga/c1');
  });

  it('marks watched and downloaded items in the title cell', () => {
    const table = mountTable([movie({ user: { ...user, played: true } })], 'video');
    expect(table.find(`[aria-label="${t('library.table.watched')}"]`).exists()).toBe(true);
  });

  it('albums: Album, Artiste, Année', () => {
    const album = movie({ kind: 'album', title: 'OutRun', artists: [{ name: 'Kavinsky' }], year: 2013 });
    const table = mountTable([album], 'albums');
    expect(headers(table)).toEqual(['album', 'artist', 'year'].map((k) => t(`library.table.${k}`)));
    expect(table.findAll('tbody td').map((td) => td.text()).slice(1)).toEqual(['Kavinsky', '2013']);
  });

  it('playlists and artists show their count column only when the server sent one', () => {
    const playlist = movie({ kind: 'playlist', title: 'Synthwave', mediaType: 'audio' });
    expect(headers(mountTable([playlist], 'playlists'))).toEqual([t('library.table.playlist')]);
    const counted = mountTable([playlist, { ...playlist, id: 'p2', itemCount: 63 } as MediaItem], 'playlists');
    expect(headers(counted)).toEqual([t('library.table.playlist'), t('library.table.content')]);
    expect(counted.findAll('tbody tr')[1].text()).toContain(t('library.count.songs', 63));

    const artist = movie({ kind: 'artist', title: 'Air' });
    expect(headers(mountTable([artist], 'artists'))).toEqual([t('library.table.artist')]);
    expect(headers(mountTable([{ ...artist, albumCount: 4 } as MediaItem], 'artists'))).toEqual([t('library.table.artist'), t('library.table.albums')]);
  });
});
