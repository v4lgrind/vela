import { describe, expect, it } from 'vitest';

import { latestOnly } from './latestOnly';

const later = <T>(value: T, ms: number) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

describe('latestOnly', () => {
  it('keeps the answer of the last call when an older one arrives after it', async () => {
    const latest = latestOnly();
    const applied: string[] = [];
    const first = latest(later('saison 1', 20)).then((v) => v !== undefined && applied.push(v));
    const second = latest(later('saison 2', 5)).then((v) => v !== undefined && applied.push(v));
    await Promise.all([first, second]);
    expect(applied).toEqual(['saison 2']);
  });

  it('cancel() drops a call still in flight (page reload)', async () => {
    const latest = latestOnly();
    const pending = latest(later('old', 5));
    latest.cancel();
    expect(await pending).toBeUndefined();
  });
});
