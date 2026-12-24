import type { Page } from '@playwright/test';

import { centerOf, expect, openItem, signIn, slide, test } from '../support/fixtures';
import { itemOf } from '../support/jellyfin';
import { expectTidy } from '../support/tidy';

const player = (page: Page) => page.getByRole('dialog', { name: 'Now playing' });
const mini = (page: Page) => page.locator('#mini-player-title');
/** "0:07" → 7: how far the full-screen player says it is. */
async function position(page: Page): Promise<number> {
  const [minutes, seconds] = (await player(page).getByText(/^\d+:\d\d$/).first().innerText()).split(':').map(Number);
  return minutes * 60 + seconds;
}

test.beforeEach(async ({ page, user }) => {
  await signIn(page, user);
  await openItem(page, user, 'E2E Album');
  await page.getByRole('button', { name: 'Play album' }).tap();
  await expect(mini(page)).toHaveText('First Track');
});

test('the mini player leaves the page usable, opens, and closes with a swipe', async ({ page }) => {
  await expectTidy(page);
  await mini(page).tap();
  await expect(player(page)).toBeVisible();
  await expect.poll(() => position(page)).toBeGreaterThan(0);
  await expectTidy(page);
  const { x, y } = await centerOf(player(page).getByText('First Track'));
  await slide(page, { x, y }, { x, y: y + 300 });
  await expect(player(page)).toBeHidden();
  await expect(mini(page)).toHaveText('First Track');

  await page.getByRole('button', { name: 'Close player' }).tap();
  await expect(mini(page)).toBeHidden();
});

test('pause, next, previous and seek', async ({ page }) => {
  await mini(page).tap();
  const sheet = player(page);
  await expect.poll(() => position(page)).toBeGreaterThan(0);
  await sheet.getByRole('button', { name: 'Play/Pause' }).tap();
  const paused = await position(page);
  await page.waitForTimeout(1500);
  expect(await position(page)).toBeLessThanOrEqual(paused + 1);

  const bar = (await sheet.getByRole('slider').first().locator('xpath=ancestor::*[@data-no-swipe]').boundingBox())!;
  await page.touchscreen.tap(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await expect.poll(() => position(page)).toBeGreaterThan(40);

  await sheet.getByRole('button', { name: 'Next' }).tap();
  await expect(sheet.getByText('Second Track')).toBeVisible();
  await sheet.getByRole('button', { name: 'Previous' }).tap();
  await expect(sheet.getByText('First Track')).toBeVisible();
});

test('shuffle and repeat switch on and off', async ({ page }) => {
  await mini(page).tap();
  const shuffle = player(page).getByRole('button', { name: 'Shuffle' });
  await expect(shuffle).toHaveClass(/text-text-muted/);
  await shuffle.tap();
  await expect(shuffle).toHaveClass(/text-accent-purple/);
  for (const mode of ['off', 'all', 'one', 'off']) {
    const repeat = player(page).getByTitle(`Repeat: ${mode}`);
    await expect(repeat).toBeVisible();
    await repeat.tap();
  }
});

test('the queue: add, move, remove, jump', async ({ page }) => {
  await page.getByRole('button', { name: 'More' }).last().tap();
  await expectTidy(page);
  await page.getByRole('menuitem', { name: 'Play next' }).tap();
  await expect(page.getByText('Playing next').first()).toBeVisible();

  await mini(page).tap();
  await player(page).getByRole('button', { name: 'Queue' }).tap();
  const rows = player(page).locator('[data-queue-row]');
  await expect(rows).toContainText(['First Track', 'Third Track', 'Second Track', 'Third Track']);
  await expectTidy(page);

  await rows.nth(1).getByRole('button', { name: 'Remove from queue' }).tap();
  await expect(rows).toContainText(['First Track', 'Second Track', 'Third Track']);
  await expect(rows).toHaveCount(3);
  await slide(page, await centerOf(rows.nth(2).getByRole('button', { name: 'Drag to reorder' })), await centerOf(rows.nth(1)));
  await expect(rows).toContainText(['First Track', 'Third Track', 'Second Track']);

  // Retried: on the tablet format, Chromium ignores a tap in the second after a row was moved.
  // The track playing is the only one without a button to remove it.
  await expect(async () => {
    await rows.nth(1).getByText('Third Track').tap();
    await expect(rows.nth(1).getByRole('button', { name: 'Remove from queue' })).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 5000 });
  await player(page).getByRole('button', { name: 'Close' }).tap();
  await expect(mini(page)).toHaveText('Third Track');
});

test('lyrics, favorite and sleep timer', async ({ page, user }) => {
  await mini(page).tap();
  const sheet = player(page);
  await sheet.getByRole('button', { name: 'Lyrics' }).tap();
  await expect(sheet.getByText('E2E lyric line two')).toBeVisible();

  await sheet.getByRole('button', { name: 'Add to favorites' }).tap();
  await expect(sheet.getByRole('button', { name: 'Remove from favorites' })).toBeVisible();
  await expect.poll(async () => (await itemOf(user.id, 'First Track')).UserData.IsFavorite).toBe(true);

  await sheet.getByRole('button', { name: 'More' }).tap();
  await page.getByRole('menuitem', { name: 'Sleep timer' }).tap();
  const timer = page.getByRole('dialog', { name: 'Sleep timer' });
  await expect(timer).toBeVisible();
  await expectTidy(page);
  await timer.getByRole('button', { name: '15 min' }).tap();
  const left = sheet.getByRole('button', { name: /^Sleep timer: 14:\d\d left/ });
  await expect(left).toBeVisible();
  await left.tap();
  await timer.getByRole('button', { name: 'Cancel sleep timer' }).tap();
  await expect(left).toBeHidden();
});

test('wide tablet: player bar and queue panel under a finger', async ({ page }, info) => {
  test.skip(info.project.name !== 'tablet');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expectTidy(page);
  await page.getByRole('button', { name: 'Queue' }).tap();
  await expect(page.locator('[data-queue-row]')).toHaveCount(3);
  await expectTidy(page);
  await page.locator('[data-queue-row]').getByText('Third Track').tap();
  await expect(page.locator('[data-queue-row]')).toHaveCount(1);
});
