import type { BrowserSupport } from '@/domain';

/** Codecs that vary from one browser to another, asked in MP4: the container of files and HLS segments. */
const VIDEO_TYPES = {
  h264: 'video/mp4; codecs="avc1.640033"',
  hevc: 'video/mp4; codecs="hvc1.2.4.L153.B0"', // Main 10: a browser with only 8-bit HEVC would fail on HDR
  vp9: 'video/mp4; codecs="vp09.00.50.08"',
  av1: 'video/mp4; codecs="av01.0.12M.08"',
};
const H264_HIGH_10 = 'video/mp4; codecs="avc1.6E0033"';
const AUDIO_TYPES = {
  aac: 'audio/mp4; codecs="mp4a.40.2"',
  mp3: 'audio/mpeg',
  opus: 'audio/mp4; codecs="opus"',
  flac: 'audio/mp4; codecs="flac"',
  vorbis: 'audio/webm; codecs="vorbis"',
};
/** Music files, by the container names sent to the servers. */
const AUDIO_CONTAINER_TYPES: Record<string, string> = {
  opus: 'audio/ogg; codecs="opus"', 'webm|opus': 'audio/webm; codecs="opus"', mp3: 'audio/mpeg', aac: 'audio/aac',
  'm4a|aac': 'audio/mp4; codecs="mp4a.40.2"', 'm4a|alac': 'audio/mp4; codecs="alac"', 'm4b|aac': 'audio/mp4; codecs="mp4a.40.2"',
  flac: 'audio/flac', webma: 'audio/webm; codecs="vorbis"', 'webm|webma': 'audio/webm; codecs="vorbis"',
  wav: 'audio/wav', ogg: 'audio/ogg; codecs="vorbis"',
};

const plays = (type: string) => document.createElement('video').canPlayType(type) !== '';
const playable = (types: Record<string, string>) => Object.keys(types).filter((codec) => plays(types[codec]));

export function browserSupport(): BrowserSupport {
  return { videoCodecs: playable(VIDEO_TYPES), audioCodecs: playable(AUDIO_TYPES), h264High10: plays(H264_HIGH_10) };
}

export function playableAudioContainers(containers: string[]): string[] {
  return containers.filter((container) => plays(AUDIO_CONTAINER_TYPES[container]));
}

/** Safari and recent Chromium; an <audio> element of Firefox cannot open a playlist. */
export const playsHlsNatively = () => plays('application/vnd.apple.mpegurl');
