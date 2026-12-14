<template>
  <!-- --shell-bottom: space the nav bar and mini player take, for fixed page parts (A–Z index). -->
  <!-- inert behind the full-screen music player: out of reach of taps, focus and TalkBack. -->
  <div :style="{ marginLeft: shellStyle.marginLeft, marginRight: shellStyle.marginRight, '--shell-bottom': shellStyle.paddingBottom ?? '0px' }"
    :inert="(isAuthenticated && audioStore.isExpanded) || undefined">
    <!-- Library lists stay alive while an item opened from them is shown, so
         going back keeps their loaded pages and scroll position. -->
    <router-view v-slot="{ Component }">
      <keep-alive include="LibraryItemsPage" :max="3">
        <component :is="Component" :key="route.path" :style="{ paddingBottom: shellStyle.paddingBottom }" />
      </keep-alive>
    </router-view>
  </div>
  <!-- Desktop (>= 1280px): sidebar, full-width player bar and queue/lyrics panel replace the nav and mini player. -->
  <template v-if="desktop">
    <DesktopSidebar v-if="showBottomNav" :style="{ '--player-bar': playerBarSpace }" />
    <DesktopSidePanel v-if="panelOpen" :style="{ '--player-bar': playerBarSpace }" />
    <DesktopPlayerBar v-if="playerVisible" />
  </template>
  <template v-else>
    <MiniAudioPlayer
      v-if="isAuthenticated && audioStore.isMiniPlayerVisible && !audioStore.isExpanded"
    />
    <AppNav v-if="showBottomNav" />
  </template>
  <ExpandedAudioPlayer v-if="isAuthenticated && audioStore.isExpanded" />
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
import AppToast from "@/components/ui/toast/AppToast.vue";
import AppUpdatePrompt from "@/components/update/AppUpdatePrompt.vue";
import { useSessionStore } from "@/store/session-store";
import { useAudioPlayerStore } from "@/store/audio-player-store";
import { useOfflineStore } from "@/store/offline-store";
import { usePreferencesStore } from "@/store/preferences-store";
import { useAppUpdateStore } from "@/store/app-update-store";
import { useDpadNavigation } from "@/composables/useDpadNavigation";
import { usePlatform } from "@/composables/usePlatform";
import { useBottomNavVisible } from "@/composables/useBottomNav";
import { useWideLayout } from "@/composables/useWideLayout";
import { useDesktopLayout } from "@/composables/useDesktopLayout";
import { usePlayerPanel } from "@/composables/usePlayerPanel";
import { contentStyle, desktopContentStyle } from "@/utils/shellLayout";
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
const { isNative, isDesktop } = usePlatform();
const isAuthenticated = computed(() => session.isAuthenticated);

// The audio queue belongs to the account it was started from: signing out,
// removing it or switching accounts stops it (its tracks cannot load anymore).
watch(() => session.activeKey, (key, previous) => {
  if (previous && key !== previous) audioStore.stop();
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

function applyTheme(scheme: 'dark' | 'light' | 'system') {
  const html = document.documentElement;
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
  (isForce, wasForce) => {
    if (wasForce && !isForce && offlineStore.isFullyOnline) {
      offlineStore.syncWatchProgress();
    }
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
      if (route.path === "/" || !canGoBack) {
        CapacitorApp.exitApp();
      } else {
        router.back();
      }
    });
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

const { desktop, sidebarWide } = useDesktopLayout();
const { panel } = usePlayerPanel();
// Desktop player bar: hidden on the video player and behind the full-screen music player.
const playerVisible = computed(() =>
  isAuthenticated.value && audioStore.isMiniPlayerVisible && !audioStore.isExpanded && route.name !== 'Player');
const panelOpen = computed(() => playerVisible.value && panel.value !== 'none');

const shellStyle = computed<Record<string, string>>(() => {
  if (!desktop.value) {
    return contentStyle({
      navVisible: showBottomNav.value,
      wide: wide.value,
      miniVisible: audioStore.isMiniPlayerVisible && !audioStore.isExpanded,
    });
  }
  const style = desktopContentStyle({
    sidebarWide: sidebarWide.value,
    panelOpen: panelOpen.value,
    playerVisible: playerVisible.value,
  });
  // No sidebar on login or the video player: the page keeps the full width.
  return showBottomNav.value ? style : { ...style, marginLeft: '0px' };
});
// Height the player bar takes, for the sidebar and panel bottoms (fixed siblings of the page).
const playerBarSpace = computed(() => (playerVisible.value ? shellStyle.value.paddingBottom : '0px'));
</script>
