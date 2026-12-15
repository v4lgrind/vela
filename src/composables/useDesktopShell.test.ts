import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { defineComponent, nextTick, reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useAudioPlayerStore } from '@/store/audio-player-store';

import { usePlayerPanel } from './usePlayerPanel';
import { useDesktopShell } from './useDesktopShell';

const session = reactive({ isAuthenticated: true });
vi.mock('@/store/session-store', () => ({ useSessionStore: () => session }));
vi.mock('./useDesktopLayout', () => ({
  useDesktopLayout: () => ({ desktop: { value: true }, sidebarWide: { value: true }, toggleSidebar: vi.fn() }),
}));

async function mountShell(path = '/') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/login', '/player'].map((p) => ({
      path: p, name: p === '/' ? 'libraries' : p === '/login' ? 'login' : 'Player', component: { template: '<div />' },
    })),
  });
  router.push(path);
  await router.isReady();
  let shell!: ReturnType<typeof useDesktopShell>;
  mount(defineComponent({ setup() { shell = useDesktopShell(); return () => null; } }), { global: { plugins: [router] } });
  return shell;
}

beforeEach(() => {
  setActivePinia(createPinia());
  session.isAuthenticated = true;
  usePlayerPanel().close();
  const audio = useAudioPlayerStore();
  audio.isMiniPlayerVisible = true;
  audio.isExpanded = false;
});

describe('useDesktopShell', () => {
  it('keeps the sidebar, bar, panel and page margins while the full-screen player is open', async () => {
    usePlayerPanel().toggle('queue');
    const shell = await mountShell();
    const before = { ...shell.style.value };
    useAudioPlayerStore().isExpanded = true;
    await nextTick();
    expect(shell.sidebarVisible.value).toBe(true);
    expect(shell.playerVisible.value).toBe(true);
    expect(shell.panelOpen.value).toBe(true);
    expect(shell.style.value).toEqual(before);
  });

  it('closes the panel when the player goes away, so it does not reopen with the next track', async () => {
    usePlayerPanel().toggle('queue');
    const shell = await mountShell();
    useAudioPlayerStore().isMiniPlayerVisible = false;
    await nextTick();
    expect(shell.panelOpen.value).toBe(false);
    expect(usePlayerPanel().panel.value).toBe('none');
    expect(shell.style.value.marginRight).toBe('0px');
  });

  it('has no sidebar nor bar on the login page and the video player', async () => {
    for (const path of ['/login', '/player']) {
      const shell = await mountShell(path);
      expect(shell.sidebarVisible.value).toBe(false);
      expect(shell.playerVisible.value).toBe(false);
      expect(shell.style.value.marginLeft).toBe('0px');
    }
  });
});
