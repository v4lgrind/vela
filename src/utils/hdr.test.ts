import { afterEach, describe, expect, it, vi } from 'vitest';

import { hlsVideoPreference, isHdrDisplay } from './hdr';

function stubDynamicRange(high: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(dynamic-range: high)' && high, media: query }));
}

describe('isHdrDisplay', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is true when the screen reports a high dynamic range', () => {
    stubDynamicRange(true);
    expect(isHdrDisplay()).toBe(true);
  });

  it('is false on an SDR screen', () => {
    stubDynamicRange(false);
    expect(isHdrDisplay()).toBe(false);
  });

  it('is false without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(isHdrDisplay()).toBe(false);
  });
});

describe('hlsVideoPreference', () => {
  // Jellyfin's master playlist lists an H.264 SDR variant (server re-encode +
  // tone mapping) next to the HEVC HDR10 one; without a preference hls.js loads
  // the SDR variant even when the screen and the decoder handle HDR.
  it('asks hls.js for the HDR variant on an HDR screen', () => {
    expect(hlsVideoPreference(true)).toEqual({ videoPreference: { preferHDR: true } });
  });

  it('leaves hls.js on its default (the SDR variant) on an SDR screen', () => {
    expect(hlsVideoPreference(false)).toEqual({});
  });
});
