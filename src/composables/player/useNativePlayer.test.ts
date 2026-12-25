import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';

import type { MediaItem, PlaybackPlan, PlaybackRequest } from '@/domain';

type Handler = (data: object) => unknown;
const native = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  start: vi.fn(async (_options: object) => undefined),
  stop: vi.fn(async () => undefined),
  updateStreamInfo: vi.fn(async (_options: { streamInfo: string }) => undefined),
}));
vi.mock('@/plugins/NativeVideoPlugin', () => ({
  NativeVideo: {
    start: native.start,
    stop: native.stop,
    updateStreamInfo: native.updateStreamInfo,
    updateQualityPresets: vi.fn(async () => undefined),
    nativeLog: vi.fn(async () => undefined),
    addListener: vi.fn(async (event: string, handler: Handler) => { native.handlers[event] = handler; }),
    removeAllListeners: vi.fn(async () => { native.handlers = {}; }),
  },
}));

const back = vi.hoisted(() => vi.fn());
const releases: string[] = [];
const start = vi.fn(async () => undefined);
const negotiate = vi.fn();
const streamInfo = vi.fn();
const zap = vi.fn();
const backend = {
  capabilities: { trickplay: true },
  catalog: { item: vi.fn(async () => ({ kind: 'channel' })) },
  playback: {
    negotiate, streamInfo, trickplay: vi.fn(async () => null),
    reporter: (plan: PlaybackPlan) => ({ start, progress: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), release: async () => { releases.push(plan.liveStreamId!); } }),
  },
  authHeaders: () => ({}),
};
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend }) }));
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: 'c1' }, query: {} }), useRouter: () => ({ back, replace: vi.fn() }) }));

import { useNativePlayer } from './useNativePlayer';
import { usePlayerSession } from './usePlayerSession';
import type { ChannelZapping } from './useChannelZapping';
import type { SkipIntro } from './useSkipIntro';
import { useStreamInfo } from './useStreamInfo';

function openPlayer() {
  const scope = effectScope();
  return scope.run(() => {
    const session = usePlayerSession(ref(null));
    session.item.value = { id: 'c1', kind: 'channel', title: 'Une HD' } as MediaItem;
    const streamInfo = useStreamInfo(session);
    const zapping = { canZap: ref(true), zap } as unknown as ChannelZapping;
    const skipIntro = { introMs: ref(null), creditsStartMs: ref(null) } as unknown as SkipIntro;
    return { scope, session, player: useNativePlayer(session, streamInfo, skipIntro, zapping) };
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
    liveStreamId: `ls${++opened}`, transcodeReasons: [], version: { id: 'v', video: [], audio: [], subtitles: [] },
  }));
});

afterEach(() => { vi.restoreAllMocks(); });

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
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await openPlayer().player.initNativePlayer();
    expect(native.start).not.toHaveBeenCalled();
    expect(releases).toEqual(['ls1']);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('keeps the title after a quality change, and offers no next episode', async () => {
    const { session, player } = openPlayer();
    session.item.value = { id: 'e8', kind: 'episode', title: 'E8', isRecording: true } as MediaItem;
    await player.initNativePlayer(undefined, undefined, 'Une HD');
    await player.initNativePlayer();
    expect(native.start).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Une HD', nextEpisodeId: '', isLive: true }));
    expect(backend.catalog.item).not.toHaveBeenCalled();
  });

  it('hands the change of channel over to the page', async () => {
    await openPlayer().player.initNativePlayer();
    expect(native.start).toHaveBeenLastCalledWith(expect.objectContaining({ canChangeChannel: true }));
    await native.handlers.channelStep({ step: -1 });
    expect(zap).toHaveBeenCalledWith(-1);
    expect(native.handlers).toEqual({});
  });

  it('says why the server converts: at once, then with the details once it runs', async () => {
    negotiate.mockResolvedValue({
      method: 'transcode', url: 'u.m3u8', startOffsetMs: 0, sessionId: 's', headers: {}, externalSubtitles: [], liveStreamId: 'ls1',
      transcodeReasons: ['AudioCodecNotSupported', 'InterlacedVideoNotSupported'], version: { id: 'v', video: [{ id: '-1', codec: 'h264' }], audio: [], subtitles: [] },
    });
    streamInfo.mockResolvedValue({ videoCodec: 'h264', isVideoDirect: false, isAudioDirect: true, transcodeReasons: ['AudioCodecNotSupported', 'InterlacedVideoNotSupported'] });
    await openPlayer().player.initNativePlayer();
    const started = native.start.mock.calls[0][0] as { streamInfo: string };
    expect(JSON.parse(started.streamInfo)).toMatchObject({ transcodeReason: 'AudioCodecNotSupported, InterlacedVideoNotSupported' });
    await native.handlers.tracksReady({ tracks: '{}' });
    await vi.waitFor(() => expect(native.updateStreamInfo).toHaveBeenCalled());
    expect(JSON.parse(native.updateStreamInfo.mock.calls[0][0].streamInfo)).toMatchObject({ transcodeReason: 'AudioCodecNotSupported, InterlacedVideoNotSupported', isVideoDirect: false });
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

describe('restarting the native player on a film', () => {
  async function openFilm() {
    const { session, player } = openPlayer();
    session.item.value = { id: 'm1', kind: 'movie', title: 'Film' } as MediaItem;
    await player.initNativePlayer(undefined, undefined, 'Film');
  }
  const progress = (isPaused: boolean) => native.handlers.progress({ positionMs: 20_000, durationMs: 90_000, isPaused });
  const restarts: Record<string, () => unknown> = {
    audio: () => native.handlers.audioSwitchJellyfin({ jellyfinIndex: 3 }),
    subtitle: () => native.handlers.subtitleSelected({ groupIndex: -1, label: '', burnInSubtitleIndex: 4 }),
    quality: () => {
      // The closing player pauses itself, then says it stopped.
      native.stop.mockImplementationOnce(async () => {
        native.handlers.progress?.({ positionMs: 20_000, durationMs: 90_000, isPaused: true });
        native.handlers.stopped?.({ positionMs: 20_000, durationMs: 90_000 });
        return undefined;
      });
      return native.handlers.qualitySelected({ bitrate: 1_000_000 });
    },
  };

  it.each(Object.keys(restarts))('stays paused after a change of %s', async (kind) => {
    await openFilm();
    progress(true);
    await restarts[kind]();
    await vi.waitFor(() => expect(native.start).toHaveBeenCalledTimes(2));
    expect(native.start).toHaveBeenLastCalledWith(expect.objectContaining({ startPaused: true }));
  });

  it.each(Object.keys(restarts))('keeps playing after a change of %s', async (kind) => {
    await openFilm();
    progress(false);
    await restarts[kind]();
    await vi.waitFor(() => expect(native.start).toHaveBeenCalledTimes(2));
    expect(native.start).toHaveBeenLastCalledWith(expect.objectContaining({ startPaused: false }));
  });
});
