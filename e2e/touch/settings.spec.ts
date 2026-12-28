import { expect, signIn, test } from '../support/fixtures';

test('settings are kept after a restart', async ({ page, user }) => {
  await signIn(page, user);
  await page.getByRole('link', { name: 'Settings' }).tap();
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.getByRole('radio', { name: 'Dark' }).tap();
  const dark = await background();
  await page.getByRole('radio', { name: 'Light' }).tap();
  await expect.poll(background).not.toBe(dark);
  await page.getByLabel('Audio language').selectOption({ label: 'French' });
  await page.getByLabel('Subtitle language').selectOption({ label: 'English' });
  await page.getByLabel('Subtitle size').selectOption({ label: 'Large' });
  await page.getByLabel('Max resolution').selectOption({ index: 2 });
  const resolution = await page.getByLabel('Max resolution').inputValue();
  const leveling = page.getByRole('switch', { name: /Loudness leveling/ });
  const was = await leveling.isChecked();
  await leveling.tap();

  await page.reload();
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked();
  expect(await background()).not.toBe(dark);
  await expect(page.getByLabel('Audio language')).toHaveValue('fra');
  await expect(page.getByLabel('Subtitle language')).toHaveValue('eng');
  await expect(page.getByLabel('Subtitle size').locator('option:checked')).toHaveText('Large');
  await expect(page.getByLabel('Max resolution')).toHaveValue(resolution);
  expect(await leveling.isChecked()).toBe(!was);
});

test('settings follow the account to another device, not to another person', async ({ page, user, otherUser, browser, contextOptions }) => {
  await signIn(page, user);
  await page.getByRole('link', { name: 'Settings' }).tap();
  const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/DisplayPreferences/') && r.request().postData()!.includes('fra'));
  await page.getByRole('radio', { name: 'Light' }).tap();
  await page.getByLabel('Audio language').selectOption({ label: 'French' });
  await saved;

  for (const [person, language, theme] of [[user, 'fra', 'Light'], [otherUser, '', 'Dark']] as const) {
    const context = await browser.newContext(contextOptions);
    const device = await context.newPage();
    await signIn(device, person);
    await device.getByRole('link', { name: 'Settings' }).tap();
    await expect(device.getByLabel('Audio language')).toHaveValue(language);
    await expect(device.getByRole('radio', { name: theme })).toBeChecked();
    await context.close();
  }
});
