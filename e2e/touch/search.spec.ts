import { expect, signIn, test } from '../support/fixtures';
import { itemOf } from '../support/jellyfin';
import { expectTidy } from '../support/tidy';

test.beforeEach(async ({ page, user }) => {
  await signIn(page, user);
  await page.getByRole('link', { name: 'Search', exact: true }).tap();
  await page.getByRole('searchbox').fill('E2E');
  await expect(page.getByText('E2E Movie')).toBeVisible();
});

test('filters the results by type and opens one', async ({ page }) => {
  await expect(page.getByText('E2E Show').first()).toBeVisible();
  await expect(page.getByText('E2E Album').first()).toBeVisible();
  await expectTidy(page);
  await page.getByRole('radio', { name: /^TV shows/ }).tap();
  await expect(page.getByText('E2E Movie')).toBeHidden();
  await page.getByText('E2E Show').first().tap();
  await expect(page.getByRole('heading', { name: 'E2E Show', level: 1 })).toBeVisible();
});

test('marks a result as watched without leaving the search', async ({ page, user }) => {
  await page.getByRole('radio', { name: /^Movies/ }).tap();
  await page.getByRole('button', { name: 'Mark as watched' }).tap();
  await expect(page.getByRole('button', { name: 'Mark as unwatched' })).toBeVisible();
  await expect.poll(async () => (await itemOf(user.id, 'E2E Movie')).UserData.Played).toBe(true);
  await expect(page).toHaveURL(/#\/search/);
});

test('says when nothing matches', async ({ page }) => {
  await page.getByRole('searchbox').fill('zzzz');
  await expect(page.getByText('No results for "zzzz"')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).tap();
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
});
