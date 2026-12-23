import { registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export interface FoundServer {
  id: string;
  name: string;
  address: string;
}

interface ServerDiscoveryPlugin {
  /** Resolves when the search is over (3 s); servers come through `serverFound` meanwhile. */
  search(): Promise<void>;
  addListener(event: 'serverFound', handler: (server: FoundServer) => void): Promise<PluginListenerHandle>;
}

/** Jellyfin servers of the local network. Android only. */
export const ServerDiscovery = registerPlugin<ServerDiscoveryPlugin>('ServerDiscovery');
