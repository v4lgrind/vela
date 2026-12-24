import type { Page } from '@playwright/test';

import { centerOf, expect, signIn, slide, test, type TestUser } from '../support/fixtures';
import { setPlayed } from '../support/jellyfin';
import { expectTidy } from '../support/tidy';

async function openMovies(page: Page, user: TestUser): Promise<void> {
  await signIn(page, user);
  await page.getByRole('link', { name: 'Library', exact: true }).tap();
  await page.getByRole('link', { name: 'Movies' }).tap();
  await expect(page.getByRole('link', { name: 'Alpha Test' })).toBeVisible();
}
const firstTitle = (page: Page) => page.locator('main li, section li').first();

test('sorts from the sheet', async ({ page, user }) => {
  await openMovies(page, user);
  await expect(firstTitle(page)).toContainText('Alpha Test');
  await page.getByRole('button', { name: 'Sort and filter' }).tap();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expectTidy(page);
  await sheet.getByRole('button', { name: 'Descending' }).tap();
  await sheet.getByRole('button', { name: /^Show \d+ items/ }).tap();
  await expect(sheet).toBeHidden();
  await expect(firstTitle(page)).toContainText('Zulu Test');
  // The current sort is now written next to the filters.
  await expect(page.getByRole('button', { name: 'Name ↓' })).toBeVisible();
  await expectTidy(page);

  await page.getByRole('button', { name: 'Sort and filter' }).tap();
  await sheet.getByRole('button', { name: 'Release date' }).tap();
  await sheet.getByRole('button', { name: /^Show \d+ items/ }).tap();
  await expect(firstTitle(page)).toContainText('E2E Movie');
});

test('filters, says when nothing is left, and resets', async ({ page, user }) => {
  await setPlayed(user.id, 'Alpha Test');
  await openMovies(page, user);
  await page.getByRole('button', { name: 'Unwatched' }).tap();
  await expect(page.getByRole('link', { name: 'Alpha Test' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'E2E Movie' })).toBeVisible();

  await page.getByRole('button', { name: 'Sort and filter' }).tap();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Favorites' }).tap();
  await sheet.getByRole('button', { name: /^Show/ }).tap();
  await expect(page.getByText('Nothing here yet')).toBeVisible();

  await page.getByRole('button', { name: 'Sort and filter' }).tap();
  await sheet.getByRole('button', { name: 'Reset' }).tap();
  await sheet.getByRole('button', { name: /^Show/ }).tap();
  await expect(page.getByRole('link', { name: 'Alpha Test' })).toBeVisible();
});

test('switches to the list and keeps it after a restart', async ({ page, user }) => {
  await openMovies(page, user);
  await page.getByRole('button', { name: 'Switch grid / list' }).tap();
  const row = page.getByRole('link', { name: /Alpha Test\s*2020/ });
  await expect(row).toBeVisible();
  await expectTidy(page);
  await page.reload();
  await expect(row).toBeVisible();
});

test('the A–Z index jumps to a letter, with a tap or a finger along it', async ({ page, user }) => {
  await openMovies(page, user);
  const index = page.getByRole('group', { name: 'Jump to letter' });
  await index.getByRole('button', { name: 'Z', exact: true }).tap();
  await expect(firstTitle(page)).toContainText('Zulu Test');
  await slide(page, await centerOf(index.getByRole('button', { name: 'Z', exact: true })), await centerOf(index.getByRole('button', { name: 'E', exact: true })));
  await expect(firstTitle(page)).toContainText('E2E Movie');
});
