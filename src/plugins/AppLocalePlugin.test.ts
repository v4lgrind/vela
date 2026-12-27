import { beforeEach, expect, it, vi } from 'vitest';

import { AppLocale } from './AppLocalePlugin';

async function localeAfterReload() {
  vi.resetModules();
  return (await import('@/i18n')).i18n.global.locale.value;
}

beforeEach(() => localStorage.clear());

it('keeps the language picked on web and desktop, until the device one is asked for again', async () => {
  await AppLocale.setChoice({ locale: 'fr' });
  expect(await AppLocale.getChoice()).toEqual({ locale: 'fr' });
  expect(await localeAfterReload()).toBe('fr');

  await AppLocale.setChoice({ locale: '' });
  expect(await AppLocale.getChoice()).toEqual({ locale: '' });
  expect(await localeAfterReload()).toBe('en');
});
