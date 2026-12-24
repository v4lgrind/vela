import 'fake-indexeddb/auto';
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { MediaItem } from '@/domain';
import { i18n } from '@/i18n';
import { downloadService } from '@/services/downloadService';
import { buildDownloadedMedia, offlineDatabase } from '@/services/offlineDatabase';
import { useOfflineStore } from '@/store/offline-store';
import { useSessionStore } from '@/store/session-store';

import OfflineLibraryPage from './OfflineLibraryPage.vue';

vi.mock('vue-router', async (actual) => ({ ...(await actual<typeof import('vue-router')>()), RouterLink: RouterLinkStub, useRoute: () => ({ fullPath: '/' }), useRouter: () => ({}) }));
vi.mock('@/composables/useTvFocusRestore', () => ({ useTvFocusRestore: () => {} }));

const film = (title: string): MediaItem => ({
  id: '42', kind: 'movie', title, genres: [], studios: [], images: {}, versions: [], credits: [], user: { played: false, playCount: 0, favorite: false },
});

beforeEach(async () => {
  setActivePinia(createPinia());
  await offlineDatabase.clearAll();
  vi.stubGlobal('confirm', () => true);
});
afterEach(() => vi.unstubAllGlobals());

it("opens this server's titles only, and deletes the right one of two with the same id", async () => {
  await offlineDatabase.addDownload(buildDownloadedMedia(film('Alien'), 'mine', 'a.mkv', 1));
  await offlineDatabase.addDownload(buildDownloadedMedia(film('Dune'), 'other', 'd.mkv', 1));
  useSessionStore().$patch({
    connections: [{ serverId: 'mine', kind: 'plex', serverName: 'S', user: { id: 'u', name: 'U' }, baseUrl: 'https://p', candidateUrls: [], tokenKey: 'k', deviceId: 'd' }], activeKey: 'k',
  });
  useOfflineStore().initialized = true;
  const deleteFile = vi.spyOn(downloadService, 'deleteOfflineFile').mockResolvedValue();
  const wrapper = mount(OfflineLibraryPage, { global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub, LazyImg: true } } });
  await vi.waitFor(() => expect(wrapper.text()).toContain('Dune'));

  const row = (title: string) => wrapper.findAll('li').find((li) => li.text().includes(title))!;
  expect(row('Alien').findComponent(RouterLinkStub).exists()).toBe(true);
  expect(row('Dune').findComponent(RouterLinkStub).exists()).toBe(false);
  expect(row('Dune').text()).toContain(i18n.global.t('downloads.otherServer'));

  await row('Dune').find('button').trigger('click');
  await flushPromises();
  await vi.waitFor(async () => expect((await offlineDatabase.getAllDownloads()).map((d) => d.name)).toEqual(['Alien']));
  expect(deleteFile).toHaveBeenCalledExactlyOnceWith({ serverId: 'other', itemId: '42' });
});
