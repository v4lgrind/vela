import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';

import type { MediaItem, MediaVersion, PlaybackPlan, PlaybackRequest } from '@/domain';

const release = vi.fn(async () => undefined);
const negotiate = vi.fn();
const backend = { playback: { negotiate, reporter: () => ({ release }) }, authHeaders: () => ({}) };
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend }) }));
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: 'c1' }, query: {} }) }));

import { usePlayerSession } from './usePlayerSession';

const plan = { method: 'transcode', url: 'u', startOffsetMs: 0, liveStreamId: 'ls1' } as PlaybackPlan;
const channel = { id: 'c1', kind: 'channel', title: 'Une HD' } as MediaItem;

function openSession() {
  const scope = effectScope();
  const session = scope.run(() => usePlayerSession(ref(null)))!;
  return { scope, session };
}

beforeEach(() => {
  setActivePinia(createPinia());
  release.mockClear();
  negotiate.mockReset().mockResolvedValue(plan);
});

describe('player session on a TV channel', () => {
  it('asks for a live stream for a channel or a recording under way only', async () => {
    const { session } = openSession();
    await session.negotiate({ native: false });
    session.item.value = channel;
    await session.negotiate({ native: false });
    session.item.value = { id: 'r1', kind: 'movie', title: 'Le journal', isRecording: true } as MediaItem;
    await session.negotiate({ native: false });
    expect(negotiate.mock.calls.map(([request]) => (request as PlaybackRequest).isLive)).toEqual([undefined, true, true]);
    expect(release).not.toHaveBeenCalled();
  });

  it('has a single audio choice: all the streams share one id', () => {
    const { session } = openSession();
    const audio = [{ id: '-1', codec: 'mp2', language: 'fre' }, { id: '-1', codec: 'ac3', language: 'eng' }];
    const source = { id: 's', video: [], audio, subtitles: [] } as unknown as MediaVersion;
    session.parseAudioStreams(source);
    expect(session.audioList.value).toHaveLength(2);
    session.item.value = channel;
    session.parseAudioStreams(source);
    expect(session.audioList.value).toHaveLength(1);
  });

  it('gives the tuner back when the player closes before the stream opens', async () => {
    let answer!: (value: PlaybackPlan) => void;
    negotiate.mockReturnValue(new Promise<PlaybackPlan>((resolve) => { answer = resolve; }));
    const { scope, session } = openSession();
    session.item.value = channel;
    const opening = session.negotiate({ native: false });
    await vi.waitFor(() => expect(negotiate).toHaveBeenCalled());
    scope.stop();
    answer(plan);
    await expect(opening).rejects.toThrow('closed');
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('opens the next channel only once the previous one has given its tuner back', async () => {
    let closed!: () => void;
    const previous = openSession();
    previous.session.item.value = channel;
    previous.session.applyPlan(await previous.session.negotiate({ native: false }));
    release.mockReturnValueOnce(new Promise((resolve) => { closed = () => resolve(undefined); }));
    void previous.session.deleteActiveEncodings();

    const next = openSession();
    next.session.item.value = channel;
    const opening = next.session.negotiate({ native: false });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(negotiate).toHaveBeenCalledTimes(1);
    closed();
    await opening;
    expect(negotiate).toHaveBeenCalledTimes(2);
  });

  it('asks for nothing when the player closes while it waits for the tuner', async () => {
    let closed!: () => void;
    const previous = openSession();
    previous.session.item.value = channel;
    previous.session.applyPlan(await previous.session.negotiate({ native: false }));
    release.mockReturnValueOnce(new Promise((resolve) => { closed = () => resolve(undefined); }));
    void previous.session.deleteActiveEncodings();

    const skipped = openSession();
    skipped.session.item.value = channel;
    const opening = skipped.session.negotiate({ native: false });
    skipped.scope.stop();
    closed();
    await expect(opening).rejects.toThrow('closed');
    expect(negotiate).toHaveBeenCalledTimes(1);
  });
});
