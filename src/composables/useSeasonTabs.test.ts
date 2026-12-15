import { describe, expect, it } from 'vitest';

import type { Episode } from '@/domain';

import { useSeasonTabs } from './useSeasonTabs';

const eps = (season: string) => [{ id: `${season}-e1` }, { id: `${season}-e2` }] as Episode[];

/** A loader whose answers the test releases by hand. */
function manualLoader() {
  const pending = new Map<string, (episodes: Episode[]) => void>();
  const load = (seasonId: string) => new Promise<Episode[]>((resolve) => pending.set(seasonId, resolve));
  return { load, answer: (seasonId: string) => pending.get(seasonId)!(eps(seasonId)) };
}

describe('useSeasonTabs', () => {
  it('a new tab clears the grid at once: the old season is never shown (nor downloaded) under it', async () => {
    const { load, answer } = manualLoader();
    const tabs = useSeasonTabs(load);
    const first = tabs.open('s1');
    answer('s1');
    await first;
    expect(tabs.loadedId.value).toBe('s1');

    const second = tabs.open('s2');
    expect(tabs.openId.value).toBe('s2');
    expect(tabs.episodes.value).toEqual([]);
    expect(tabs.loadedId.value).toBeUndefined();
    expect(tabs.loading.value).toBe(true);
    answer('s2');
    await second;
    expect(tabs.episodes.value.map((e) => e.id)).toEqual(['s2-e1', 's2-e2']);
    expect(tabs.loadedId.value).toBe('s2');
    expect(tabs.loading.value).toBe(false);
  });

  it('fast switching: a late answer for a season left meanwhile is dropped', async () => {
    const { load, answer } = manualLoader();
    const tabs = useSeasonTabs(load);
    const first = tabs.open('s1');
    const second = tabs.open('s5');
    answer('s5');
    await second;
    answer('s1');
    await first;
    expect(tabs.loadedId.value).toBe('s5');
    expect(tabs.episodes.value[0].id).toBe('s5-e1');
  });

  it('reset (another page) drops what is in flight', async () => {
    const { load, answer } = manualLoader();
    const tabs = useSeasonTabs(load);
    const pending = tabs.open('s1');
    tabs.reset();
    answer('s1');
    await pending;
    expect(tabs.openId.value).toBeUndefined();
    expect(tabs.episodes.value).toEqual([]);
  });

  it('clicking the open tab again keeps the grid (no reload)', async () => {
    let calls = 0;
    const tabs = useSeasonTabs(async (id) => { calls++; return eps(id); });
    await tabs.open('s1');
    await tabs.open('s1');
    expect(calls).toBe(1);
    expect(tabs.episodes.value.map((e) => e.id)).toEqual(['s1-e1', 's1-e2']);
  });

  it('refresh reloads the open season in place (watched marks), without clearing the grid', async () => {
    const { load, answer } = manualLoader();
    const tabs = useSeasonTabs(load);
    const opening = tabs.open('s1');
    answer('s1');
    await opening;
    const refreshing = tabs.refresh();
    expect(tabs.episodes.value).toHaveLength(2);
    expect(tabs.loading.value).toBe(false);
    answer('s1');
    await refreshing;
    expect(tabs.loadedId.value).toBe('s1');
  });

  it('a refresh answering after another tab opened is dropped', async () => {
    const { load, answer } = manualLoader();
    const tabs = useSeasonTabs(load);
    const opening = tabs.open('s1');
    answer('s1');
    await opening;
    const refreshing = tabs.refresh();
    const other = tabs.open('s2');
    answer('s1');
    await refreshing;
    expect(tabs.episodes.value).toEqual([]);
    answer('s2');
    await other;
    expect(tabs.episodes.value.map((e) => e.id)).toEqual(['s2-e1', 's2-e2']);
  });
});
