import { describe, it, expect } from 'vitest';

import { detailHeroSizes, detailRailSizes, deviceImageSize, homeImageSizes } from './imageSize';

describe('deviceImageSize', () => {
  it('scales CSS pixels by the screen density', () => {
    expect(deviceImageSize({ width: 200, height: 300 }, 2.625)).toEqual({ width: 525, height: 788 });
  });

  it('keeps the size as is on a 1x screen or without a ratio', () => {
    expect(deviceImageSize({ width: 200, height: 300 }, 1)).toEqual({ width: 200, height: 300 });
    expect(deviceImageSize({ width: 200, height: 300 }, 0)).toEqual({ width: 200, height: 300 });
  });

  it('caps the density at 3x', () => {
    expect(deviceImageSize({ width: 100 }, 4)).toEqual({ width: 300 });
  });

  it('caps the longest edge and keeps the aspect ratio', () => {
    expect(deviceImageSize({ width: 960, height: 540 }, 3)).toEqual({ width: 1920, height: 1080 });
  });

  it('leaves an empty size empty (original image)', () => {
    expect(deviceImageSize({}, 3)).toEqual({});
  });
});

describe('homeImageSizes', () => {
  it('phones and tablets: the w-36 poster and w-52 resume card', () => {
    expect(homeImageSizes(false)).toEqual({ poster: { width: 144, height: 216 }, resume: { width: 208, height: 117 } });
  });

  it('desktop: the fluid rail cards at 2560 px (~295 px posters, ~423 px resume cards)', () => {
    const { poster, resume } = homeImageSizes(true);
    expect(poster.width).toBeGreaterThanOrEqual(295);
    expect(resume.width).toBeGreaterThanOrEqual(423);
    expect(poster.height! / poster.width!).toBeCloseTo(1.5);
    expect(resume.width! / resume.height!).toBeCloseTo(16 / 9, 1);
  });
});

describe('detailHeroSizes', () => {
  it('phones and tablets: the 960 px hero still and backdrop, the 640 px poster', () => {
    expect(detailHeroSizes(false)).toEqual({
      still: { width: 960, height: 540 }, backdrop: { width: 960, height: 540 }, poster: { width: 640, height: 960 },
    });
  });

  it('desktop: the hero spans the content width, so ask for the largest image the server gives', () => {
    const { still, backdrop, poster } = detailHeroSizes(true);
    expect(still).toEqual({ width: 1920, height: 1080 });
    expect(backdrop).toEqual({ width: 1920, height: 1080 });
    // The desktop hero shows its own 320 px cover; the poster only backs phones.
    expect(poster).toEqual({ width: 640, height: 960 });
  });
});

describe('detailRailSizes', () => {
  it('desktop: round cast photos ~200 px wide, home-sized posters, 300 px squares', () => {
    // Jellyfin fits maxWidth × maxHeight: a 2:3 portrait needs 360 px of height to come back 240 px wide.
    expect(detailRailSizes(true)).toEqual({
      person: { width: 240, height: 360 }, poster: homeImageSizes(true).poster, square: { width: 300, height: 300 },
    });
  });

  it('phones: the w-[110px] and w-36 cards', () => {
    expect(detailRailSizes(false)).toEqual({
      person: { width: 110, height: 165 }, poster: { width: 144, height: 216 }, square: { width: 144, height: 144 },
    });
  });
});
