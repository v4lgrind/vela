import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { i18n } from '@/i18n';
import { useAudioPlayerStore } from '@/store/audio-player-store';

import ExpandedAudioPlayer from './ExpandedAudioPlayer.vue';

vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend: { imageUrl: () => '', capabilities: {} } }) }));
vi.mock('@/services/audioPlayerService', () => ({ audioPlayerService: { openCastDialog: vi.fn() } }));

let store: ReturnType<typeof useAudioPlayerStore>;

function mountSheet() {
  return mount(ExpandedAudioPlayer, {
    global: { plugins: [i18n], stubs: { Slider: true, SleepTimerSheet: true, AirPlayDialog: true, NowPlayingMenu: true, AudioQueueList: true } },
  });
}

function touch(type: string, clientY: number) {
  const event = new Event(type, { cancelable: true }) as TouchEvent;
  Object.defineProperty(event, 'touches', { value: [{ clientY }] });
  return event;
}

beforeEach(() => {
  setActivePinia(createPinia());
  store = useAudioPlayerStore();
  store.isExpanded = true;
});

describe('ExpandedAudioPlayer swipe down', () => {
  it('keeps the page behind from scrolling while the sheet follows the finger', async () => {
    const wrapper = mountSheet();
    const sheet = wrapper.element;
    sheet.dispatchEvent(touch('touchstart', 100));
    const move = touch('touchmove', 160);
    sheet.dispatchEvent(move);
    expect(move.defaultPrevented).toBe(true);
    await wrapper.vm.$nextTick();
    expect((sheet as HTMLElement).style.transform).toBe('translateY(60px)');
  });

  it('lets an upward move scroll natively', () => {
    const sheet = mountSheet().element;
    sheet.dispatchEvent(touch('touchstart', 100));
    const move = touch('touchmove', 40);
    sheet.dispatchEvent(move);
    expect(move.defaultPrevented).toBe(false);
  });

  it('collapses past the threshold and keeps the offset for the slide-out', async () => {
    const wrapper = mountSheet();
    const sheet = wrapper.element as HTMLElement;
    sheet.dispatchEvent(touch('touchstart', 100));
    sheet.dispatchEvent(touch('touchmove', 300));
    sheet.dispatchEvent(touch('touchend', 300));
    await wrapper.vm.$nextTick();
    expect(store.isExpanded).toBe(false);
    expect(sheet.style.transform).toBe('translateY(200px)');
  });

  it('springs back under the threshold', async () => {
    const wrapper = mountSheet();
    const sheet = wrapper.element as HTMLElement;
    sheet.dispatchEvent(touch('touchstart', 100));
    sheet.dispatchEvent(touch('touchmove', 150));
    sheet.dispatchEvent(touch('touchend', 150));
    await wrapper.vm.$nextTick();
    expect(store.isExpanded).toBe(true);
    expect(sheet.style.transform).toBe('translateY(0px)');
  });
});
