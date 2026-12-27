import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';

import type { MediaItem, PlaybackRequest } from '@/domain';

const hls = vi.hoisted(() => ({ onManifest: undefined as undefined | (() => void) }));
vi.mock('hls.js', () => {
  class Hls {
    static isSupported = () => true;
    static Events = { MANIFEST_PARSED: 'manifest', ERROR: 'error' };
    static DefaultConfig = { loader: class {} };
    loadSource() {}
    attachMedia() {}
    destroy() {}
    on(event: string, handler: () => void) { if (event === 'manifest') hls.onManifest = handler; }
  }
  return { default: Hls };
});

const negotiate = vi.fn();
const report = vi.fn(async () => undefined);
const backend = { playback: { negotiate, reporter: () => ({ start: report, progress: report, stop: report, release: report }) }, authHeaders: () => ({}) };
vi.mock('@/store/session-store', () => ({ useSessionStore: () => ({ backend }) }));
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: 'c1' }, query: {} }) }));

import type { PlayerControls } from './usePlayerControls';
import { usePlayerSession } from './usePlayerSession';
import { useWebPlayer } from './useWebPlayer';

async function play(item: object) {
  const video = document.createElement('video');
  video.play = async () => undefined;
  video.pause = () => undefined;
  video.load = () => undefined;
  const videoEl = ref<HTMLVideoElement | null>(video);
  const controls = { qualityMenuOpen: ref(false), showSeekFeedback: vi.fn() } as unknown as PlayerControls;
  const { session, player } = effectScope().run(() => {
    const session = usePlayerSession(videoEl);
    session.item.value = item as MediaItem;
    return { session, player: useWebPlayer(session, controls, videoEl, false) };
  })!;
  await player.initPlayer();
  session.duration.value = 600;
  video.currentTime = 90;
  return { video, player, session };
}

beforeEach(() => {
  setActivePinia(createPinia());
  negotiate.mockReset().mockResolvedValue({
    method: 'transcode', url: 'u.m3u8', startOffsetMs: 0, sessionId: 's', headers: {}, externalSubtitles: [],
    version: { id: 'v', video: [], audio: [], subtitles: [] },
  });
});

describe('web player on a TV channel', () => {
  it('cannot be seeked, unlike a movie', async () => {
    const live = await play({ id: 'c1', kind: 'channel', title: 'Une HD' });
    live.player.seek(300);
    live.player.doubleTapSeek(10);
    expect(live.video.currentTime).toBe(90);
    const movie = await play({ id: 'm1', kind: 'movie', title: 'Film' });
    movie.player.seek(300);
    expect(movie.video.currentTime).toBe(300);
  });

  it('starts at the live picture again after a quality change, unlike a movie', async () => {
    for (const [item, position] of [[{ id: 'c1', kind: 'channel' }, 0], [{ id: 'm1', kind: 'movie' }, 90]] as const) {
      const { video, player } = await play(item);
      await player.switchQuality(position ? 4_000_000 : 8_000_000);
      video.currentTime = 0; // a new stream
      hls.onManifest!();
      expect(video.currentTime).toBe(position);
    }
    expect((negotiate.mock.calls[1][0] as PlaybackRequest).isLive).toBe(true);
  });
});

describe('a file the browser refuses', () => {
  const direct = { method: 'direct-play', url: 'http://s/file.mp4', mediaElementUrl: 'http://s/file.mp4?token=t', startOffsetMs: 0, sessionId: 's', headers: {}, externalSubtitles: [], version: { id: 'v', video: [], audio: [], subtitles: [] } };
  const movie = { id: 'm1', kind: 'movie', title: 'Film' };

  it('plays the raw file with the token in its address', async () => {
    negotiate.mockResolvedValue(direct);
    const { video } = await play(movie);
    expect(video.src).toBe('http://s/file.mp4?token=t');
  });

  it('is asked again converted, once, from the same position', async () => {
    negotiate.mockResolvedValueOnce(direct);
    const { player } = await play(movie);
    await player.onVideoError();
    expect(negotiate).toHaveBeenCalledTimes(2);
    expect(negotiate.mock.calls[1][0]).toMatchObject({ startMs: 90_000, constraints: { allowDirectPlay: false } });
  });

  it('shows an error when the converted stream fails too', async () => {
    negotiate.mockResolvedValue(direct);
    const { player, session } = await play(movie);
    await player.onVideoError();
    await player.onVideoError();
    expect(negotiate).toHaveBeenCalledTimes(2);
    expect(session.error.value).toBeTruthy();
    expect(session.isLoading.value).toBe(false);
  });
});
