import { ref, watch, type Ref } from 'vue';

import type { Lyrics } from '@/domain';
import { useSessionStore } from '@/store/session-store';

/** Lyrics of the given track, null while loading, when it has none or when the server cannot tell. */
export function useTrackLyrics(trackId: Ref<string | undefined>): Ref<Lyrics | null> {
  const session = useSessionStore();
  const lyrics = ref<Lyrics | null>(null);
  watch(trackId, async (id) => {
    lyrics.value = null;
    if (!id) return;
    try {
      const backend = session.backend;
      if (!backend?.capabilities.lyrics) return;
      const found = await backend.music.lyrics(id);
      if (trackId.value === id) lyrics.value = found;
    } catch {
      // Offline, or the server could not be reached.
    }
  }, { immediate: true });
  return lyrics;
}
