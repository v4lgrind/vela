import { describe, expect, it } from 'vitest';

import type { MediaVersion, SubtitleStream } from '@/domain';
import type { SubtitleTrack } from '@/types/player';

import { createSubtitleTracks, isBurnInSubtitleStream, parseSavedBurnInSubtitleIndex, serverSubtitleIndexFor } from './subtitleTracks';

const subtitle = (id: string, extra: Partial<SubtitleStream> = {}): SubtitleStream => ({
  id, isDefault: false, isForced: false, isHearingImpaired: false, isExternal: false, format: 'text', ...extra,
});
const version = (subtitles: SubtitleStream[]): MediaVersion => ({ id: 'v', video: [], audio: [], subtitles });
const VTT = 'https://jellyfin.example.test/Videos/item-id/source-id/Subtitles/5/0/Stream.vtt';

describe('createSubtitleTracks', () => {
  it('keeps PGS streams as burn-in choices without inventing a sidecar URL', () => {
    const pgs = subtitle('3', { codec: 'PGSSUB', language: 'fra', title: 'PGS French Complets - PGSSUB', format: 'image' });
    expect(createSubtitleTracks(version([pgs]), [])).toEqual([{
      index: 3, language: 'fra', label: 'PGS French Complets - PGSSUB', playbackMode: 'burn-in', deliveryUrl: undefined,
      deliveryFormat: undefined, isExternalFile: false, format: 'image',
    }]);
  });

  it('uses the server sidecar URL for text streams it serves', () => {
    const tracks = createSubtitleTracks(version([subtitle('5', { language: 'eng' })]), [{ streamId: '5', url: VTT, format: 'vtt' }]);
    expect(tracks[0]).toMatchObject({ index: 5, playbackMode: 'external', deliveryUrl: VTT, deliveryFormat: 'vtt', label: 'ENG' });
  });

  it('falls back to burn-in for a text stream the server does not serve as a sidecar', () => {
    expect(createSubtitleTracks(version([subtitle('4')]), [])[0].playbackMode).toBe('burn-in');
  });

  it('labels forced tracks without a title', () => {
    expect(createSubtitleTracks(version([subtitle('6', { language: 'fra', isForced: true })]), [])[0].label).toBe('FRA (Forced)');
  });
});

describe('isBurnInSubtitleStream', () => {
  it('treats image subtitles as burn-in before negotiation', () => {
    expect(isBurnInSubtitleStream({ format: 'image' })).toBe(true);
    expect(isBurnInSubtitleStream({ format: 'text' })).toBe(false);
  });
});

describe('parseSavedBurnInSubtitleIndex', () => {
  it('returns only valid persisted burn-in stream indexes', () => {
    expect(parseSavedBurnInSubtitleIndex('burn-in:3')).toBe(3);
    expect(parseSavedBurnInSubtitleIndex('French')).toBeNull();
    expect(parseSavedBurnInSubtitleIndex('off')).toBeNull();
    expect(parseSavedBurnInSubtitleIndex('burn-in:nope')).toBeNull();
  });
});

describe('serverSubtitleIndexFor', () => {
  // E2E Movie: one embedded text track (2) and a French .srt beside the file (3).
  const tracks: SubtitleTrack[] = [
    { index: 2, language: 'eng', label: 'ENG', playbackMode: 'external', isExternalFile: false, format: 'text' },
    { index: 3, language: 'fre', label: 'FRE - External', playbackMode: 'external', isExternalFile: true, format: 'text' },
  ];
  // Raw direct play: ExoPlayer reads the embedded track, the .srt is a sidecar.
  const native = [{ groupIndex: 3, label: 'en' }, { groupIndex: 4, label: 'FRE - External' }];

  it('maps a sidecar by the label it was given', () => {
    expect(serverSubtitleIndexFor(tracks, native, 4, ['FRE - External'])).toBe(3);
  });

  it('maps an embedded track by its position among embedded streams', () => {
    expect(serverSubtitleIndexFor(tracks, native, 3, ['FRE - External'])).toBe(2);
  });

  it('refuses to guess when the embedded lists differ or the group is unknown', () => {
    expect(serverSubtitleIndexFor(tracks, [{ groupIndex: 3, label: 'en' }, { groupIndex: 5, label: 'de' }], 3, [])).toBeUndefined();
    expect(serverSubtitleIndexFor(tracks, native, 9, ['FRE - External'])).toBeUndefined();
  });
});
