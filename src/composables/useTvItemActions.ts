import { ref } from 'vue';

import type { MediaItem } from '@/domain';

import { useBackend } from './useBackend';

/** State and requests behind `TvItemActions`, for a page that shows each title once. */
export function useTvItemActions() {
  const backend = useBackend();
  /** The title OK is held on: its actions are open. */
  const held = ref<MediaItem | null>(null);

  function hold(item: MediaItem) {
    // Nothing to do with a collection but open it.
    if (item.kind !== 'collection') held.value = item;
  }

  async function setWatched({ id, user }: MediaItem, played: boolean) {
    await backend.value.userData.setPlayed(id, played);
    user.played = played;
    if (played) user.resumePositionMs = undefined;
  }

  async function setFavorite({ id, user }: MediaItem, favorite: boolean) {
    await backend.value.userData.setFavorite?.(id, favorite);
    user.favorite = favorite;
  }

  return { held, hold, setWatched, setFavorite };
}
