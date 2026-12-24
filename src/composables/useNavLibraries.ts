import { Clapperboard, Film, Folder, Music, RadioTower, Tv } from 'lucide-vue-next';
import { computed, type Component, type ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import type { LibraryKind } from '@/domain';
import { useLibrariesStore } from '@/store/libraries-store';

const KIND_ICONS: Record<LibraryKind, Component> = { movies: Film, shows: Tv, music: Music, livetv: RadioTower, mixed: Clapperboard, other: Folder };

export type NavLibrary = { id: string; title: string; kind: LibraryKind; icon: Component; active: boolean };

/** The libraries as side menu entries; `active` is the library whose grid is open. */
export function useNavLibraries(): ComputedRef<NavLibrary[]> {
  const { locale } = useI18n();
  const route = useRoute();
  const librariesStore = useLibrariesStore();
  const openId = computed(() => (route.name === 'libraryItem' ? String(route.params.id) : null));
  // Alphabetical, in the app language (accents and case ignored): the server's order is arbitrary.
  const byTitle = computed(() => new Intl.Collator(locale.value, { sensitivity: 'base', numeric: true }));
  return computed(() => [...librariesStore.libraries]
    .sort((a, b) => byTitle.value.compare(a.title, b.title))
    .map(({ id, title, kind }) => ({ id, title, kind, icon: KIND_ICONS[kind] ?? Folder, active: openId.value === id })));
}
