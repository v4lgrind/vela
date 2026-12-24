import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { test as base, expect, type Locator, type Page } from '@playwright/test';

import { api, itemOf, jellyfinEnv } from './jellyfin';

export interface TestUser { id: string; name: string; password: string }

interface Fixtures {
  /** A new Jellyfin user per test: watched states, resume points and favorites never leak into another test. */
  user: TestUser;
  otherUser: TestUser;
  noErrors: void;
}

async function withUser(use: (user: TestUser) => Promise<void>): Promise<void> {
  const user = { name: `e2e-${randomUUID().slice(0, 8)}`, password: 'vela' };
  const { Id } = await api<{ Id: string }>('POST', '/Users/New', { Name: user.name, Password: user.password });
  // Never deleted: Jellyfin 12 crashes when a playback ends for a user that is gone. The server is thrown away anyway.
  await use({ id: Id, ...user });
}

export const test = base.extend<Fixtures>({
  user: async ({}, use) => { await withUser(use); },
  otherUser: async ({}, use) => { await withUser(use); },
  // Any uncaught exception fails the test, even when the screen looks right.
  noErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
    await use();
    expect(errors, 'uncaught JavaScript errors').toEqual([]);
  }, { auto: true }],
});

export { expect };

/** The app's own words, in the language of the test. */
export function words(locale: string | undefined): (key: string) => string {
  const file = `src/locales/${locale?.startsWith('fr') ? 'fr' : 'en'}.json`;
  const messages = JSON.parse(readFileSync(file, 'utf8'));
  return (key) => key.split('.').reduce((node, part) => node[part], messages);
}

/** Phone and tablet: fills in the real form, whatever the language. */
export async function fillSignIn(page: Page, user: Pick<TestUser, 'name' | 'password'>, server = jellyfinEnv().url): Promise<void> {
  await page.locator('#serverUrl').fill(server);
  await page.locator('#username').fill(user.name);
  await page.locator('#password').fill(user.password);
  await page.locator('button[type="submit"]').tap();
}

export async function signIn(page: Page, user: TestUser): Promise<void> {
  await page.goto('/');
  await fillSignIn(page, user);
  await expect(page).toHaveURL(/#\/libraries$/);
}

/** Goes to an address of the app without a reload, and waits until the page before it is gone. */
export async function goTo(page: Page, path: string): Promise<void> {
  const leaves = await page.evaluate((hash) => {
    if (window.location.hash === `#${hash}`) return false;
    document.querySelector('#app > div > *')?.setAttribute('data-e2e-left', '');
    window.location.hash = hash;
    return true;
  }, path);
  if (leaves) await expect(page.locator('[data-e2e-left]')).toHaveCount(0);
}

export async function openItem(page: Page, user: TestUser, name: string): Promise<void> {
  await goTo(page, `/item/${(await itemOf(user.id, name)).Id}`);
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

/** A finger that goes down, slides and goes up. */
export async function slide(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const steps = 10;
  await touch('touchStart', [from]);
  for (let i = 1; i <= steps; i += 1) {
    await touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]);
  }
  await touch('touchEnd', []);
  await cdp.detach();
  // The browser drops a tap that comes right after a slide, faster than any hand.
  await page.waitForTimeout(600);
}

export async function centerOf(target: Locator): Promise<{ x: number; y: number }> {
  const box = await target.boundingBox();
  if (!box) throw new Error(`${target} is not on the screen`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
