import { computed, watch, type ComputedRef, type Ref } from 'vue';
import { useRoute } from 'vue-router';

import { useAudioPlayerStore } from '@/store/audio-player-store';
import { useSessionStore } from '@/store/session-store';
import { desktopContentStyle } from '@/utils/shellLayout';

import { useDesktopLayout } from './useDesktopLayout';
import { usePlayerPanel } from './usePlayerPanel';

export type DesktopShell = {
  desktop: Ref<boolean>;
  sidebarVisible: ComputedRef<boolean>;
  playerVisible: ComputedRef<boolean>;
  panelOpen: ComputedRef<boolean>;
  style: ComputedRef<Record<string, string>>;
  /** Height the player bar takes, for the sidebar and panel bottoms. */
  playerBarSpace: ComputedRef<string>;
};

/**
 * Desktop shell (>= 1280px): which parts are on screen and the space the page leaves them.
 * The full-screen music player covers the shell instead of removing it, so the page behind
 * keeps its width and scroll position. Call once, from App.
 */
export function useDesktopShell(): DesktopShell {
  const route = useRoute();
  const session = useSessionStore();
  const audioStore = useAudioPlayerStore();
  const { desktop, sidebarWide } = useDesktopLayout();
  const { panel, close } = usePlayerPanel();

  const shellRoute = computed(() => session.isAuthenticated && route.name !== 'login' && route.name !== 'Player');
  const playerVisible = computed(() => shellRoute.value && audioStore.isMiniPlayerVisible);
  const panelOpen = computed(() => playerVisible.value && panel.value !== 'none');

  // Lives as long as App: the panel itself is unmounted before its own watcher could run.
  watch(() => audioStore.isMiniPlayerVisible, (visible) => { if (!visible) close(); });

  const style = computed(() => {
    const s = desktopContentStyle({
      sidebarWide: sidebarWide.value,
      panelOpen: panelOpen.value,
      playerVisible: playerVisible.value,
    });
    return shellRoute.value ? s : { ...s, marginLeft: '0px' };
  });
  const playerBarSpace = computed(() => (playerVisible.value ? style.value.paddingBottom : '0px'));

  return { desktop, sidebarVisible: shellRoute, playerVisible, panelOpen, style, playerBarSpace };
}
