import type { Capabilities, ClientIdentity, MediaBackend, ServerConnection } from '@/domain';

import { createJellyfinCatalog } from './catalog';
import { planDownload } from './downloads';
import { createAccountPreferences } from './preferences';
import { pushOfflineProgress } from './userData';
import { JellyfinClient } from './client';
import { jellyfinImageUrl } from './mappers';
import { createJellyfinLive } from './live';
import { createJellyfinMusic } from './music';
import { negotiate } from './playback/negotiate';
import { createReporter, fetchChapters, fetchMarkers, fetchStreamInfo, fetchTrickplay } from './playback/session';

const CAPABILITIES: Capabilities = {
  music: true,
  downloads: true,
  transcodedDownloads: true,
  markers: true,
  chapters: true,
  trickplay: true,
  lyrics: true,
  favorites: true,
  similar: true,
  personPages: true,
  serverStreamInfo: true,
  cast: true,
  androidAuto: true,
  radio: true,
};

export function createJellyfinBackend(connection: ServerConnection, token: string, identity: ClientIdentity): MediaBackend {
  const client = new JellyfinClient(connection, token, identity);
  const catalog = createJellyfinCatalog(client);
  return {
    kind: 'jellyfin',
    connection,
    capabilities: CAPABILITIES,
    castMode: 'jellyfin-receiver',
    imageUrl: (ref, size) => jellyfinImageUrl(connection.baseUrl, ref, size),
    authHeaders: () => ({ Authorization: client.authorization }),
    catalog,
    music: createJellyfinMusic(client),
    live: createJellyfinLive(client),
    userData: {
      setPlayed: (id, played) => client.send(played ? 'POST' : 'DELETE', `/UserPlayedItems/${id}`, { userId: client.userId }),
      setFavorite: (id, favorite) => client.send(favorite ? 'POST' : 'DELETE', `/UserFavoriteItems/${id}`, { userId: client.userId }),
      pushOfflineProgress: (progress) => pushOfflineProgress(client, progress),
    },
    preferences: createAccountPreferences(client),
    playback: {
      negotiate: (request) => negotiate(client, request),
      reporter: (plan, itemId) => createReporter(client, plan, itemId),
      markers: (id) => fetchMarkers(client, id),
      chapters: (id) => fetchChapters(client, id),
      trickplay: (id, versionId) => fetchTrickplay(client, id, versionId),
      streamInfo: (plan) => fetchStreamInfo(client, plan),
    },
    downloads: { plan: async (request) => planDownload(client, request, await catalog.item(request.itemId)) },
    signOut: () => client.send('POST', '/Sessions/Logout'),
  };
}
