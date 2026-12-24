import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Library } from '@/domain';

import { useLibrariesStore } from './libraries-store';

const libraries = vi.fn();
const session = { activeKey: 'a', backend: { catalog: { libraries } } };
vi.mock('./session-store', () => ({ useSessionStore: () => session }));

beforeEach(() => setActivePinia(createPinia()));

describe('libraries store', () => {
  it('files a late answer under the account that asked', async () => {
    const mine = [{ id: 'l1', title: 'Films', kind: 'movies', images: {} }] as Library[];
    let answer!: (value: Library[]) => void;
    libraries.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const store = useLibrariesStore();
    const asked = store.refresh();
    session.activeKey = 'b';
    answer(mine);
    await asked;
    expect(store.byAccount).toEqual({ a: mine });
  });
});
