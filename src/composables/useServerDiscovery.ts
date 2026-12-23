import { reactive } from 'vue';

import { ServerDiscovery } from '@/plugins/ServerDiscoveryPlugin';
import type { FoundServer } from '@/plugins/ServerDiscoveryPlugin';
import { logger } from '@/utils/logger';

/** Jellyfin servers of the local network. What was found stays there when the search is stopped, then started again. */
export function useServerDiscovery() {
  const found = reactive({
    servers: [] as FoundServer[],
    /** A first search is over: servers that answer have had the time to. */
    searched: false,
  });
  let isRunning = false;
  let isWanted = false;

  function add(server: FoundServer) {
    const known = found.servers.findIndex(({ id }) => id === server.id);
    if (known < 0) found.servers.push(server);
    else found.servers[known] = server;
  }

  /** Until `stop`: the network can come up after Vela. */
  async function start() {
    isWanted = true;
    if (isRunning) return;
    isRunning = true;
    try {
      const listener = await ServerDiscovery.addListener('serverFound', add);
      try {
        while (isWanted) {
          await ServerDiscovery.search();
          found.searched = true;
        }
      } finally {
        void listener.remove();
      }
    } catch (error) {
      logger.warn('[ServerDiscovery] Search stopped:', error);
      found.searched = true;
    } finally {
      isRunning = false;
    }
  }
  const stop = () => { isWanted = false; };

  return { found, start, stop };
}
