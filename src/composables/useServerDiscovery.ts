import { onBeforeUnmount, onMounted, ref } from 'vue';

import { ServerDiscovery } from '@/plugins/ServerDiscoveryPlugin';
import type { FoundServer } from '@/plugins/ServerDiscoveryPlugin';
import { logger } from '@/utils/logger';

/** Jellyfin servers of the local network, searched for as long as the page is open: the network can come up after Vela. */
export function useServerDiscovery() {
  const servers = ref<FoundServer[]>([]);
  /** The first search is over: servers that answer have had the time to. */
  const searched = ref(false);
  let isOpen = true;

  function add(server: FoundServer) {
    const known = servers.value.findIndex(({ id }) => id === server.id);
    if (known < 0) servers.value.push(server);
    else servers.value[known] = server;
  }

  async function search() {
    const listener = await ServerDiscovery.addListener('serverFound', add);
    try {
      while (isOpen) {
        await ServerDiscovery.search();
        searched.value = true;
      }
    } finally {
      void listener.remove();
    }
  }

  onMounted(() => {
    search().catch((error) => {
      logger.warn('[ServerDiscovery] Search stopped:', error);
      searched.value = true;
    });
  });
  onBeforeUnmount(() => { isOpen = false; });

  return { servers, searched };
}
