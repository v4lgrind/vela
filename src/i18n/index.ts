import { createI18n } from 'vue-i18n';

import en from '@/locales/en.json';
import fr from '@/locales/fr.json';

export type AppLocale = 'fr' | 'en';

/** Device language → app locale: any French variant gives French, everything else English. */
export function resolveLocale(lang: string | undefined): AppLocale {
  return lang?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

/** Language picked in Settings on web and desktop; Android keeps its own (followAppLocale). */
export const LOCALE_CHOICE_KEY = 'vela-locale';

export const i18n = createI18n({
  legacy: false,
  locale: resolveLocale(localStorage.getItem(LOCALE_CHOICE_KEY) || navigator.language),
  fallbackLocale: 'en',
  messages: { en, fr },
});

export function setLocale(locale: AppLocale): void {
  i18n.global.locale.value = locale;
}

/** What the native AppLocale plugin offers (see src/plugins/AppLocalePlugin.ts). */
export interface AppLocaleSource {
  getLocale(): Promise<{ locale: string }>;
  addListener(event: 'localeChanged', handler: (e: { locale: string }) => void): Promise<{ remove(): Promise<void> }>;
}

/**
 * Android's language for the app: the per-app language (Settings > Apps > Vela
 * > Language) when set, else the system one. The WebView's navigator.language
 * only ever reports the system language.
 */
export async function followAppLocale(source: AppLocaleSource): Promise<void> {
  await source.addListener('localeChanged', ({ locale }) => setLocale(resolveLocale(locale)));
  const { locale } = await source.getLocale();
  setLocale(resolveLocale(locale));
}
