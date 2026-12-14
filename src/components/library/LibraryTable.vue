<template>
  <!-- Desktop list view: one table per kind of item. Phones keep the row list. -->
  <table class="w-full table-fixed border-collapse text-body">
    <thead>
      <tr class="border-b border-border-default text-left text-caption font-medium text-text-muted">
        <th v-for="column in columns" :key="column.key" scope="col" class="h-10 px-3 font-medium" :class="column.width">
          {{ t(`library.table.${column.key}`) }}
        </th>
      </tr>
    </thead>
    <tbody>
      <MusicContextMenu v-for="item in items" :key="item.id" :target="item.kind === 'album' ? albumTarget(item) : undefined">
        <tr class="group cursor-pointer border-b border-border-default/60 transition-colors hover:bg-surface-hover"
          @click="open(item)">
          <td class="px-3 py-2">
            <div class="flex min-w-0 items-center gap-3">
              <div class="w-10 shrink-0 overflow-hidden bg-surface-raised" :class="thumbShape">
                <LazyImg :src="imageOf(item)" alt="" :kind="item.kind" class="block size-full object-cover" />
              </div>
              <RouterLink :to="itemRoute(item)" class="truncate font-semibold text-text-heading group-hover:text-accent-purple-light" @click.stop>
                {{ item.title }}
              </RouterLink>
              <DownloadIcon v-if="offlineStore.isItemDownloaded(item.id)" class="size-3.5 shrink-0 text-accent-purple"
                :stroke-width="1.8" :aria-label="t('common.downloaded')" role="img" />
              <Check v-if="item.user.played" class="size-3.5 shrink-0 text-accent-purple" :stroke-width="2.4"
                :aria-label="t('library.table.watched')" role="img" />
            </div>
          </td>
          <td v-for="column in columns.slice(1)" :key="column.key" class="truncate px-3 py-2 text-text-muted"
            :class="column.numeric && 'tabular-nums'">
            {{ column.value(item) }}
          </td>
        </tr>
      </MusicContextMenu>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { Check, Download as DownloadIcon } from 'lucide-vue-next';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import LazyImg from '@/components/LazyImg.vue';
import MusicContextMenu from '@/components/music/MusicContextMenu.vue';
import { useImageUrl } from '@/composables/useBackend';
import { useOfflineArtwork } from '@/composables/useOfflineArtwork';
import type { MediaItem } from '@/domain';
import { formatDuration } from '@/i18n/format';
import { useOfflineStore } from '@/store/offline-store';
import { itemRoute } from '@/utils/libraryView';
import { albumTarget } from '@/utils/musicActions';

type Variant = 'video' | 'albums' | 'playlists' | 'artists';
type Column = { key: string; width?: string; numeric?: boolean; value: (item: MediaItem) => string };

const props = defineProps<{ items: MediaItem[]; variant: Variant }>();

const { t, locale } = useI18n();
const router = useRouter();
const imageUrl = useImageUrl();
const { artworkUrl } = useOfflineArtwork();
const offlineStore = useOfflineStore();

const THUMB = { width: 40, height: 60 };
const THUMB_SQUARE = { width: 40, height: 40 };

const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', year: 'numeric' }));
const year = (item: MediaItem) => (item.year ? String(item.year) : '');
const field = <K extends string>(item: MediaItem, key: K) => (item as unknown as Record<K, unknown>)[key];

/** Count columns (Contenu, Albums) only when the server sent a count for some row. */
const has = (key: string) => props.items.some((item) => typeof field(item, key) === 'number');

const columns = computed<Column[]>(() => {
  const title: Column = { key: props.variant === 'albums' ? 'album' : props.variant === 'playlists' ? 'playlist' : props.variant === 'artists' ? 'artist' : 'title', value: () => '' };
  switch (props.variant) {
    case 'albums':
      return [title,
        { key: 'artist', width: 'w-[30%]', value: (item) => ((field(item, 'artists') as { name: string }[] | undefined) ?? []).map((a) => a.name).join(', ') },
        { key: 'year', width: 'w-24', numeric: true, value: year }];
    case 'playlists':
      return has('itemCount')
        ? [title, { key: 'content', width: 'w-40', value: (item) => (typeof field(item, 'itemCount') === 'number' ? t('library.count.songs', field(item, 'itemCount') as number) : '') }]
        : [title];
    case 'artists':
      return has('albumCount')
        ? [title, { key: 'albums', width: 'w-24', numeric: true, value: (item) => String(field(item, 'albumCount') ?? '') }]
        : [title];
    default:
      return [title,
        { key: 'genre', width: 'w-[18%]', value: (item) => item.genres[0] ?? '' },
        { key: 'year', width: 'w-20', numeric: true, value: year },
        { key: 'duration', width: 'w-28', numeric: true, value: (item) => (item.durationMs ? formatDuration(Math.round(item.durationMs / 60_000) * 60) : '') },
        { key: 'added', width: 'w-36', numeric: true, value: (item) => (item.addedAt ? dateFormat.value.format(new Date(item.addedAt)) : '') }];
  }
});

const thumbShape = computed(() => (props.variant === 'video' ? 'aspect-[2/3] rounded-md' : props.variant === 'artists' ? 'aspect-square rounded-full' : 'aspect-square rounded-md'));

function imageOf(item: MediaItem) {
  return artworkUrl(item.id, imageUrl(item.images.poster, props.variant === 'video' ? THUMB : THUMB_SQUARE));
}

function open(item: MediaItem) {
  router.push(itemRoute(item));
}
</script>
