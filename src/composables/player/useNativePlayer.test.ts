import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';

import type { MediaItem, PlaybackPlan, PlaybackRequest } from '@/domain';

type Handler = (data: object) => unknown;
const native = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  start: vi.fn(async (_options: object) => undefined),
  stop: vi.fn(async () => undefined),
}));
vi.mock('@/plugins/NativeVideoPlugin', () => ({
  NativeVideo: {
    start: native.start,
    stop: native.stop,
    nativeLog: vi.fn(async () => undefined),
    addListener: vi.fn(async (event: string, handler: Handler) => { native.handlers[event] = handler; }),
    removeAllListeners: vi.fn(async () => { native.handlers = {}; }),
  },
}));

const back = vi.hoisted(() => vi.fn());
const releases: string[] = [];
const start = vi.fn(async () => undefined);
const negotiate = vi.fn();
const backend = {
  capabilities: { trickplay: true },
  catalog: { item: vi.fn(async () => ({ kind: 'channel' })) },
  playback: {
    negotiate, trickplay: vi.fn(async () => null),
    reporter: (plan: PlaybackPlan) => ({ start, progress: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), release: async () => { releases.push(plan.liveStreamId!); } }),
  },
  authHeaders: () => ({}),
};
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend }) }));
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: 'c1' }, query: {} }), useRouter: () => ({ back, replace: vi.fn() }) }));

import { useNativePlayer } from './useNativePlayer';
import { usePlayerSession } from './usePlayerSession';
import type { SkipIntro } from './useSkipIntro';
import type { StreamInfo } from './useStreamInfo';

function openPlayer() {
  const scope = effectScope();
  return scope.run(() => {
    const session = usePlayerSession(ref(null));
    session.item.value = { id: 'c1', kind: 'channel', title: 'Une HD' } as MediaItem;
    const streamInfo = { buildStreamInfoJson: () => '{}' } as unknown as StreamInfo;
    const skipIntro = { introMs: ref(null), creditsStartMs: ref(null) } as unknown as SkipIntro;
    return { scope, session, player: useNativePlayer(session, streamInfo, skipIntro) };
  })!;
}

beforeEach(() => {
  setActivePinia(createPinia());
  releases.length = 0;
  native.handlers = {};
  native.start.mockClear();
  back.mockClear();
  start.mockReset().mockResolvedValue(undefined);
  let opened = 0;
  negotiate.mockReset().mockImplementation(async () => ({
    method: 'direct-play', url: 'u', startOffsetMs: 0, sessionId: 's', headers: {}, externalSubtitles: [],
    liveStreamId: `ls${++opened}`, version: { id: 'v', video: [], audio: [], subtitles: [] },
  }));
});

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('native player on a TV channel', () => {
  it('converts a picture the device cannot decode: live again, and the first tuner given back', async () => {
    const { session, player } = openPlayer();
    await player.initNativePlayer(undefined, undefined, 'Une HD');
    await native.handlers.videoError({ reason: 'video_codec_unsupported', positionMs: 90_000 });
    expect(session.error.value).toBeNull();
    const request = negotiate.mock.calls[1][0] as PlaybackRequest;
    expect(request).toMatchObject({ isLive: true, startMs: undefined, constraints: { allowDirectPlay: false } });
    expect(releases).toEqual(['ls1']);
    expect(native.start).toHaveBeenCalledTimes(2);
    expect(native.start).toHaveBeenLastCalledWith(expect.objectContaining({ isLive: true, startPositionMs: 0 }));
  });

  it('gives the tuner back when the app is left while the channel opens', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const opening = openPlayer().player.initNativePlayer();
    await vi.advanceTimersByTimeAsync(1000);
    await opening;
    expect(native.start).not.toHaveBeenCalled();
    expect(releases).toEqual(['ls1']);
    expect(back).toHaveBeenCalledTimes(1);

    // A restart: the page is hidden behind the native player that is closing.
    const restarting = openPlayer().player.initNativePlayer();
    await vi.advanceTimersByTimeAsync(300);
    visibility.mockReturnValue('visible');
    await vi.advanceTimersByTimeAsync(700);
    await restarting;
    expect(native.start).toHaveBeenCalledTimes(1);
  });

  it('keeps the title after a quality change, and offers no next episode', async () => {
    const { session, player } = openPlayer();
    session.item.value = { id: 'e8', kind: 'episode', title: 'E8', isRecording: true } as MediaItem;
    await player.initNativePlayer(undefined, undefined, 'Une HD');
    await player.initNativePlayer();
    expect(native.start).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Une HD', nextEpisodeId: '', isLive: true }));
    expect(backend.catalog.item).not.toHaveBeenCalled();
  });

  it('does not open over another page when left while starting', async () => {
    const { scope, player } = openPlayer();
    start.mockImplementation(async () => { scope.stop(); });
    await player.initNativePlayer();
    expect(native.start).not.toHaveBeenCalled();
    expect(native.handlers).toEqual({});
    expect(releases).toEqual(['ls1']);
  });
});
