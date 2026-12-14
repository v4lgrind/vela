import { describe, expect, it } from 'vitest';

import type { MediaItem } from '@/domain';

import { pickHomeHero, resumeRailItems } from './homeHero';

const item = (id: string) => ({
  id, kind: 'movie', title: id, genres: [], studios: [], images: {}, versions: [], credits: [],
  user: { played: false, playCount: 0, favorite: false, resumePositionMs: 60_000 },
}) as MediaItem;
const a = item('a');
const b = item('b');

describe('pickHomeHero', () => {
  it('picks the most recent resume item', () => {
    expect(pickHomeHero([a, b])).toBe(a);
  });

  it('has no hero when nothing is in progress', () => {
    expect(pickHomeHero([])).toBeNull();
  });
});

describe('resumeRailItems', () => {
  it('drops the hero item from the desktop resume rail', () => {
    expect(resumeRailItems([a, b], a, true)).toEqual([b]);
    expect(resumeRailItems([a], a, true)).toEqual([]);
  });

  it('keeps every resume item below desktop', () => {
    expect(resumeRailItems([a, b], a, false)).toEqual([a, b]);
  });
});
