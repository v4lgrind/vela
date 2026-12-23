import { createPinia, setActivePinia } from 'pinia';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

import { usePreferencesStore } from '@/store/preferences-store';

import { useDesktopLayout } from './useDesktopLayout';

const platform = vi.hoisted(() => ({ isTv: false }));
vi.mock('./usePlatform', () => ({ usePlatform: () => platform }));

/** Fake matchMedia answering `(min-width: Npx)` queries for a given window width. */
function stubWidth(initial: number) {
  let width = initial;
  const queries: { min: number; mql: { matches: boolean }; listener?: (e: { matches: boolean }) => void }[] = [];
  vi.stubGlobal('matchMedia', vi.fn((query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    const entry: (typeof queries)[number] = { min, mql: { matches: width >= min } };
    const mql = Object.assign(entry.mql, {
      addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => { entry.listener = cb; },
      removeEventListener: vi.fn(),
    });
    queries.push(entry);
    return mql;
  }));
  return (next: number) => {
    width = next;
    for (const q of queries) {
      q.mql.matches = width >= q.min;
      q.listener?.({ matches: q.mql.matches });
    }
  };
}

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => vi.unstubAllGlobals());

describe('useDesktopLayout', () => {
  it('is not desktop below 1280 px', () => {
    stubWidth(1279);
    expect(useDesktopLayout().desktop.value).toBe(false);
  });

  it('auto mode: wide sidebar from 1440 px, icons from 1280 to 1439 px', () => {
    stubWidth(1440);
    expect(useDesktopLayout().sidebarWide.value).toBe(true);
    stubWidth(1300);
    const layout = useDesktopLayout();
    expect(layout.desktop.value).toBe(true);
    expect(layout.sidebarWide.value).toBe(false);
  });

  it('toggleSidebar forces the opposite of what is shown and remembers it', () => {
    stubWidth(1300);
    const layout = useDesktopLayout();
    layout.toggleSidebar();
    expect(usePreferencesStore().sidebarMode).toBe('wide');
    expect(layout.sidebarWide.value).toBe(true);
    layout.toggleSidebar();
    expect(usePreferencesStore().sidebarMode).toBe('icons');
    expect(layout.sidebarWide.value).toBe(false);
  });

  it('switches desktop on and off when the media query changes', () => {
    const resize = stubWidth(1200);
    const layout = useDesktopLayout();
    expect(layout.desktop.value).toBe(false);
    resize(1600);
    expect(layout.desktop.value).toBe(true);
    expect(layout.sidebarWide.value).toBe(true);
    resize(1000);
    expect(layout.desktop.value).toBe(false);
  });

  it('stays off on a television, however wide', () => {
    stubWidth(1920);
    platform.isTv = true;
    expect(useDesktopLayout().desktop.value).toBe(false);
    platform.isTv = false;
    expect(useDesktopLayout().desktop.value).toBe(true);
  });
});
