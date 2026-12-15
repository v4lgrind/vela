import { useI18n } from 'vue-i18n';

import { useToast } from '@/composables/useToast';
import type { Track } from '@/domain';
import { audioPlayerService } from '@/services/audioPlayerService';
import { useSessionStore } from '@/store/session-store';
import { logger } from '@/utils/logger';

/** ♥ in the songs table: shows at once, is undone if the server refuses it. */
export function useSongFavorite() {
  const session = useSessionStore();
  const { t } = useI18n();

  async function toggle(song: Track) {
    const setFavorite = session.backend?.userData.setFavorite;
    if (!setFavorite) return;
    const next = !song.user.favorite;
    song.user.favorite = next;
    try {
      await setFavorite(song.id, next);
      // Jellyfin rewrites the flag with each progress report of the playing track: the player must know.
      audioPlayerService.noteFavorite(song.id, next);
    } catch (e) {
      song.user.favorite = !next;
      logger.error('Favorite failed', e);
      useToast().showError(t('library.table.likeFailed'));
    }
  }

  return { toggle };
}
