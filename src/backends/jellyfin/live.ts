import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import type { Channel, LivePort } from '@/domain';

import type { JellyfinClient } from './client';
import { toMediaItem } from './mappers';

export function createJellyfinLive(client: JellyfinClient): LivePort {
  return {
    channels: async () => {
      // Jellyfin builds a channel's sort name from its number.
      const page = await client.get<{ Items?: BaseItemDto[] }>('/LiveTv/Channels', {
        userId: client.userId, addCurrentProgram: true, fields: ['Overview'], sortBy: ['SortName'], sortOrder: 'Ascending',
      });
      return (page.Items ?? []).map(toMediaItem) as Channel[];
    },
  };
}
