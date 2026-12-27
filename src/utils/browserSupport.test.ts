import { afterEach, describe, expect, it, vi } from 'vitest';

import { browserSupport, playableAudioContainers } from './browserSupport';

function browserPlaying(...types: string[]) {
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation((type) => (types.some((t) => type.includes(t)) ? 'probably' : ''));
}

afterEach(() => vi.restoreAllMocks());

describe('browserSupport', () => {
  it('reports the codecs the browser says it plays', () => {
    browserPlaying('avc1.640033', 'mp4a.40.2', 'audio/mpeg');
    expect(browserSupport()).toEqual({ videoCodecs: ['h264'], audioCodecs: ['aac', 'mp3'], h264High10: false });
  });

  it('adds HEVC where it plays', () => {
    browserPlaying('avc1', 'hvc1', 'mp4a.40.2');
    expect(browserSupport()).toMatchObject({ videoCodecs: ['h264', 'hevc'], h264High10: true });
  });
});

describe('playableAudioContainers', () => {
  it('keeps the formats the browser plays, so the server converts the others', () => {
    browserPlaying('mp4a.40.2', 'audio/mpeg', 'audio/flac');
    expect(playableAudioContainers(['opus', 'mp3', 'm4a|aac', 'm4a|alac', 'flac'])).toEqual(['mp3', 'm4a|aac', 'flac']);
  });
});
