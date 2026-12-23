import { registerPlugin } from '@capacitor/core';

import { resolveLocale, setLocale, type AppLocaleSource } from '@/i18n';

interface AppLocalePlugin extends AppLocaleSource {
  /** The language picked for Vela alone; empty when it follows the device. */
  getChoice(): Promise<{ locale: string }>;
  setChoice(options: { locale: string }): Promise<void>;
}

/** The language Android gives the app, per-app setting included. In the dev browser, a choice lasts until the page is reloaded. */
export const AppLocale = registerPlugin<AppLocalePlugin>('AppLocale', {
  web: () => {
    let choice = '';
    return {
      getChoice: async () => ({ locale: choice }),
      setChoice: async ({ locale }: { locale: string }) => {
        choice = locale;
        setLocale(resolveLocale(locale || navigator.language));
      },
    };
  },
});
