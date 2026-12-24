import { expect, goTo, test, words } from '../support/fixtures';
import { startWatching } from '../support/jellyfin';
import { SCREENS } from '../support/screens';
import { expectTidy } from '../support/tidy';
import { expectFocusVisible, signInTv, unreachable } from '../support/tv';

for (const locale of ['en-US', 'fr-FR']) {
  test.describe(locale, () => {
    test.use({ locale });
    const t = words(locale);

    for (const { name, path, loaded } of SCREENS.filter((screen) => !screen.touchOnly)) {
      test(`${name}: nothing cut, everything within reach of the arrows`, async ({ page, user }, info) => {
        await startWatching(user.id, 'E2E Movie');
        await signInTv(page, user);
        await goTo(page, await path(user));
        const sign = /^[a-z]+\.\w+$/.test(loaded) ? t(loaded) : loaded;
        await expect(page.getByText(sign).or(page.getByLabel(sign)).filter({ visible: true }).first()).toBeVisible();
        await expectFocusVisible(page);
        if (process.env.SHOTS && locale === 'en-US') await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png` });
        expect(await unreachable(page), 'no arrow leads there').toEqual([]);
        await expectTidy(page, { touch: false });
      });
    }
  });
}
