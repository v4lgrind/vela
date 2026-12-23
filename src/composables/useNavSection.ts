import { computed, ref, watch, type ComputedRef } from 'vue';
import { useRoute } from 'vue-router';

export type NavSection = 'home' | 'library' | 'search' | 'downloads' | 'settings';

const TAB_ROUTES: Record<string, NavSection> = {
  libraries: 'home',
  libraryList: 'library',
  libraryItem: 'library',
  search: 'search',
  offline: 'downloads',
  settings: 'settings',
  logs: 'settings',
};

/**
 * Tab routes own their section; detail routes keep the section stored on their history
 * entry (set when first opened), else inherit the tab they were opened from.
 */
export function resolveNavSection(
  routeName: string | undefined,
  previous: NavSection | null,
  stored?: NavSection,
): NavSection {
  return (routeName && TAB_ROUTES[routeName]) || stored || previous || 'home';
}

/** The library a page belongs to: the open one, or the one a detail page was opened from. None outside the library section. */
export function resolveNavLibrary(
  routeName: string | undefined,
  routeId: string | undefined,
  section: NavSection,
  previous: string | null,
  stored?: string | null,
): string | null {
  if (routeName === 'libraryItem') return routeId ?? null;
  if (section !== 'library' || (routeName && TAB_ROUTES[routeName])) return null;
  return stored ?? previous;
}

// Shared across the app so every consumer agrees on the section we came from.
const lastTab = ref<NavSection | null>(null);
const current = ref<NavSection>('home');
const library = ref<string | null>(null);

/** Id of the library the page belongs to. Kept up to date by `useNavSection`. */
export const navLibrary = computed(() => library.value);

export function useNavSection(): ComputedRef<NavSection> {
  const route = useRoute();
  watch(
    () => route.fullPath,
    () => {
      const stored = window.history.state?.navSection as NavSection | undefined;
      current.value = resolveNavSection(route.name?.toString(), lastTab.value, stored);
      lastTab.value = current.value;
      const storedLibrary = window.history.state?.navLibrary as string | null | undefined;
      library.value = resolveNavLibrary(route.name?.toString(), route.params.id?.toString(), current.value, library.value, storedLibrary);
      // Remember them on this history entry so going back here restores the same tab.
      if (stored !== current.value || (storedLibrary ?? null) !== library.value) {
        window.history.replaceState({ ...window.history.state, navSection: current.value, navLibrary: library.value }, '');
      }
    },
    { immediate: true },
  );
  return computed(() => current.value);
}
