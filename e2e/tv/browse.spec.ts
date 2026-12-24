import { expect, goTo, test } from '../support/fixtures';
import { CHANNEL } from '../support/global-setup';
import { itemOf, librariesOf, setPlayed, startWatching } from '../support/jellyfin';
import { expectTidy, layoutProblems } from '../support/tidy';
import { expectFocusOn, holdOk, press, signInTv } from '../support/tv';

const userData = (userId: string, name: string) => async () => (await itemOf(userId, name)).UserData;

test('menu: opens on the left, the page follows the arrows, closes on the right', async ({ page, user }) => {
  await signInTv(page, user);
  await press(page, 'left');
  await expectFocusOn(page, 'Home');
  // Open, it covers the page on purpose: only its own words matter.
  await expect.poll(async () => (await layoutProblems(page, false)).filter((problem) => problem.endsWith('has its text cut'))).toEqual([]);
  await press(page, 'down');
  await expectFocusOn(page, 'Live TV');
  await press(page, 'down');
  await expectFocusOn(page, 'Movies');
  await expect(page.getByRole('heading', { name: 'Movies' })).toBeVisible();
  await press(page, 'down');
  await expect(page.getByRole('heading', { name: 'Shows' })).toBeVisible();
  await press(page, 'right');
  await expectFocusOn(page, 'E2E Show');
  await press(page, 'left');
  await expectFocusOn(page, 'Shows');
});

