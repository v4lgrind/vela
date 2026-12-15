<template>
  <!-- Desktop songs tab: Spotify-style table. Double-click (or Enter) plays from a song; right click keeps the music menu. -->
  <table class="w-full table-fixed border-collapse text-body">
    <thead>
      <tr class="border-b border-border-default text-left text-caption font-medium text-text-muted">
        <th scope="col" class="h-10 w-14 px-3 text-center font-medium">{{ t('library.table.number') }}</th>
        <th v-for="column in columns" :key="column.by" scope="col" class="h-10 px-3 font-medium" :class="column.width"
          :aria-sort="canSort ? ariaSort(column.by) : undefined">
          <button v-if="canSort" type="button" class="inline-flex min-h-8 items-center gap-1 rounded-md hover:text-text-heading"
            :class="sortBy === column.by && 'text-text-heading'" @click="sortOn(column.by)">
            {{ t(column.label) }}
            <component :is="sortOrder === 'asc' ? ChevronUp : ChevronDown" v-if="sortBy === column.by" class="size-3.5" :stroke-width="1.8" aria-hidden="true" />
          </button>
          <template v-else>{{ t(column.label) }}</template>
        </th>
        <th v-if="canFavorite" scope="col" class="h-10 w-14 px-3" :aria-label="t('library.table.like')" />
        <th v-if="!canSort" scope="col" class="h-10 w-20 px-3 text-right font-medium" :aria-label="t('library.table.duration')">
          <Clock3 class="ml-auto size-4" :stroke-width="1.8" aria-hidden="true" />
        </th>
        <th v-else scope="col" class="h-10 w-20 px-3 text-right font-medium" :aria-sort="ariaSort('duration')">
          <button type="button" class="inline-flex min-h-8 items-center gap-1 rounded-md hover:text-text-heading"
            :class="sortBy === 'duration' && 'text-text-heading'" :aria-label="t('library.table.duration')" @click="sortOn('duration')">
            <Clock3 class="size-4" :stroke-width="1.8" aria-hidden="true" />
            <component :is="sortOrder === 'asc' ? ChevronUp : ChevronDown" v-if="sortBy === 'duration'" class="size-3.5" :stroke-width="1.8" aria-hidden="true" />
          </button>
        </th>
      </tr>
    </thead>
    <tbody>
      <MusicContextMenu v-for="(song, i) in songs" :key="song.id" :target="trackTarget(song)" :track="song">
        <tr tabindex="0" class="group select-none border-b border-border-default/60 outline-none transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover"
          @click="tapPlay(i)" @dblclick="emit('play', i)" @keydown.enter.self="emit('play', i)">
          <td class="px-3 py-1.5 text-center tabular-nums text-text-muted">
            <span class="group-hover:hidden group-focus-visible:hidden" :class="isCurrent(song) && 'text-accent-purple'">{{ album ? song.trackNumber || i + 1 : i + 1 }}</span>
            <button type="button" :class="HIT_44" class="hidden size-8 place-items-center rounded-full text-text-heading group-hover:inline-grid group-focus-visible:inline-grid"
              :aria-label="t('common.play')" @click.stop="emit('play', i)" @dblclick.stop>
              <Play class="size-4 fill-current" :stroke-width="1.8" />
            </button>
          </td>
          <td class="px-3 py-1.5">
            <div class="flex min-w-0 items-center gap-3">
              <div v-if="!album" class="size-10 shrink-0 overflow-hidden rounded-md bg-surface-raised">
                <LazyImg :src="coverOf(song)" alt="" kind="album" class="block size-full object-cover" />
              </div>
              <div class="min-w-0">
                <div data-song-title class="truncate font-semibold" :class="isCurrent(song) ? 'text-accent-purple' : 'text-text-heading'">{{ song.title }}</div>
                <div class="truncate text-caption text-text-muted">{{ artistOf(song) }}</div>
              </div>
              <DownloadIcon v-if="offlineStore.isItemDownloaded(song.id)" class="size-3.5 shrink-0 text-accent-purple"
                :stroke-width="1.8" :aria-label="t('common.downloaded')" role="img" />
            </div>
          </td>
          <td v-if="!album" class="truncate px-3 py-1.5 text-text-muted">{{ song.albumTitle ?? '' }}</td>
          <td v-if="canFavorite" class="px-3 py-1.5 text-center">
            <button type="button" data-like :class="[HIT_44, song.user.favorite ? 'text-accent-purple' : 'text-text-muted opacity-0 hover:text-text-heading group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100']"
              class="inline-grid size-8 place-items-center rounded-full transition-opacity"
              :aria-label="t('library.table.like')" :aria-pressed="song.user.favorite" @click.stop="emit('favorite', song)" @dblclick.stop>
              <Heart class="size-4" :class="song.user.favorite && 'fill-current'" :stroke-width="1.8" />
            </button>
          </td>
          <td class="px-3 py-1.5 text-right tabular-nums text-text-muted">{{ formatMsDuration(song.durationMs) }}</td>
        </tr>
      </MusicContextMenu>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronUp, Clock3, Download as DownloadIcon, Heart, Play } from 'lucide-vue-next';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import LazyImg from '@/components/LazyImg.vue';
