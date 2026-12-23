import { describe, expect, it } from 'vitest';

import { toStreamMarkers } from './streamMarkers';

describe('toStreamMarkers', () => {
  const intro = { startMs: 30_000, endMs: 90_000 };

  it('keeps the positions of a stream that starts at the beginning', () => {
    expect(toStreamMarkers(intro, 1_260_000, 0)).toEqual({ introStartMs: 30_000, introEndMs: 90_000, creditsStartMs: 1_260_000 });
  });

  it('follows a stream the server cut at the resume point', () => {
    expect(toStreamMarkers(intro, 1_260_000, 60_000)).toEqual({ introStartMs: 0, introEndMs: 30_000, creditsStartMs: 1_200_000 });
  });

  it('forgets an intro that is already over, and what the server does not know', () => {
    expect(toStreamMarkers(intro, -1, 600_000)).toEqual({ introStartMs: -1, introEndMs: -1, creditsStartMs: -1 });
    expect(toStreamMarkers(null, 1_260_000, 1_300_000)).toEqual({ introStartMs: -1, introEndMs: -1, creditsStartMs: 0 });
  });
});
