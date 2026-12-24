import { expect, signIn, test } from '../support/fixtures';

test('redirects unauthenticated access to a protected route back to login', async ({ page }) => {
  await page.goto('/#/libraries');
  // beforeEach guard sends unauthenticated users to the login route
  await expect(page).toHaveURL(/#\/login/);
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('Quick Connect is disabled until a server URL is entered', async ({ page }) => {
  await page.goto('/');
  const qc = page.getByRole('button', { name: 'Use Quick Connect' });
  await expect(qc).toBeDisabled();

  await page.locator('#serverUrl').fill('http://192.168.1.10:8096');
  await expect(qc).toBeEnabled();
});

test('each tab opens its page and is marked as the current one', async ({ page, user }) => {
  await signIn(page, user);
  const TABS = { Library: 'Libraries', Search: null, Downloads: 'Downloads', Settings: 'Settings', Home: 'Home' };
  for (const [tab, title] of Object.entries(TABS)) {
    const link = page.getByRole('link', { name: tab, exact: true });
    await link.tap();
    await expect(link).toHaveAttribute('aria-current', 'page');
    if (title) await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    else await expect(page.getByRole('searchbox')).toBeVisible();
  }
});

test('going back to a list finds it where it was left', async ({ page, user }) => {
  await signIn(page, user);
  await page.getByRole('link', { name: 'Library', exact: true }).tap();
  await page.getByRole('link', { name: 'Movies' }).tap();
  const poster = page.getByRole('link', { name: 'Filler 26' });
  await poster.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await poster.tap();
  await expect(page.getByRole('heading', { name: 'Filler 26', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).tap();
  await expect(poster).toBeInViewport();
  expect(Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(5);
});
