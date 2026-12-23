import { Capacitor } from '@capacitor/core';

import { DeviceKind } from '@/plugins/DeviceKindPlugin';

/**
 * Supported targets are Android, Windows and Linux. `dev` is the app opened in a
 * plain browser (npm run dev, e2e tests, screenshots): a development tool only.
 */
export type ClientPlatform = 'android' | 'linux' | 'windows' | 'dev';

interface ClientDeviceInfo {
  clientName: string;
  deviceIdPrefix: string;
  deviceName: string;
}

const desktopPlatform = typeof window !== 'undefined' ? window.desktopRuntime?.platform : undefined;
const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
const isDesktop = Boolean(desktopPlatform);
let isTv = false;

/** Call once before the app mounts. `?tv=1` previews the TV interface in the dev browser. */
export async function detectTelevision(): Promise<void> {
  if (!isAndroid) {
    isTv = !isDesktop && import.meta.env.DEV && new URLSearchParams(window.location.search).get('tv') === '1';
    return;
  }
  try {
    isTv = (await DeviceKind.isTelevision()).value;
  } catch (error) {
    console.error('[Platform] Failed to read the device kind:', error);
  }
}

export function getClientPlatform(): ClientPlatform {
  if (isAndroid) return 'android';
  if (desktopPlatform === 'win32') return 'windows';
  if (desktopPlatform === 'linux') return 'linux';
  return 'dev';
}

const DEVICE_INFO: Record<ClientPlatform, ClientDeviceInfo> = {
  android: { clientName: 'Vela Android', deviceIdPrefix: 'jellyfin-android', deviceName: 'Android' },
  windows: { clientName: 'Vela Desktop', deviceIdPrefix: 'jellyfin-windows', deviceName: 'Windows' },
  linux: { clientName: 'Vela Desktop', deviceIdPrefix: 'jellyfin-linux', deviceName: 'Linux' },
  dev: { clientName: 'Vela Dev', deviceIdPrefix: 'jellyfin-dev', deviceName: 'Dev browser' },
};

export function getClientDeviceInfo(): ClientDeviceInfo {
  return DEVICE_INFO[getClientPlatform()];
}

export function usePlatform() {
  return {
    isAndroid,
    isDesktop,
    isNative: isAndroid,
    /** Android TV: remote-only interface. Known once the app mounts: don't read it at module level. */
    isTv,
    platform: getClientPlatform(),
  };
}
