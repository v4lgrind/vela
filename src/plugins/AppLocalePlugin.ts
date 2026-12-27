import { registerPlugin } from '@capacitor/core';

import { LOCALE_CHOICE_KEY, resolveLocale, setLocale, type AppLocaleSource } from '@/i18n';

interface AppLocalePlugin extends AppLocaleSource {
  /** The language picked for Vela alone; empty when it follows the device. */
  getChoice(): Promise<{ locale: string }>;
  setChoice(options: { locale: string }): Promise<void>;
}

/** The language Android gives the app, per-app setting included. On web and desktop, Vela keeps the choice. */
export const AppLocale = registerPlugin<AppLocalePlugin>('AppLocale', {
  web: () => ({
    getChoice: async () => ({ locale: localStorage.getItem(LOCALE_CHOICE_KEY) ?? '' }),
    setChoice: async ({ locale }: { locale: string }) => {
      if (locale) localStorage.setItem(LOCALE_CHOICE_KEY, locale);
      else localStorage.removeItem(LOCALE_CHOICE_KEY);
      setLocale(resolveLocale(locale || navigator.language));
    },
  }),
});
