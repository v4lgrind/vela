import { expect, fillSignIn, signIn, test } from '../support/fixtures';
import { approveCode, jellyfinEnv, startWatching } from '../support/jellyfin';
import { expectTidy } from '../support/tidy';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('boots to the login screen', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Vela' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('#serverUrl')).toBeVisible();
  await expectTidy(page);
});

test('rejects a non-http(s) server URL with an inline error', async ({ page }) => {
  // ftp:// is a valid URL for the native <input type="url"> check, so the form
  // submits and our validateServerUrl() is what rejects it.
  await page.locator('#serverUrl').fill('ftp://example.com');
  await page.locator('#username').fill('alice');
  await page.locator('#password').fill('secret');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByText('Server URL must use http:// or https://')).toBeVisible();
  // Still on the login page — no navigation occurred
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('password visibility toggle flips the input type', async ({ page }) => {
  const pwd = page.locator('#password');
  await pwd.fill('secret');
  await expect(pwd).toHaveAttribute('type', 'password');

  // The eye button sits inside the password field's relative wrapper
  await pwd.locator('xpath=following-sibling::button').click();
  await expect(pwd).toHaveAttribute('type', 'text');
});

test('a wrong password is refused, then the right one works', async ({ page, user }) => {
  await fillSignIn(page, { name: user.name, password: 'nope' });
  await expect(page.getByText('Login failed. Please check your credentials.')).toBeVisible();
  await expectTidy(page);
  await page.locator('#password').fill(user.password);
  await page.getByRole('button', { name: 'Sign in' }).tap();
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
});

test('says so when the server does not answer', async ({ page, user }) => {
  await fillSignIn(page, user, 'http://localhost:9');
  await expect(page.getByText('Server unreachable. Check the address and your connection.')).toBeVisible();
  await expect(page.locator('#username')).toHaveValue(user.name);
});

test('Quick Connect signs in once the code is approved', async ({ page, user }) => {
  await page.locator('#serverUrl').fill(jellyfinEnv().url);
  await page.getByRole('button', { name: 'Use Quick Connect' }).tap();
  const code = page.getByLabel(/^\d{6}$/);
  await expect(code).toBeVisible();
  await expectTidy(page);
  await approveCode(user.id, (await code.getAttribute('aria-label'))!);
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
});

test('signing out goes back to the sign-in page, and closes the others', async ({ page, user }) => {
  await signIn(page, user);
  await page.getByRole('link', { name: 'Settings' }).tap();
  await page.getByText('Sign out').tap();
  await expect(page).toHaveURL(/#\/login/);
  await page.goto('/#/libraries');
  await expect(page).toHaveURL(/#\/login/);
});

test('switches between two accounts, each with its own home page', async ({ page, user, otherUser }) => {
  await startWatching(user.id, 'E2E Movie');
  await signIn(page, user);
  await expect(page.getByRole('heading', { name: 'Continue watching' })).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).tap();
  await page.getByText('Switch server').tap();
  await expect(page.getByText(user.name)).toBeVisible();
  await expectTidy(page);
  await page.getByRole('button', { name: '+ Add new server' }).tap();
  await fillSignIn(page, otherUser);
  await expect(page.getByRole('heading', { name: 'Recently added · Movies' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Continue watching' })).toBeHidden();

  await page.getByRole('link', { name: 'Settings' }).tap();
  await page.getByText('Switch server').tap();
  await page.getByRole('button', { name: new RegExp(`^\\w ?${user.name}`) }).tap();
  await expect(page.getByRole('heading', { name: 'Continue watching' })).toBeVisible();
});
