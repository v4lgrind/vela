<template>
  <!-- --shell-bottom: space the nav bar and mini player take, for fixed page parts (A–Z index). -->
  <!-- inert behind the full-screen music player: out of reach of taps, focus and TalkBack. -->
  <div :style="{ marginLeft: shellStyle.marginLeft, marginRight: shellStyle.marginRight, '--shell-bottom': shellStyle.paddingBottom ?? '0px' }"
    :inert="behindPlayer">
    <!-- Library lists stay alive while an item opened from them is shown, so
         going back keeps their loaded pages and scroll position. -->
    <router-view v-slot="{ Component }">
      <keep-alive include="LibraryPage" :max="3">
        <component :is="Component" :key="route.path" :style="{ paddingBottom: shellStyle.paddingBottom }" />
      </keep-alive>
    </router-view>
  </div>
  <!-- Desktop (>= 1280px): sidebar, full-width player bar and queue/lyrics panel replace the nav and mini player. -->
  <!-- They stay mounted behind the full-screen player (inert), so the page keeps its width and scroll. -->
  <!-- Television: side menu only, no music yet. -->
  <TvSidebar v-if="isTv && tvMenuVisible" />
  <template v-else-if="desktop && !isTv">
    <DesktopSidebar v-if="desktopShell.sidebarVisible.value" :style="{ '--player-bar': desktopShell.playerBarSpace.value }" :inert="behindPlayer" />
    <DesktopSidePanel v-if="desktopShell.panelOpen.value" :style="{ '--player-bar': desktopShell.playerBarSpace.value }" :inert="behindPlayer" />
    <DesktopPlayerBar v-if="desktopShell.playerVisible.value" :inert="behindPlayer" />
  </template>
  <template v-else-if="!isTv">
    <MiniAudioPlayer
      v-if="isAuthenticated && audioStore.isMiniPlayerVisible && !audioStore.isExpanded"
    />
    <AppNav v-if="showBottomNav" />
  </template>
  <!-- Slides up from / down to the mini player; the sheet's own transition-transform times it. -->
  <Transition enter-from-class="translate-y-full" leave-to-class="translate-y-full">
    <ExpandedAudioPlayer v-if="isAuthenticated && audioStore.isExpanded && !isTv" />
  </Transition>
  <AppUpdatePrompt v-if="isNative || isDesktop" />
  <AppToast />
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import MiniAudioPlayer from "@/components/MiniAudioPlayer.vue";
import ExpandedAudioPlayer from "@/components/ExpandedAudioPlayer.vue";
import AppNav from "@/components/AppNav.vue";
import DesktopPlayerBar from "@/components/desktop/DesktopPlayerBar.vue";
import DesktopSidebar from "@/components/desktop/DesktopSidebar.vue";
import DesktopSidePanel from "@/components/desktop/DesktopSidePanel.vue";
import TvSidebar from "@/components/tv/TvSidebar.vue";
import AppToast from "@/components/ui/toast/AppToast.vue";
import AppUpdatePrompt from "@/components/update/AppUpdatePrompt.vue";
import { useSessionStore } from "@/store/session-store";
import { useAudioPlayerStore } from "@/store/audio-player-store";
import { useOfflineStore } from "@/store/offline-store";
import { usePreferencesStore } from "@/store/preferences-store";
import { useAppUpdateStore } from "@/store/app-update-store";
import { useAccountPreferences } from "@/composables/useAccountPreferences";
import { useDpadNavigation } from "@/composables/useDpadNavigation";
import { usePlatform } from "@/composables/usePlatform";
import { useBottomNavVisible } from "@/composables/useBottomNav";
import { useWideLayout } from "@/composables/useWideLayout";
import { useDesktopShell } from "@/composables/useDesktopShell";
import { contentStyle, TV_MENU } from "@/utils/shellLayout";
import { menuMoved } from "@/composables/useTvMenuFollow";
import { closePopup, tvBack } from "@/utils/tvBack";
import { isSignInRoot } from "@/utils/tvSignIn";
import { isPopupOpen } from "@/utils/tvFocus";
import { App as CapacitorApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import { NativeVideo } from "@/plugins/NativeVideoPlugin";
import { logger } from "@/utils/logger";


const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const audioStore = useAudioPlayerStore();
const offlineStore = useOfflineStore();
const preferencesStore = usePreferencesStore();
useDpadNavigation();
useAccountPreferences();
const { isNative, isDesktop, isTv } = usePlatform();
const isAuthenticated = computed(() => session.isAuthenticated);

function onTvBack(canGoBack: boolean, exit: () => void) {
  tvBack({
    isHome: route.name === "libraries" || isSignInRoot(route, isAuthenticated.value),
    canGoBack,
    menuMoved: menuMoved(),
    back: () => router.back(),
    goHome: () => router.replace({ name: "libraries" }),
    exit,
  });
}

// The audio queue belongs to the account it was started from: signing out,
// removing it or switching accounts stops it (its tracks cannot load anymore).
watch(() => session.activeKey, (key, previous) => {
  if (previous && key !== previous) audioStore.stop();
  // This account's own progress goes out, and downloads show its positions, not the previous one's.
  if (key && key !== previous && offlineStore.initialized) void offlineStore.syncWatchProgress();
});

// Bottom nav: visible on the main authenticated screens. Hidden on the
// fullscreen player, the login screen, and while the expanded audio player
// covers the UI. Shared with MiniAudioPlayer so it can stack above the nav.
const showBottomNav = useBottomNavVisible();
const wide = useWideLayout();

// ── Theme ──────────────────────────────────────────────────────────────────────

async function updateStatusBar(isDark: boolean) {
  if (!isNative) return;
  await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
}

function applyTheme(preference: 'dark' | 'light' | 'system') {
  // A bright screen has no place in a dark living room.
  const scheme = isTv ? 'dark' : preference;
  const html = document.documentElement;
  html.toggleAttribute('data-tv', isTv);
  if (scheme === 'light') {
    html.classList.add('light');
    updateStatusBar(false);
  } else if (scheme === 'dark') {
    html.classList.remove('light');
    updateStatusBar(true);
  } else {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    html.classList.toggle('light', !prefersDark);
    updateStatusBar(prefersDark);
  }
}

watch(() => preferencesStore.colorScheme, (scheme) => applyTheme(scheme));

// Sync offline watch progress when forceOfflineMode is disabled
watch(
  () => preferencesStore.forceOfflineMode,
  async (isForce, wasForce) => {
    if (!wasForce || isForce) return;
    // The network may have changed while no request was allowed.
    await session.reconnect({ force: true });
    if (offlineStore.isFullyOnline) offlineStore.syncWatchProgress();
  },
);

// Initialize the offline store after a fresh login. onMounted only runs init()
// for users already authenticated at launch; when auth flips true mid-session
// (login flow) it would otherwise never run, leaving offlineStore.initialized
// false all session and hiding the Offline button.
watch(isAuthenticated, async (authed) => {
  if (authed && !offlineStore.initialized) {
    try {
      await offlineStore.init();
    } catch (error) {
      logger.error("[App] Failed to initialize offline store after login:", error);
    }
  }
});


let colorSchemeQuery: MediaQueryList | null = null;
let mediaQueryListener: (() => void) | null = null;
let visibilityListener: (() => void) | null = null;
let resizeListener: (() => void) | null = null;

onBeforeUnmount(() => {
  if (colorSchemeQuery && mediaQueryListener) colorSchemeQuery.removeEventListener('change', mediaQueryListener);
  if (visibilityListener) document.removeEventListener('visibilitychange', visibilityListener);
  if (resizeListener) window.removeEventListener('resize', resizeListener);
});

onMounted(async () => {
  // Apply persisted theme immediately
  applyTheme(preferencesStore.colorScheme);

  // Plex: pick the server address again when the network changes (home Wi-Fi ↔ mobile).
  session.watchNetwork();

  // Track system preference changes for 'system' mode
  mediaQueryListener = () => {
    if (preferencesStore.colorScheme === 'system') applyTheme('system');
  };
  colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  colorSchemeQuery.addEventListener('change', mediaQueryListener);

  if (isNative) {
    // Set safe area CSS variables from native insets on initial load
    try {
      const insets = await NativeVideo.getSafeAreaInsets();
      const root = document.documentElement;
      root.style.setProperty('--sat', `${insets.top}px`);
      root.style.setProperty('--sab', `${insets.bottom}px`);
      root.style.setProperty('--sal', `${insets.left}px`);
      root.style.setProperty('--sar', `${insets.right}px`);
    } catch { /* non-native fallback, env() handles it */ }

    // Re-apply status bar icon style when returning from NativePlayerActivity or rotating
    visibilityListener = () => {
      if (document.visibilityState === 'visible') applyTheme(preferencesStore.colorScheme);
    };
    resizeListener = () => applyTheme(preferencesStore.colorScheme);
    document.addEventListener('visibilitychange', visibilityListener);
    window.addEventListener('resize', resizeListener, { passive: true });
  }

  if (isNative) {
    await CapacitorApp.addListener("backButton", ({ canGoBack }) => {
      if (isTv) {
        onTvBack(canGoBack, () => CapacitorApp.exitApp());
      } else if (closePopup()) {
        return;
      } else if (route.path === "/" || !canGoBack) {
        CapacitorApp.exitApp();
      } else {
        router.back();
      }
    });
  }

  // Dev browser (?tv=1): Escape stands for the remote's Back. Dialogs and text fields already use it.
  if (isTv && !isNative) {
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !e.isTrusted || isPopupOpen() || (e.target as HTMLElement).matches("input")) return;
      onTvBack(Boolean(window.history.state?.back), () => {});
    }, { capture: true });
  }

  if (isNative || isDesktop) {
    // Not awaited: a slow GitHub check must not delay startup.
    useAppUpdateStore().init().catch((error) => logger.warn("[App] Update check failed:", error));
  }

  if (isAuthenticated.value) {
    try {
      await offlineStore.init();
    } catch (error) {
      logger.error("[App] Failed to initialize offline store:", error);
    }
  }
});

const desktopShell = useDesktopShell();
const desktop = desktopShell.desktop;
// Behind the full-screen music player: out of reach of taps, focus and TalkBack.
const behindPlayer = computed(() => (isAuthenticated.value && audioStore.isExpanded) || undefined);

const tvMenuVisible = computed(() => isAuthenticated.value && route.name !== "login" && route.name !== "Player");

const shellStyle = computed<Record<string, string>>(() => {
  if (isTv) return tvMenuVisible.value ? { marginLeft: `${TV_MENU}px` } : {};
  if (desktop.value) return desktopShell.style.value;
  return contentStyle({
    navVisible: showBottomNav.value,
    wide: wide.value,
    miniVisible: audioStore.isMiniPlayerVisible && !audioStore.isExpanded,
  });
});
</script>
