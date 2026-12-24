import { expect, openItem, signIn, test } from '../support/fixtures';
import { itemOf, setPlayed, startWatching } from '../support/jellyfin';
import { expectTidy } from '../support/tidy';

const played = (userId: string, name: string) => async () => (await itemOf(userId, name)).UserData.Played;

test('marks a movie as watched and back, on the server too', async ({ page, user }) => {
  await signIn(page, user);
  await openItem(page, user, 'E2E Movie');
  await page.getByRole('button', { name: 'Mark as watched' }).tap();
  await expect(page.getByRole('button', { name: 'Mark as unwatched' })).toBeVisible();
  await expect.poll(played(user.id, 'E2E Movie')).toBe(true);
  await page.getByRole('button', { name: 'Mark as unwatched' }).tap();
  await expect.poll(played(user.id, 'E2E Movie')).toBe(false);
});

test('the media information opens and closes', async ({ page, user }) => {
  await signIn(page, user);
  await openItem(page, user, 'E2E Movie');
  await page.getByRole('button', { name: 'Media info' }).tap();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Video stream')).toBeVisible();
  await expectTidy(page);
  await dialog.getByRole('button', { name: 'Close' }).first().tap();
  await expect(dialog).toBeHidden();
});

// The picture itself is checked by Maestro, in the native player.
test('Play opens the player of that movie', async ({ page, user }) => {
  await signIn(page, user);
  await openItem(page, user, 'E2E Movie');
  await page.getByRole('button', { name: 'Play', exact: true }).tap();
  await expect(page).toHaveURL(new RegExp(`#/play/${(await itemOf(user.id, 'E2E Movie')).Id}`));
});

test('a series: season, episodes, and the way back', async ({ page, user }) => {
  await signIn(page, user);
  await openItem(page, user, 'E2E Show');
  await page.getByText('Season 1', { exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Season 1', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Mark as watched' }).first().tap();
  await expect.poll(played(user.id, 'E2E Pilot')).toBe(true);
  expect(await played(user.id, 'E2E Second Episode')()).toBe(false);

  await page.getByText('E2E Second Episode').tap();
  await expect(page.getByRole('heading', { name: 'E2E Second Episode', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'E2E Show' }).tap();
  await expect(page.getByRole('heading', { name: 'E2E Show', level: 1 })).toBeVisible();
});

test('home offers the next episode, then to resume it', async ({ page, user }) => {
  await setPlayed(user.id, 'E2E Pilot');
  await signIn(page, user);
  await expect(page.getByRole('heading', { name: 'Next up' })).toBeVisible();
  await expect(page.getByText('S1E2 · E2E Second Episode')).toBeVisible();

  await startWatching(user.id, 'E2E Second Episode');
  await page.getByRole('button', { name: 'Refresh home' }).tap();
  await expect(page.getByRole('heading', { name: 'Continue watching' })).toBeVisible();
  await openItem(page, user, 'E2E Second Episode');
  await expect(page.getByRole('button', { name: /^Resume · / })).toBeVisible();
  await expect(page.getByRole('button', { name: 'From the start' })).toBeVisible();
});

test('"Mark as played" on the home page removes the card', async ({ page, user }) => {
  await startWatching(user.id, 'E2E Movie');
  await signIn(page, user);
  await expect(page.getByRole('heading', { name: 'Continue watching' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark as played' }).tap();
  await expect(page.getByRole('heading', { name: 'Continue watching' })).toBeHidden();
  await expect.poll(played(user.id, 'E2E Movie')).toBe(true);
});

// It used to mark the movie as watched on tablets, with a button nobody could see.
test('a tap anywhere on a poster opens it', async ({ page, user }) => {
  await signIn(page, user);
  await page.getByRole('link', { name: 'Library', exact: true }).tap();
  await page.getByRole('link', { name: 'Movies' }).tap();
  const poster = page.getByRole('link', { name: 'Alpha Test' });
  const box = (await poster.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2 + 22, box.y + box.height - 24);
  await expect(page.getByRole('heading', { name: 'Alpha Test', level: 1 })).toBeVisible();
  expect(await played(user.id, 'Alpha Test')()).toBe(false);
});
