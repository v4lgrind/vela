import { computed, getCurrentScope, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue';

import { usePreferencesStore } from '@/store/preferences-store';

import { usePlatform } from './usePlatform';

/** Desktop layout from this width; the sidebar is wide by default from SIDEBAR_WIDE_FROM. */
const DESKTOP_FROM = 1280;
const SIDEBAR_WIDE_FROM = 1440;

function mediaRef(minWidth: number): Ref<boolean> {
  const mql = window.matchMedia(`(min-width: ${minWidth}px)`);
  const matches = ref(mql.matches);
  const onChange = (e: { matches: boolean }) => { matches.value = e.matches; };
  mql.addEventListener('change', onChange);
  if (getCurrentScope()) onScopeDispose(() => mql.removeEventListener('change', onChange));
  return matches;
}

export interface DesktopLayout {
  desktop: Ref<boolean>;
  sidebarWide: ComputedRef<boolean>;
  toggleSidebar(): void;
}

/** Desktop shell state: whether it is on, and whether the sidebar shows labels (remembered choice). */
export function useDesktopLayout(): DesktopLayout {
  const preferences = usePreferencesStore();
  // Some televisions are that wide too, with a remote instead of a mouse.
  const desktop = usePlatform().isTv ? ref(false) : mediaRef(DESKTOP_FROM);
  const roomy = mediaRef(SIDEBAR_WIDE_FROM);
  const sidebarWide = computed(() =>
    preferences.sidebarMode === 'wide' || (preferences.sidebarMode === 'auto' && roomy.value));
  function toggleSidebar() {
    preferences.sidebarMode = sidebarWide.value ? 'icons' : 'wide';
  }
  return { desktop, sidebarWide, toggleSidebar };
}
