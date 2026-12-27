import { Capacitor } from '@capacitor/core';

import { DeviceKind } from '@/plugins/DeviceKindPlugin';

/**
 * `web` is the app opened in a browser: the hosted client (Dockerfile.web), and
 * `npm run dev`, which also previews Android (`?tv=1`, downloads).
 */
export type ClientPlatform = 'android' | 'linux' | 'windows' | 'web';

interface ClientDeviceInfo {
  clientName: string;
  deviceIdPrefix: string;
  deviceName: string;
}

const desktopPlatform = typeof window !== 'undefined' ? window.desktopRuntime?.platform : undefined;
const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
const isDesktop = Boolean(desktopPlatform);
/** The web client people use. The dev browser is not one: it previews the apps, for UI work and e2e tests. */
const isHostedWeb = !isAndroid && !isDesktop && !import.meta.env.DEV;
let isTv = false;

/** Android gives a television 960 px, too few for its size (the user's choice on a 4K screen). The native player follows: `withTvSize`. */
const TV_PAGE_WIDTH = 1280;

/** Call once before the app mounts. `?tv=1` previews the TV interface in the dev browser. */
export async function detectTelevision(): Promise<void> {
  if (!isAndroid) {
    isTv = !isDesktop && import.meta.env.DEV && new URLSearchParams(window.location.search).get('tv') === '1';
    return;
  }
  try {
    isTv = (await DeviceKind.isTelevision()).value;
    // Not scalable: the WebView would zoom in on a text field that takes the focus.
    if (isTv) document.querySelector<HTMLMetaElement>('meta[name=viewport]')?.setAttribute('content', `width=${TV_PAGE_WIDTH}, user-scalable=no`);
  } catch (error) {
    console.error('[Platform] Failed to read the device kind:', error);
  }
}

export function getClientPlatform(): ClientPlatform {
  if (isAndroid) return 'android';
  if (desktopPlatform === 'win32') return 'windows';
  if (desktopPlatform === 'linux') return 'linux';
  return 'web';
}

const DEVICE_INFO: Record<ClientPlatform, ClientDeviceInfo> = {
  android: { clientName: 'Vela Android', deviceIdPrefix: 'jellyfin-android', deviceName: 'Android' },
  windows: { clientName: 'Vela Desktop', deviceIdPrefix: 'jellyfin-windows', deviceName: 'Windows' },
  linux: { clientName: 'Vela Desktop', deviceIdPrefix: 'jellyfin-linux', deviceName: 'Linux' },
  web: { clientName: 'Vela Web', deviceIdPrefix: 'jellyfin-web', deviceName: 'Web browser' },
};

export function getClientDeviceInfo(): ClientDeviceInfo {
  return DEVICE_INFO[getClientPlatform()];
}

export function usePlatform() {
  return {
    isAndroid,
    isDesktop,
    isNative: isAndroid,
    isHostedWeb,
    /** A web page has nowhere to keep whole films. */
    hasDownloads: !isHostedWeb,
    /** Android TV: remote-only interface. Known once the app mounts: don't read it at module level. */
    isTv,
    platform: getClientPlatform(),
  };
}
