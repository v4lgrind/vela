import { ref, watch, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { useToast } from '@/composables/useToast';
import { audioPlayerService } from '@/services/audioPlayerService';
import { useSessionStore } from '@/store/session-store';
import { logger } from '@/utils/logger';

/**
 * Favorite state of a track on the server. `null` while unknown (loading,
 * offline, or a server without favorites): the button is hidden then.
 * A toggle shows at once and is undone if the server refuses it.
 */
export function useTrackFavorite(trackId: Ref<string | undefined>) {
  const session = useSessionStore();
  const { t } = useI18n();
  const favorite = ref<boolean | null>(null);

  const backend = () => (session.backend?.capabilities.favorites ? session.backend : null);

  watch(trackId, async (id) => {
    favorite.value = null;
    const server = backend();
    if (!id || !server) return;
    try {
      const item = await server.catalog.item(id);
      if (trackId.value === id) favorite.value = item.user.favorite;
    } catch {
      // Offline, or the server could not be reached: no button.
    }
  }, { immediate: true });

  async function toggle() {
    const id = trackId.value;
    const setFavorite = backend()?.userData.setFavorite;
    if (!id || !setFavorite || favorite.value === null) return;
    const next = !favorite.value;
    favorite.value = next;
    try {
      await setFavorite(id, next);
      audioPlayerService.noteFavorite(id, next);
    } catch (e) {
      logger.error('[Favorite] Update failed', e);
      if (trackId.value === id) favorite.value = !next;
      useToast().showError(t('audio.favoriteFailed'));
    }
  }

  return { favorite, toggle };
}
