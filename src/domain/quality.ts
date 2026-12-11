/**
 * The bitrate cap worth sending to the server. A cap the source already fits
 * under changes nothing but would force a full re-encode (e.g. the 4K preset,
 * 80 Mbps, on a 75 Mbps remux: HEVC HDR10 re-encoded to H.264 SDR).
 * 0 means no cap (Auto).
 */
export function effectiveBitrateCap(cap: number, sourceBitrate: number | undefined): number {
  if (cap <= 0) return 0;
  if (sourceBitrate && sourceBitrate <= cap) return 0;
  return cap;
}
