import { expect, goTo, test } from '../support/fixtures';
import { approveCode } from '../support/jellyfin';
import { expectTidy } from '../support/tidy';
import { expectFocusOn, press, signInTv, typeServer, usePassword } from '../support/tv';

test('says so when no server answers at the address', async ({ page }) => {
  await page.goto('/?tv=1');
  await expectTidy(page, { touch: false });
  await typeServer(page, 'http://localhost:9');
  await expect(page.getByText('No Jellyfin server answers at this address.')).toBeVisible();
});

test('signs in with the code approved on a phone', async ({ page, user }) => {
  await page.goto('/?tv=1');
  await typeServer(page);
  const code = page.getByLabel(/^\d{6}$/);
  await expect(code).toBeVisible();
  await expectTidy(page, { touch: false });
  await approveCode(user.id, (await code.getAttribute('aria-label'))!);
  await expect(page).toHaveURL(/#\/libraries$/);
  await expectFocusOn(page, /./);
});

test('a wrong password can be typed again', async ({ page, user }) => {
  await page.goto('/?tv=1');
  await typeServer(page);
  await expect(page.getByLabel(/^\d{6}$/)).toBeVisible();
  await usePassword(page, user.name, 'nope');
  await expect(page.getByText('Login failed. Please check your credentials.')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(user.password);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/libraries$/);
});

test('"Who\'s watching?" when several accounts are known', async ({ page, user, otherUser }) => {
  await signInTv(page, user);
  await goTo(page, '/login?switch=server');
  await expectFocusOn(page, user.name);
  await expectTidy(page, { touch: false });
  await press(page, 'right');
  await expectFocusOn(page, 'Add');
  await press(page, 'ok');
  await typeServer(page);
  await expect(page.getByLabel(/^\d{6}$/)).toBeVisible();
  await usePassword(page, otherUser.name, otherUser.password);
  await expect(page).toHaveURL(/#\/libraries$/);

  await page.goto('/?tv=1');
  await expect(page.getByRole('heading', { name: "Who's watching?" })).toBeVisible();
  await expectFocusOn(page, otherUser.name);
  await press(page, 'left');
  await expectFocusOn(page, user.name);
  await press(page, 'ok');
  await expect(page).toHaveURL(/#\/libraries$/);
  await press(page, 'left');
  await expect(page.locator('[data-tv-menu]')).toContainText(user.name);
});
