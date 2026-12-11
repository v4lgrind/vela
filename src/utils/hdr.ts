/** Whether the screen the app runs on displays high dynamic range. */
export function isHdrDisplay(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(dynamic-range: high)').matches === true;
}

/**
 * hls.js options choosing between the variants of a Jellyfin master playlist.
 * For an HDR source Jellyfin lists HEVC HDR10 (video copied) and H.264 SDR
 * (re-encoded and tone mapped by the server); hls.js loads the SDR one unless
 * told to prefer HDR. An SDR screen keeps the server's tone-mapped picture.
 */
export function hlsVideoPreference(hdrDisplay: boolean): { videoPreference?: { preferHDR: true } } {
  return hdrDisplay ? { videoPreference: { preferHDR: true } } : {};
}
