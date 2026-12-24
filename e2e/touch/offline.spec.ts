import { expect, fillSignIn, goTo, openItem, signIn, test } from '../support/fixtures';
import { itemOf, jellyfinEnv } from '../support/jellyfin';

test('downloads and progress of the first database survive the update', async ({ page, user }) => {
  await page.goto('/');
  await expect(page.locator('#serverUrl')).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('JellyfinOffline', 1);
    request.onupgradeneeded = () => {
      const downloads = request.result.createObjectStore('downloads', { keyPath: 'itemId' });
      for (const index of ['type', 'seriesId', 'seasonId', 'downloadDate', 'albumId']) downloads.createIndex(index, index);
      downloads.put({ itemId: 'old', type: 'Movie', name: 'Kept Movie', filePath: 'kept.mkv', fileSize: 1024, downloadDate: 1, jellyfinItem: { Id: 'old', Name: 'Kept Movie', Type: 'Movie' } });
      const progress = request.result.createObjectStore('watchProgress', { keyPath: 'itemId' });
      for (const index of ['synced', 'lastWatched']) progress.createIndex(index, index);
      progress.put({ itemId: 'old', position: 30, duration: 100, percentage: 30, completed: false, lastWatched: 1, synced: true });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  }));

  await fillSignIn(page, user);
  await expect(page).toHaveURL(/#\/libraries$/);
  await goTo(page, '/offline');
  await expect(page.getByText('Kept Movie')).toBeVisible();

  const progress = () => page.evaluate(() => new Promise<{ accountKey: string; position: number }[]>((resolve) => {
    const request = indexedDB.open('JellyfinOffline');
    request.onsuccess = () => {
      const read = request.result.transaction('watchProgress').objectStore('watchProgress').getAll();
      read.onsuccess = () => { request.result.close(); resolve(read.result); };
    };
  }));
  await expect.poll(progress).toEqual([expect.objectContaining({ position: 30, accountKey: expect.stringContaining(user.id) })]);
});

test('forced offline mode sends nothing to the server', async ({ page, user }) => {
  await signIn(page, user);
  await openItem(page, user, 'E2E Movie');
  const movie = await itemOf(user.id, 'E2E Movie');
  await goTo(page, '/settings');
  await page.waitForLoadState('networkidle');
  await page.getByRole('switch', { name: /Force offline mode/ }).tap();

  const sent: string[] = [];
  page.on('request', (request) => { if (request.url().startsWith(jellyfinEnv().url)) sent.push(request.url().split('?')[0]); });
  // Restarted too: restoring the session must not reach the server either.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  for (const path of ['/libraries', `/item/${movie.Id}`, `/play/${movie.Id}`]) {
    await goTo(page, path);
    await page.waitForLoadState('networkidle');
  }
  expect(sent).toEqual([]);
});
