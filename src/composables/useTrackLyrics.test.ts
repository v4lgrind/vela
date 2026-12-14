import { describe, it, expect, vi, beforeEach } from 'vitest';
import { nextTick, ref } from 'vue';

import type { Lyrics } from '@/domain';

import { useTrackLyrics } from './useTrackLyrics';

const lyricsFn = vi.fn();
const backend = { capabilities: { lyrics: true }, music: { lyrics: lyricsFn } };
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend }) }));

const song = (text: string): Lyrics => ({ synced: false, lines: [{ text } as Lyrics['lines'][number]] });
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  lyricsFn.mockReset();
  backend.capabilities.lyrics = true;
});

describe('useTrackLyrics', () => {
  it('stays null when the server has no lyrics capability', async () => {
    backend.capabilities.lyrics = false;
    const lyrics = useTrackLyrics(ref('t1'));
    await flush();
    expect(lyrics.value).toBeNull();
    expect(lyricsFn).not.toHaveBeenCalled();
  });

  it('loads the lyrics of the current track', async () => {
    lyricsFn.mockResolvedValue(song('hello'));
    const lyrics = useTrackLyrics(ref('t1'));
    await flush();
    expect(lyricsFn).toHaveBeenCalledWith('t1');
    expect(lyrics.value).toEqual(song('hello'));
  });

  it('ignores a late answer for a track that is no longer current', async () => {
    let answerFirst!: (l: Lyrics) => void;
    lyricsFn.mockImplementationOnce(() => new Promise((r) => { answerFirst = r; }));
    lyricsFn.mockResolvedValueOnce(song('second'));
    const id = ref<string | undefined>('t1');
    const lyrics = useTrackLyrics(id);
    id.value = 't2';
    await nextTick();
    await flush();
    answerFirst(song('first'));
    await flush();
    expect(lyrics.value).toEqual(song('second'));
  });
});
