import { computed, ref } from 'vue';

import type { Episode } from '@/domain';
import { latestOnly } from '@/utils/latestOnly';

/**
 * Series page (desktop): the open season tab and its episodes. Switching tabs clears the grid at once, so the
 * previous season is never shown (or bulk-downloaded) under the new tab; a late answer for a season left
 * meanwhile is dropped.
 */
export function useSeasonTabs(load: (seasonId: string) => Promise<Episode[]>) {
  const openId = ref<string>();
  /** The season whose episodes are shown: differs from `openId` while it loads. */
  const loadedId = ref<string>();
  const episodes = ref<Episode[]>([]);
  const requests = latestOnly();
  const loading = computed(() => !!openId.value && loadedId.value !== openId.value);

  async function open(seasonId: string) {
    openId.value = seasonId;
    loadedId.value = undefined;
    episodes.value = [];
    const loaded = await requests(load(seasonId));
    if (!loaded) return;
    episodes.value = loaded;
    loadedId.value = seasonId;
  }

  function reset() {
    requests.cancel();
    openId.value = undefined;
    loadedId.value = undefined;
    episodes.value = [];
  }

  return { openId, loadedId, episodes, loading, open, reset };
}
