import type { MediaBackend } from '@/domain';
import { logger } from '@/utils/logger';

import { offlineDatabase, type ProgressOwner } from './offlineDatabase';
import { offlineDetection } from './offlineDetection';

const MS_PER_SECOND = 1000;

/**
 * Pushes watch progress saved offline to the signed-in server when back
 * online. The server decides who wins (see `userData.pushOfflineProgress`).
 */
class SyncService {
  private isSyncing = false;

  /** `owner`: the account `backend` is signed in to; progress of any other account waits for it. */
  async syncWatchProgress(
    backend: MediaBackend,
    owner: ProgressOwner,
  ): Promise<{ synced: number; failed: number; kept: number }> {
    const result = { synced: 0, failed: 0, kept: 0 };
    if (this.isSyncing || !offlineDetection.isFullyOnline) return result;
    this.isSyncing = true;
    try {
      const unsynced = await offlineDatabase.getUnsyncedProgress(owner);
      for (const progress of unsynced) {
        try {
          const outcome = await backend.userData.pushOfflineProgress({
            itemId: progress.itemId,
            positionMs: Math.round(progress.position * MS_PER_SECOND),
            played: progress.completed,
            lastPlayedAtMs: progress.lastWatched,
          });
          await offlineDatabase.markProgressSynced(progress);
          if (outcome === 'kept') result.kept++;
          else result.synced++;
        } catch (error) {
          logger.error(`[SyncService] Failed to sync ${progress.itemId}:`, error);
          result.failed++;
        }
      }
    } catch (error) {
      logger.error('[SyncService] Sync failed:', error);
    } finally {
      this.isSyncing = false;
    }
    return result;
  }

  get isInProgress(): boolean {
    return this.isSyncing;
  }
}

export const syncService = new SyncService();
