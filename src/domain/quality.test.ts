import { describe, expect, it } from 'vitest';

import { effectiveBitrateCap } from './quality';

describe('effectiveBitrateCap', () => {
  it('drops a cap the source already fits under (4K preset on a 74.7 Mbps remux)', () => {
    expect(effectiveBitrateCap(80_000_000, 74_735_111)).toBe(0);
  });

  it('keeps a cap below the source bitrate', () => {
    expect(effectiveBitrateCap(20_000_000, 74_735_111)).toBe(20_000_000);
  });

  it('keeps the cap when the source bitrate is unknown', () => {
    expect(effectiveBitrateCap(80_000_000, undefined)).toBe(80_000_000);
  });

  it('stays at Auto (0) whatever the source', () => {
    expect(effectiveBitrateCap(0, 74_735_111)).toBe(0);
  });
});
