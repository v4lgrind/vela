import type { Component } from 'vue';
import { Clapperboard, Disc3, Film, Library, ListMusic, Music, Tv, User } from 'lucide-vue-next';

import type { ItemKind } from '@/domain';

/** Icon of the quiet tile shown while an item has no artwork (missing or failed to load). */
const PLACEHOLDER_ICONS: Record<ItemKind, Component> = {
  movie: Film,
  collection: Library,
  series: Tv,
  season: Tv,
  episode: Clapperboard,
  album: Disc3,
  playlist: ListMusic,
  track: Music,
  artist: User,
  person: User,
  channel: Tv,
  other: Clapperboard,
};

export function placeholderIcon(kind?: ItemKind): Component {
  return PLACEHOLDER_ICONS[kind ?? 'other'] ?? Clapperboard;
}
