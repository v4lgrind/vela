import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';

import type { Channel, GuideProgram, LivePort } from '@/domain';

import type { JellyfinClient } from './client';
import { toMediaItem, toProgram } from './mappers';

export function createJellyfinLive(client: JellyfinClient): LivePort {
  return {
    channels: async () => {
      // Jellyfin builds a channel's sort name from its number.
      const page = await client.get<{ Items?: BaseItemDto[] }>('/LiveTv/Channels', {
        userId: client.userId, addCurrentProgram: true, sortBy: ['SortName'], sortOrder: 'Ascending',
      });
      return (page.Items ?? []).map(toMediaItem) as Channel[];
    },
    guide: async (from, to) => {
      const page = await client.get<{ Items?: BaseItemDto[] }>('/LiveTv/Programs', {
        userId: client.userId, minEndDate: from.toISOString(), maxStartDate: to.toISOString(),
        sortBy: ['StartDate'], fields: ['Overview'], enableImages: false, enableUserData: false, enableTotalRecordCount: false,
      });
      return (page.Items ?? []).flatMap((dto): GuideProgram[] => {
        const program = toProgram(dto);
        return program && dto.ChannelId ? [{ ...program, channelId: dto.ChannelId, summary: dto.Overview ?? undefined }] : [];
      });
    },
  };
}
