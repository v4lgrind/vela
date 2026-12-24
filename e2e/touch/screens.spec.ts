import { expect, goTo, signIn, test, words } from '../support/fixtures';
import { startWatching } from '../support/jellyfin';
import { SCREENS } from '../support/screens';
import { expectTidy } from '../support/tidy';

for (const locale of ['en-US', 'fr-FR']) {
  test.describe(locale, () => {
    test.use({ locale });
    const t = words(locale);

    for (const { name, path, loaded } of SCREENS) {
      test(`${name}: nothing cut, covered or too small`, async ({ page, user }, info) => {
        await startWatching(user.id, 'E2E Movie');
        await signIn(page, user);
        await goTo(page, await path(user));
        const sign = /^[a-z]+\.\w+$/.test(loaded) ? t(loaded) : loaded;
        await expect(page.getByText(sign).or(page.getByLabel(sign)).filter({ visible: true }).first()).toBeVisible();
        if (process.env.SHOTS && locale === 'en-US') await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png` });
        await expectTidy(page);
        if (info.project.name === 'tablet') {
          // Held upright, then a wide tablet (Pixel Tablet), which gets the desktop layout under a finger.
          for (const [width, height] of [[768, 1024], [1280, 800]]) {
            await page.setViewportSize({ width, height });
            await expectTidy(page);
          }
        }
      });
    }
  });
}
