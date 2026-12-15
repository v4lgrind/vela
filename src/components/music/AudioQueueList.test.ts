import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { i18n } from '@/i18n';
import { useAudioPlayerStore, type AudioTrack } from '@/store/audio-player-store';

import AudioQueueList from './AudioQueueList.vue';

vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend: { imageUrl: () => '' } }) }));

const track = (n: number): AudioTrack => ({
  id: `t${n}`, name: `Song ${n}`, artist: 'Artist', albumId: 'a', albumName: 'Album', duration: 200 + n, indexNumber: n,
});

let store: ReturnType<typeof useAudioPlayerStore>;
beforeEach(() => {
  setActivePinia(createPinia());
  store = useAudioPlayerStore();
  store.queue = [track(0), track(1), track(2), track(3)];
  store.currentIndex = 1;
});

const mountList = (variant?: 'sheet' | 'panel') =>
  mount(AudioQueueList, { props: variant ? { variant } : {}, global: { plugins: [i18n] } });

describe('AudioQueueList', () => {
  it('panel: shows the current track under "now playing" and only the next ones under "up next"', () => {
    const rows = mountList('panel').findAll('[data-queue-row]');
    expect(rows).toHaveLength(3);
    expect(rows[0].text()).toContain('Song 1');
    expect(rows[1].text()).toContain('Song 2');
    const text = mountList('panel').text();
    expect(text).toContain(i18n.global.t('audio.nowPlaying'));
    expect(text).toContain(i18n.global.t('audio.upNext'));
  });

  it('panel: clicking an upcoming row jumps to it', async () => {
    const jumpTo = vi.spyOn(store, 'jumpTo').mockImplementation(() => {});
    await mountList('panel').findAll('[data-queue-row]')[1].trigger('click');
    expect(jumpTo).toHaveBeenCalledWith(2);
  });

  it('sheet: lists the whole queue like before', () => {
    expect(mountList().findAll('[data-queue-row]')).toHaveLength(4);
  });
});
