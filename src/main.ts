import "@fontsource-variable/outfit";
import "./assets/main.css";
import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import { followAppLocale, i18n } from "./i18n";
import { AppLocale } from "./plugins/AppLocalePlugin";
import { router } from "./router";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
import { Capacitor } from "@capacitor/core";
import { StatusBar } from "@capacitor/status-bar";
import { detectTelevision } from "./composables/usePlatform";
import { blockServerRequests } from "./domain";
import { usePreferencesStore } from "./store/preferences-store";
import { useSessionStore } from "./store/session-store";
import { relayHttpImages } from "./utils/httpImages";

const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);

const app = createApp(App);

app.use(pinia);
app.use(i18n);

// Before the session: restoring it already contacts the server.
blockServerRequests(() => usePreferencesStore(pinia).forceOfflineMode);

// The session (and the one-time import of pre-session Jellyfin accounts, which
// shares the old store's localStorage key) must be ready before any page runs.
const sessionReady = useSessionStore(pinia)
  .restore()
  .catch((error) => console.error("[Main] Failed to restore the session:", error));

// The device kind picks the interface, so it must be known before the first page too.
Promise.all([sessionReady, detectTelevision()])
  .finally(() => {
    app.use(router);
    app.mount("#app");
  });

if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
  relayHttpImages();
  StatusBar.setBackgroundColor({ color: '#00000000' }); // Transparent for edge-to-edge
  followAppLocale(AppLocale).catch((error) => console.error("[Main] Failed to read the app language:", error));
  // StatusBar icon style is set by App.vue based on the persisted colorScheme preference
}

import { audioPlayerService } from './services/audioPlayerService';
try {
  audioPlayerService.init();
} catch (error) {
  console.error('[Main] Failed to initialize audio player service:', error);
}
