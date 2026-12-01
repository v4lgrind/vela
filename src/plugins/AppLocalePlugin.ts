import { registerPlugin } from '@capacitor/core';

import type { AppLocaleSource } from '@/i18n';

/** The language Android gives the app, per-app setting included. Android only. */
export const AppLocale = registerPlugin<AppLocaleSource>('AppLocale');