test('home: rows, and Back on the same card', async ({ page, user }) => {
  await startWatching(user.id, 'E2E Movie');
  await signInTv(page, user);
  await expectFocusOn(page, 'E2E Movie');
  await press(page, 'down', 'right', 'right');
  const card = (await page.evaluate(() => document.activeElement?.getAttribute('aria-label')))!;
  expect(card).toMatch(/^Filler/);
  await press(page, 'ok');
  await expect(page).toHaveURL(/#\/item\//);
  await expectFocusOn(page, 'Play');
  await press(page, 'back');
  await expectFocusOn(page, card);
  await press(page, 'up');
  await expectFocusOn(page, 'E2E Movie');
});

test('library: sort, filter, scroll and come back', async ({ page, user }) => {
  await setPlayed(user.id, 'Alpha Test');
  await signInTv(page, user);
  await press(page, 'left', 'down', 'down');
  await expect(page.getByRole('heading', { name: 'Movies' })).toBeVisible();
  await press(page, 'right');
  await expectFocusOn(page, 'Alpha Test');
  await press(page, 'down', 'down');
  await expectFocusOn(page, 'Filler');
  await press(page, 'up', 'up');
  await expectFocusOn(page, 'Alpha Test');

  await press(page, 'up');
  await expectFocusOn(page, 'Sort: Name');
  await press(page, 'ok');
  await expectFocusOn(page, /^Name$/);
  await expectTidy(page, { touch: false });
  await press(page, 'back');
  await expectFocusOn(page, 'Sort: Name');
  await press(page, 'ok', 'down', 'ok');
  await expectFocusOn(page, 'Sort: Release date');

  await press(page, 'right');
  await expectFocusOn(page, 'Unwatched');
  await press(page, 'ok');
  await expect(page.getByRole('button', { name: /^Alpha Test/ })).toBeHidden();
  await expect(page.getByRole('button', { name: /^E2E Movie/ })).toBeVisible();
});

test('series: seasons, episodes, watched and favorite', async ({ page, user }) => {
  await signInTv(page, user);
  await press(page, 'left', 'down', 'down', 'down', 'right');
  await expectFocusOn(page, 'E2E Show');
  await press(page, 'ok');
  await expectFocusOn(page, 'Play S1E1');
  await press(page, 'right');
  for (let i = 0; i < 4 && !(await page.evaluate(() => document.activeElement?.textContent?.includes('Favorite'))); i += 1) await press(page, 'right');
  await expectFocusOn(page, 'Favorite');
  await press(page, 'ok');
  await expect.poll(async () => (await userData(user.id, 'E2E Show')()).IsFavorite).toBe(true);

  await press(page, 'down');
  await expectFocusOn(page, 'Season 1');
  await press(page, 'down');
  await expectFocusOn(page, 'E2E Pilot');
  await press(page, 'right');
  await expectFocusOn(page, 'E2E Second Episode');
  await expect(page.getByText('Hold OK for more options')).toBeVisible();
});

test('holding OK opens the actions, Back closes them on the same card', async ({ page, user }) => {
  await signInTv(page, user);
  await press(page, 'left', 'down', 'down', 'right');
  await expectFocusOn(page, 'Alpha Test');
  await holdOk(page);
  const actions = page.getByRole('dialog');
  await expect(actions).toBeVisible();
  await expectTidy(page, { touch: false });
  await press(page, 'back');
  await expect(actions).toBeHidden();
  await expectFocusOn(page, 'Alpha Test');

  await holdOk(page);
  await expect(actions).toBeVisible();
  for (let i = 0; i < 4 && !(await page.evaluate(() => document.activeElement?.textContent?.includes('Mark as watched'))); i += 1) await press(page, 'down');
  await press(page, 'ok');
  await expect(actions).toBeHidden();
  await expect.poll(async () => (await userData(user.id, 'Alpha Test')()).Played).toBe(true);
  await expectFocusOn(page, 'Alpha Test');
});

test('search: type, filter, open and come back to the result', async ({ page, user }) => {
  await signInTv(page, user);
  await press(page, 'left', 'up');
  await expect(page.getByText('Type to search your library')).toBeVisible();
  await press(page, 'right');
  await page.keyboard.type('e2e');
  await page.keyboard.press('Enter');
  await expectFocusOn(page, 'E2E Movie');
  await press(page, 'up');
  await expectFocusOn(page, 'All');
  await press(page, 'right', 'right');
  await expect(page.getByRole('button', { name: /^E2E Movie/ })).toBeHidden();
  await press(page, 'down');
  await expectFocusOn(page, 'E2E Show');
  await press(page, 'ok');
  await expect(page).toHaveURL(/#\/item\//);
  await expectFocusOn(page, 'Play S1E1');
  await press(page, 'back');
  await expectFocusOn(page, 'E2E Show');
});

test('settings are kept after a restart', async ({ page, user }) => {
  await signInTv(page, user);
  await goTo(page, '/settings');
  await expectFocusOn(page, user.name);
  const line = (key: string) => page.locator(`[data-focus-key="${key}"]`);
  const moveTo = async (key: string) => {
    for (let i = 0; i < 12 && !(await line(key).evaluate((el) => el === document.activeElement)); i += 1) await press(page, 'down');
    await expect(line(key)).toBeFocused();
  };
  await moveTo('audio');
  await press(page, 'ok');
  await expectTidy(page, { touch: false });
  await press(page, 'down', 'ok');
  const audio = await line('audio').innerText();
  expect(audio).not.toContain('None');
  await moveTo('nextEpisode');
  const before = await line('nextEpisode').innerText();
  await press(page, 'ok');
  await expect(line('nextEpisode')).not.toHaveText(before);
  const after = await line('nextEpisode').innerText();

  await page.reload();
  await expect(line('audio')).toHaveText(audio, { useInnerText: true });
  await expect(line('nextEpisode')).toHaveText(after, { useInnerText: true });
});

test('opens the guide from its tab, on what is on air', async ({ page, user }) => {
  await signInTv(page, user);
  const live = (await librariesOf(user.id)).find((library) => library.Name === 'Live TV');
  await goTo(page, `/libraryItem/Live TV/${live?.Id}`);
  await expectFocusOn(page, new RegExp(CHANNEL));
  await press(page, 'up', 'right');
  await expectFocusOn(page, 'Guide');
  await expect(page.locator('[data-tv-grid]')).toBeVisible();
  // Nothing is listed: the block is wider than the screen, and `press` asks for a whole one.
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: `No programme listed, ${CHANNEL}, Live` })).toBeFocused();
});
