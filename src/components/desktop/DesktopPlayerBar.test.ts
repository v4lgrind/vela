import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { usePlayerPanel } from '@/composables/usePlayerPanel';
import { i18n } from '@/i18n';
import { useAudioPlayerStore } from '@/store/audio-player-store';

import DesktopPlayerBar from './DesktopPlayerBar.vue';

vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend: { imageUrl: () => '', capabilities: {} } }) }));
vi.mock('@/services/audioPlayerService', () => ({ audioPlayerService: { openCastDialog: vi.fn() } }));

const t = (key: string) => i18n.global.t(key);
let store: ReturnType<typeof useAudioPlayerStore>;

function mountBar() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/item/:id', name: 'ItemDetails', component: { template: '<div />' } }] });
  return mount(DesktopPlayerBar, {
    global: { plugins: [router, i18n], stubs: { Slider: true, SleepTimerSheet: true, AirPlayDialog: true } },
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
  store = useAudioPlayerStore();
  store.queue = [{ id: 't1', name: 'Nightcall', artist: 'Kavinsky', albumId: 'a1', albumName: 'OutRun', duration: 258, indexNumber: 1, artists: [{ id: 'ar1', name: 'Kavinsky' }] }];
  store.currentIndex = 0;
  usePlayerPanel().close();
});

describe('DesktopPlayerBar', () => {
  it('shows the track with links to its artist and album', () => {
    const bar = mountBar();
    expect(bar.text()).toContain('Nightcall');
    const hrefs = bar.findAll('a').map((a) => a.attributes('href'));
    expect(hrefs).toEqual(['/item/ar1', '/item/a1']);
  });

  it('play/pause calls the store', async () => {
    const toggle = vi.spyOn(store, 'togglePlayPause').mockImplementation(() => {});
    await mountBar().get(`[aria-label="${t('player.playPause')}"]`).trigger('click');
    expect(toggle).toHaveBeenCalled();
  });

  it('queue button opens the queue panel, a second click closes it', async () => {
    const bar = mountBar();
    const button = bar.get(`[aria-label="${t('audio.queue')}"]`);
    await button.trigger('click');
    expect(usePlayerPanel().panel.value).toBe('queue');
    expect(button.attributes('aria-pressed')).toBe('true');
    await button.trigger('click');
    expect(usePlayerPanel().panel.value).toBe('none');
  });

  it('cover opens the full-screen player', async () => {
    await mountBar().get(`[aria-label="${t('audio.openPlayer')}"]`).trigger('click');
    expect(store.isExpanded).toBe(true);
  });

  it('mute remembers the volume to restore', async () => {
    store.volume = 60;
    const bar = mountBar();
    await bar.get(`[aria-label="${t('audio.mute')}"]`).trigger('click');
    expect(store.volume).toBe(0);
    await bar.get(`[aria-label="${t('audio.unmute')}"]`).trigger('click');
    expect(store.volume).toBe(60);
  });
});