import MusicContextMenu from '@/components/music/MusicContextMenu.vue';
import { useImageUrl } from '@/composables/useBackend';
import { useOfflineArtwork } from '@/composables/useOfflineArtwork';
import type { SortField, Track } from '@/domain';
import { useOfflineStore } from '@/store/offline-store';
import { formatMsDuration } from '@/utils/helpers';
import { trackTarget } from '@/utils/musicActions';

type Order = 'asc' | 'desc';

const props = withDefaults(defineProps<{
  songs: Track[]; currentId?: string; sortBy?: SortField; sortOrder?: Order; canFavorite: boolean;
  /** An album's own tracks: track numbers, no cover, no Album column, no sorting. */
  album?: boolean;
  /** False keeps the given order (albums, playlists): plain headers. */
  sortable?: boolean;
}>(), { sortable: true });
const emit = defineEmits<{ play: [number]; sort: [{ by: SortField; order: Order }]; favorite: [Track] }>();

// Columns: # · Titre · Album · ♥ · Durée (the duration header is a clock, after ♥).
const SORTABLE: { by: SortField; label: string; width?: string }[] = [
  { by: 'title', label: 'library.table.title' },
  { by: 'album', label: 'library.table.album', width: 'w-[32%]' },
];

const canSort = computed(() => props.sortable && !props.album);
const columns = computed(() => (props.album ? SORTABLE.slice(0, 1) : SORTABLE));

const { t } = useI18n();
const imageUrl = useImageUrl();
const { artworkUrl } = useOfflineArtwork();
const offlineStore = useOfflineStore();
const COVER = { width: 40, height: 40 };

/** 32 px buttons, 44 px to the finger. */
const HIT_44 = "relative after:absolute after:-inset-1.5 after:content-['']";
/** Touch screens (landscape tablets) have no double click: a tap plays the row. */
function tapPlay(index: number) {
  if (window.matchMedia?.('(pointer: coarse)').matches) emit('play', index);
}

const isCurrent = (song: Track) => song.id === props.currentId;
const artistOf = (song: Track) => song.artists.map((a) => a.name).join(', ') || song.albumArtist || '';
const coverOf = (song: Track) => artworkUrl(song.albumId ?? song.id, imageUrl(song.images.poster, COVER));

function ariaSort(by: SortField) {
  if (props.sortBy !== by) return undefined;
  return props.sortOrder === 'asc' ? 'ascending' : 'descending';
}

function sortOn(by: SortField) {
  emit('sort', { by, order: props.sortBy === by && props.sortOrder === 'asc' ? 'desc' : 'asc' });
}
</script>
