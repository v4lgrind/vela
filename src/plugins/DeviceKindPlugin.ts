import { registerPlugin } from '@capacitor/core';

/** What kind of device the app runs on. Android only. */
export const DeviceKind = registerPlugin<{ isTelevision(): Promise<{ value: boolean }> }>('DeviceKind');
