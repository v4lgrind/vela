import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

import type { Track } from '@/domain';

import { useSongFavorite } from './useSongFavorite';

const { setFavorite, showError, noteFavorite } = vi.hoisted(() => ({ setFavorite: vi.fn(), showError: vi.fn(), noteFavorite: vi.fn() }));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ showError }) }));
vi.mock('@/services/audioPlayerService', () => ({ audioPlayerService: { noteFavorite } }));
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend: { userData: { setFavorite } } }) }));

const song = () => reactive({ id: 't1', user: { favorite: false } }) as unknown as Track;

beforeEach(() => vi.clearAllMocks());

describe('useSongFavorite', () => {
  it('likes at once, saves, and tells the player so its progress reports keep it', async () => {
    setFavorite.mockResolvedValue(undefined);
    const track = song();
    const pending = useSongFavorite().toggle(track);
    expect(track.user.favorite).toBe(true);
    await pending;
    expect(setFavorite).toHaveBeenCalledWith('t1', true);
    expect(noteFavorite).toHaveBeenCalledWith('t1', true);
  });

  it('undoes the like and says so when the server refuses it', async () => {
    setFavorite.mockRejectedValue(new Error('500'));
    const track = song();
    await useSongFavorite().toggle(track);
    expect(track.user.favorite).toBe(false);
    expect(noteFavorite).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalledWith('library.table.likeFailed');
  });
});
