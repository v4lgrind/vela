import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, expect, it, vi } from 'vitest';

// The whole router is loaded again each time: over 5 s on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

const platform = vi.hoisted(() => ({ isTv: true }));
vi.mock('@/composables/usePlatform', async (original) => ({ ...await original<object>(), usePlatform: () => platform }));
vi.mock('@/store/offline-store', () => ({ useOfflineStore: () => ({ isFullyOnline: true }) }));

const account = (id: string) => ({
  serverId: 's', kind: 'jellyfin' as const, serverName: 'Home', user: { id, name: id }, baseUrl: 'http://x', candidateUrls: [], tokenKey: id, deviceId: 'd',
});

async function launch(isTv: boolean, ...ids: string[]) {
  vi.resetModules();
  platform.isTv = isTv;
  const { useSessionStore: freshStore } = await import('@/store/session-store');
  freshStore().$patch({ connections: ids.map(account), activeKey: ids[0], token: 'tok', legacyMigrated: true });
  const { router } = await import('./index');
  await router.push('/');
  return router;
}

beforeEach(() => {
  setActivePinia(createPinia());
  window.location.hash = '';
});

it('asks who is watching when a television starts Vela with several accounts, once', async () => {
  const router = await launch(true, 'a', 'b');
  expect(router.currentRoute.value).toMatchObject({ name: 'login', query: { switch: 'launch' } });
  await router.replace({ name: 'libraries' });
  await router.push('/login');
  expect(router.currentRoute.value.name).toBe('libraries');
});

it.each([['one account', true, ['a']], ['a phone', false, ['a', 'b']]])('goes straight to the home page with %s', async (_, isTv, ids) => {
  const router = await launch(isTv as boolean, ...(ids as string[]));
  expect(router.currentRoute.value.name).toBe('libraries');
});

it('goes from a channel or an episode to the next one without waiting for the server', async () => {
  const router = await launch(false, 'a');
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down'))));
  await router.push({ name: 'Player', params: { id: 'c1' } });
  const silent = vi.fn(() => new Promise(() => undefined));
  vi.stubGlobal('fetch', silent);
  await router.replace({ name: 'Player', params: { id: 'c2' } });
  expect(router.currentRoute.value.params.id).toBe('c2');
  expect(silent).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
