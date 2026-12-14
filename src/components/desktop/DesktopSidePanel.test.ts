import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { nextTick, ref } from 'vue';

import { usePlayerPanel } from '@/composables/usePlayerPanel';
import type { Lyrics } from '@/domain';
import { i18n } from '@/i18n';
import { useAudioPlayerStore } from '@/store/audio-player-store';

import DesktopSidePanel from './DesktopSidePanel.vue';

const lyrics = ref<Lyrics | null>(null);
vi.mock('@/composables/useTrackLyrics', () => ({ useTrackLyrics: () => lyrics }));

const mountPanel = () => mount(DesktopSidePanel, {
  global: { plugins: [i18n], stubs: { AudioQueueList: { template: '<div data-test="queue" />' }, AudioLyrics: { template: '<div data-test="lyrics" />' } } },
});

beforeEach(() => {
  setActivePinia(createPinia());
  lyrics.value = null;
  useAudioPlayerStore().isMiniPlayerVisible = true;
});

describe('DesktopSidePanel', () => {
  it('shows the queue list or the lyrics for the open panel', async () => {
    const { toggle } = usePlayerPanel();
    toggle('queue');
    lyrics.value = { synced: false, lines: [] };
    const panel = mountPanel();
    expect(panel.find('[data-test="queue"]').exists()).toBe(true);
    toggle('lyrics');
    await nextTick();
    expect(panel.find('[data-test="lyrics"]').exists()).toBe(true);
  });

  it('shows the empty state when the track has no lyrics', () => {
    usePlayerPanel().close();
    usePlayerPanel().toggle('lyrics');
    expect(mountPanel().text()).toContain(i18n.global.t('audio.noLyrics'));
  });

  it('closes the panel when the player goes away', async () => {
    usePlayerPanel().toggle('queue');
    mountPanel();
    useAudioPlayerStore().isMiniPlayerVisible = false;
    await nextTick();
    expect(usePlayerPanel().panel.value).toBe('none');
  });
});
