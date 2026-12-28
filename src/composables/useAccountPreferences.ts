import { useDebounceFn, useEventListener } from '@vueuse/core';
import { watch } from 'vue';

import { ACCOUNT_PREFERENCES, useAccountPreferencesStore } from '@/store/account-preferences-store';
import { useOfflineStore } from '@/store/offline-store';
import { usePreferencesStore } from '@/store/preferences-store';
import { useSessionStore } from '@/store/session-store';

/** Syncs the account's settings at sign-in, after a change, back online, and when the app comes back on screen. */
export function useAccountPreferences(): void {
  const accountPreferences = useAccountPreferencesStore();
  const offline = useOfflineStore();
  const preferences = usePreferencesStore();
  const session = useSessionStore();

  const sync = () => {
    if (session.isAuthenticated && offline.isFullyOnline) void accountPreferences.sync();
  };
  watch(() => [session.isAuthenticated && session.activeKey, offline.isFullyOnline], sync, { immediate: true });
  watch(() => ACCOUNT_PREFERENCES.map((key) => preferences[key]), useDebounceFn(sync, 500), { deep: true });
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') sync();
  });
}
