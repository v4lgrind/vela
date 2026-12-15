import type { ImageSize } from '@/domain';

/** Beyond 3x the eye can't tell, and the files get heavy. */
const MAX_DENSITY = 3;
/** Longest edge ever requested: servers won't upscale past the original anyway. */
const MAX_EDGE = 1920;

/**
 * Turns a size in CSS pixels into the size in device pixels to ask the server for,
 * so artwork stays sharp on dense screens (foldables, tablets) instead of being upscaled.
 */
export function deviceImageSize(cssSize: ImageSize, devicePixelRatio = globalThis.devicePixelRatio ?? 1): ImageSize {
  const density = Math.min(Math.max(devicePixelRatio || 1, 1), MAX_DENSITY);
  const longestEdge = Math.max(cssSize.width ?? 0, cssSize.height ?? 0);
  const scale = longestEdge ? Math.min(density, MAX_EDGE / longestEdge) : density;
  const scaled: ImageSize = {};
  if (cssSize.width) scaled.width = Math.round(cssSize.width * scale);
  if (cssSize.height) scaled.height = Math.round(cssSize.height * scale);
  return scaled;
}

/**
 * Home rail artwork, in CSS px. Phones: fixed w-36 posters and w-52 resume cards. Desktop: the fluid
 * rails fill the content width, ~295 px posters and ~423 px resume cards at 2560 px.
 */
export function homeImageSizes(desktop: boolean): { poster: ImageSize; resume: ImageSize } {
  return desktop
    ? { poster: { width: 300, height: 450 }, resume: { width: 448, height: 252 } }
    : { poster: { width: 144, height: 216 }, resume: { width: 208, height: 117 } };
}

/**
 * Detail page rails, in CSS px. Desktop rails fill the content width (round cast photos up to ~200 px, posters as on
 * the home page, squares ~295 px); phones use fixed w-[110px] / w-36 cards. Jellyfin fits maxWidth × maxHeight, so a
 * 2:3 portrait asks for 360 px of height to come back 240 px wide.
 */
export function detailRailSizes(desktop: boolean): { person: ImageSize; poster: ImageSize; square: ImageSize } {
  return desktop
    ? { person: { width: 240, height: 360 }, poster: homeImageSizes(true).poster, square: { width: 300, height: 300 } }
    : { person: { width: 110, height: 165 }, poster: homeImageSizes(false).poster, square: { width: 144, height: 144 } };
}

/**
 * Detail page hero artwork, in CSS px. Phones: 960 px wide. Desktop: the hero spans the content
 * width (~1900 px at 2134, ~2300 at 2560), so ask for the largest edge we ever request.
 */
export function detailHeroSizes(desktop: boolean): { still: ImageSize; backdrop: ImageSize; poster: ImageSize } {
  return desktop
    ? { still: { width: 1920, height: 1080 }, backdrop: { width: 1920, height: 1080 }, poster: { width: 640, height: 960 } }
    : { still: { width: 960, height: 540 }, backdrop: { width: 960, height: 540 }, poster: { width: 640, height: 960 } };
}
