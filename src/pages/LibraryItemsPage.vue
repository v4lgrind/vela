<template>
  <AppPage class="flex min-h-dvh flex-col bg-background pb-6 text-text-primary"
    :class="isTv ? 'pl-7 pr-12 pt-7 md:pl-7 md:pr-12 xl:pl-7 xl:pr-12' : showIndex && 'pr-12 md:pr-12'">
    <TvLibraryToolbar v-if="isTv" :title="libraryName" :sort-by="sortBy" :sort-order="sortOrder" :genres="availableGenres"
      :selected-genres="selectedGenres" :unplayed="unplayedOnly" :favorites="favoritesOnly" :can-favorite="canFavorite" :view-mode="viewMode"
      @sort="setSort" @order="setOrder" @toggle-genre="toggleGenre" @toggle-unplayed="toggleUnplayed" @toggle-favorites="toggleFavorites"
      @view="setViewMode" />
    <!-- The A–Z index starts lower: on phones the header and the tabs keep the full width. -->
    <PageHeader v-else back compact :title="libraryName" :subtitle="countLabel" class="mb-2" :class="showIndex && 'max-md:-mr-8'">
      <template #actions>
        <Button v-if="isMusicLibrary" variant="secondary" size="icon" class="rounded-full" :aria-label="t('library.music.shuffleAll')"
          :disabled="shuffleLoading" @click="shuffleLibrary">
          <Loader2 v-if="shuffleLoading" class="size-5 animate-spin" />
          <Shuffle v-else class="size-5" />
        </Button>
        <!-- Phones and tablets: view mode, sort & filter sheet -->
        <template v-if="!desktop && !showCharts">
          <Button v-if="!showSongList" variant="ghost" size="icon" class="rounded-full" :aria-label="t('library.toggleView')" @click="toggleViewMode">
            <List v-if="viewMode === 'grid'" class="size-5" />
            <LayoutGrid v-else class="size-5" />
          </Button>
          <Button variant="secondary" size="icon" class="relative rounded-full"
            :aria-label="t('library.sortAndFilter')" @click="sheetOpen = true">
            <SlidersHorizontal class="size-5" />
            <span v-if="activeFilterCount"
              class="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-purple px-1 text-[11px] font-bold text-accent-ink">
              {{ activeFilterCount }}
            </span>
          </Button>
        </template>
      </template>
    </PageHeader>

    <!-- Music library sections: tabs switch what is listed -->
    <Tabs v-if="isMusicLibrary" :model-value="musicTab" class="mb-3" :class="showIndex && 'max-md:-mr-8'" @update:model-value="selectMusicTab($event as MusicTab)">
      <TabsList class="max-sm:justify-between max-sm:gap-3">
        <TabsTrigger v-for="tab in visibleMusicTabs" :key="tab.value" :value="tab.value">{{ t(tab.label) }}</TabsTrigger>
      </TabsList>
    </Tabs>

    <MusicCharts v-if="showCharts" :library-id="libraryId" class="flex-1" />

    <LibraryToolbar v-if="desktop && !showCharts" :music="isMusicLibrary" :songs="showSongList" :offline="isOffline"
      :downloaded="downloadedOnly" :unplayed="unplayedOnly" :favorites="favoritesOnly"
      :genres="availableGenres" :selected-genres="selectedGenres" :sort-by="sortBy" :sort-order="sortOrder" :view-mode="viewMode"
      :sort-choices="sortOptions(sortScope)" @toggle-downloaded="toggleDownloaded" @toggle-unplayed="toggleUnplayed" @toggle-favorites="toggleFavorites"
      @toggle-genre="toggleGenre" @reset="resetQuickFilters" @sort="setSort" @order="setOrder" @view="setViewMode" />

    <!-- Phones and tablets: quick toggles, active filters summary (on its own line when there is no room) -->
    <section v-else-if="!showCharts && !isTv" class="mb-4 flex flex-wrap items-center gap-2">
      <Toggle variant="outline" class="shrink-0 gap-1.5" :model-value="localMode" :disabled="isOffline"
        @update:model-value="toggleDownloaded">
        <WifiOff v-if="isOffline" /><DownloadIcon v-else /> {{ t('library.downloaded') }}
      </Toggle>
      <Toggle v-if="!isMusicLibrary" variant="outline" class="shrink-0 gap-1.5"
        :model-value="unplayedOnly" @update:model-value="toggleUnplayed">
        <EyeOff /> {{ t('library.unwatched') }}
      </Toggle>
      <Toggle v-else variant="outline" class="shrink-0 gap-1.5"
        :model-value="favoritesOnly" @update:model-value="toggleFavorites">
        <Heart /> {{ t('library.favorites') }}
      </Toggle>
      <button v-if="filterSummary" class="min-h-11 min-w-0 flex-1 basis-40 truncate text-left text-caption text-text-muted"
        @click="sheetOpen = true">
        {{ filterSummary }}
      </button>
    </section>
    <p v-if="isOffline" class="-mt-2 mb-3 text-caption text-text-muted">{{ t(isTv ? 'tv.offline' : 'library.offlineLocked') }}</p>

    <Drawer v-model:open="sheetOpen" :should-scale-background="false">
      <DrawerContent class="max-h-[85dvh] border-border-default bg-surface md:mx-auto md:max-w-xl">
        <div class="flex flex-col gap-3 overflow-y-auto px-4 pt-3 pb-[calc(16px+var(--sab,env(safe-area-inset-bottom,0px)))]">
          <div class="flex items-center justify-between">
            <DrawerTitle class="text-section font-bold text-text-heading">{{ t('library.sortAndFilter') }}</DrawerTitle>
            <Button v-if="activeFilterCount || unplayedOnly || favoritesOnly" variant="link" size="sm"
              class="text-accent-purple" @click="resetFilters">
              {{ t('library.reset') }}
            </Button>
          </div>
          <DrawerDescription class="sr-only">{{ t('library.sortAndFilter') }}</DrawerDescription>

          <h3 class="text-label font-semibold uppercase tracking-wide text-text-muted">{{ t('library.sortBy') }}</h3>
          <div class="flex flex-wrap gap-2">
            <Toggle v-for="option in sortOptions(sortScope)" :key="option.value" variant="outline" size="sm"
              :model-value="sortBy === option.value" @update:model-value="setSort(option.value)">
              {{ t(option.label) }}
            </Toggle>
          </div>
          <div class="grid grid-cols-2 gap-1 rounded-full border border-border-default bg-surface-hover p-1">
            <button v-for="order in SORT_ORDERS" :key="order.value"
              class="relative h-9 rounded-full text-sm font-medium transition-colors after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']"
              :class="sortOrder === order.value ? 'bg-accent-purple text-accent-ink' : 'text-text-muted'"
              :aria-pressed="sortOrder === order.value" @click="setOrder(order.value)">
              {{ order.arrow }} {{ t(order.label) }}
            </button>
          </div>

          <h3 class="mt-2 text-label font-semibold uppercase tracking-wide text-text-muted">{{ t('library.show') }}</h3>
          <div class="flex flex-wrap gap-2">
            <Toggle v-if="!isMusicLibrary" variant="outline" size="sm" :model-value="unplayedOnly" @update:model-value="toggleUnplayed">
              {{ t('library.unwatched') }}
            </Toggle>
            <Toggle variant="outline" size="sm" :model-value="favoritesOnly" @update:model-value="toggleFavorites">
              {{ t('library.favorites') }}
            </Toggle>
          </div>

          <template v-if="availableGenres.length">
            <h3 class="mt-2 text-label font-semibold uppercase tracking-wide text-text-muted">{{ t('library.genres') }}</h3>
            <div class="flex flex-wrap gap-2">
              <Toggle v-for="genre in availableGenres" :key="genre" variant="outline" size="sm"
                :model-value="selectedGenres.includes(genre)" @update:model-value="toggleGenre(genre)">
                {{ genre }}
              </Toggle>
            </div>
          </template>

          <DrawerClose as-child>
            <Button class="mt-3 h-12 rounded-2xl text-body font-bold">{{ t('library.showResults', { count: countLabel ?? '' }) }}</Button>
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>

    <section v-if="!showCharts" data-tv-start class="flex-1 relative">
      <!-- Songs: a sortable table on desktop; on phones a tap plays this page from that song -->
      <SongTable v-if="showSongList && desktop" :songs="songs" :current-id="audioStore.currentTrack?.id"
        :sort-by="sortBy" :sort-order="sortOrder" :can-favorite="canFavorite"
        @play="playSongs" @sort="sortSongs" @favorite="toggleSongFavorite" />
      <ul v-else-if="showSongList" class="list-none p-0 m-0 flex flex-col">
        <MusicContextMenu v-for="(song, i) in songs" :key="song.id" :target="trackTarget(song)" :track="song">
        <li
          class="flex items-center gap-3 py-2 px-1 border-b border-border-default cursor-pointer active:opacity-80 select-none"
          :class="audioStore.currentTrack?.id === song.id && 'bg-accent-purple/10'"
          @click="playSongs(i)">
          <div class="size-12 shrink-0 rounded-md overflow-hidden bg-black/60">
            <LazyImg :src="songImageUrl(song)" :alt="song.albumTitle" kind="album"
              class="w-full h-full object-cover block" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-sm font-semibold text-text-heading truncate"
              :class="audioStore.currentTrack?.id === song.id && 'text-accent-purple-light'">{{ song.title }}</div>
            <div class="text-xs text-text-muted truncate">{{ [song.albumArtist || song.artists[0]?.name, song.albumTitle].filter(Boolean).join(' · ') }}</div>
          </div>
          <DownloadIcon v-if="offlineStore.isItemDownloaded(song.id)" class="size-3.5 shrink-0 text-accent-purple" :aria-label="t('common.downloaded')" />
          <Loader2 v-else-if="downloadStore.isDownloading(song.id)" class="size-3.5 shrink-0 animate-spin text-accent-purple" />
          <span v-if="song.durationMs" class="text-xs text-text-subtle tabular-nums shrink-0">{{ formatMsDuration(song.durationMs) }}</span>
          <TrackActionsMenu :track="song" @play-next="enqueueSong(song, 'next')" @add-to-queue="enqueueSong(song, 'end')" />
        </li>
        </MusicContextMenu>
      </ul>

      <!-- Television: seven posters per row whatever its size, their actions open by holding OK -->
      <ul v-else-if="isTv && viewMode === 'grid'" class="m-0 grid list-none grid-cols-7 gap-x-3 gap-y-5 p-0">
        <li v-for="item in items" :key="item.id">
          <TvCard :item="item" :title="item.title" captioned fill :data-focus-key="item.id" @click="open(item)" @tv-hold="holdItem(item)" />
        </li>
      </ul>

      <!-- Grid view -->
      <ul v-else-if="viewMode === 'grid'" class="list-none p-0 m-0 grid grid-cols-3 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:gap-4
          xl:grid-cols-[repeat(auto-fill,minmax(max(180px,calc((100%-144px)/7)),1fr))] xl:gap-6">
        <MusicContextMenu v-for="item in items" :key="item.id" :target="item.kind === 'album' ? albumTarget(item) : undefined">
        <li class="group select-none">
          <!-- Poster with overlay -->
          <div class="relative w-full rounded-xl overflow-hidden bg-surface-raised"
            :class="isSquare(item) ? 'aspect-square' : 'aspect-[2/3]'">
            <router-link
              :to="itemRoute(item)"
              class="block w-full h-full">
              <LazyImg :src="itemImageUrl(item)" :alt="item.title" :kind="item.kind"
                class="w-full h-full object-cover block" />
            </router-link>

            <!-- Watched badge -->
            <div v-if="item.user.played"
              class="absolute top-1.5 right-1.5 size-[18px] rounded-full bg-accent-purple flex items-center justify-center pointer-events-none">
              <Check class="size-[11px] text-accent-ink" :stroke-width="3" />
            </div>
            <!-- Download badge -->
            <div v-if="offlineStore.isItemDownloaded(item.id)"
              class="absolute top-1.5 left-1.5 size-5 rounded-full bg-accent-purple flex items-center justify-center pointer-events-none">
              <DownloadIcon class="size-[11px] text-accent-ink" />
            </div>
            <div v-else-if="downloadStore.isDownloading(item.id)"
              class="absolute top-1.5 left-1.5 size-5 rounded-full bg-accent-purple flex items-center justify-center pointer-events-none">
              <Loader2 class="size-[11px] text-accent-ink animate-spin" />
            </div>

            <!-- Action overlay: mouse only, touch screens keep the poster clear (play and watched live on the detail page) -->
            <div v-if="!isSquare(item) && item.kind !== 'collection'"
              class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent hidden pointer-fine:flex items-end justify-center gap-4 pb-2.5 transition-opacity duration-200 opacity-0 group-hover:opacity-100 pointer-events-none">
              <button
                @click.prevent.stop="playItem(item)"
                :disabled="playingId === item.id"
                class="relative flex size-7 items-center justify-center after:absolute after:-inset-2 after:content-[''] bg-white/90 hover:bg-white text-black rounded-full shadow-lg transition-all active:scale-95 disabled:opacity-60 pointer-events-auto"
                :aria-label="t('common.play')">
                <Loader2 v-if="playingId === item.id" class="size-3.5 animate-spin" />
                <Play v-else class="size-3.5 fill-black stroke-none" />
              </button>
              <button
                @click.prevent.stop="toggleWatched(item)"
                :disabled="watchingId === item.id"
                class="relative flex size-7 items-center justify-center after:absolute after:-inset-2 after:content-[''] rounded-full shadow-lg transition-all active:scale-95 disabled:opacity-60 pointer-events-auto"
                :class="item.user.played ? 'bg-accent-purple text-accent-ink' : 'bg-white/90 hover:bg-white text-black'"
                :aria-label="item.user.played ? t('common.markUnwatched') : t('common.markWatched')">
                <Check class="size-3.5" />
              </button>
            </div>
          </div>

          <div class="mt-1.5 px-0.5">
            <div class="text-caption font-medium text-text-heading truncate xl:mt-0.5 xl:text-body xl:font-semibold" :title="item.title">{{ item.title }}</div>
            <div v-if="item.year" class="text-label font-normal text-text-muted xl:text-caption">{{ item.year }}</div>
          </div>
        </li>
        </MusicContextMenu>
      </ul>

      <!-- List view: a table on desktop, rows on phones and tablets -->
      <LibraryTable v-else-if="desktop" :items="items" :variant="tableVariant" />
      <ul v-else class="list-none p-0 m-0 flex flex-col">
        <MusicContextMenu v-for="item in items" :key="item.id" :target="item.kind === 'album' ? albumTarget(item) : undefined">
        <li class="select-none">
          <router-link
            :to="itemRoute(item)"
            v-bind="tvItem(item.id)" data-tv-line @tv-hold="holdItem(item)" @click="markOpened(item)"
            class="flex items-center gap-3 py-2.5 px-1 border-b border-border-default hover:bg-surface-hover transition-colors active:opacity-80">
            <!-- Thumbnail -->
            <div class="w-[72px] shrink-0 rounded-md overflow-hidden bg-black/60"
              :class="isSquare(item) ? 'aspect-square' : 'aspect-[2/3]'">
              <LazyImg :src="itemImageUrl(item)" :alt="item.title" :kind="item.kind"
                class="w-full h-full object-cover block" />
            </div>
            <!-- Info -->
            <div class="flex-1 min-w-0">
              <div class="text-sm font-semibold text-text-heading truncate">{{ item.title }}</div>
              <div class="text-xs text-text-muted mt-0.5 flex items-center gap-2">
                <span v-if="item.year">{{ item.year }}</span>
                <span v-if="item.durationMs">{{ formatRuntime(item.durationMs) }}</span>
                <span v-if="item.rating" class="inline-flex items-center gap-1">
                  <Star class="size-2.5 fill-current stroke-none" aria-hidden="true" />{{ item.rating.toFixed(1) }}
                </span>
              </div>
              <!-- Progress bar for partially watched -->
              <div v-if="playedPercent(item) && !item.user.played" class="mt-1.5 h-1 bg-white/10 rounded-full overflow-hidden">
                <div class="h-full bg-accent-purple rounded-full" :style="{ width: playedPercent(item) + '%' }" />
              </div>
            </div>
            <!-- Right side: download + watched + actions -->
            <div class="flex items-center gap-2 shrink-0">
              <div v-if="offlineStore.isItemDownloaded(item.id)"
                class="rounded-full p-1 bg-accent-purple/20 text-accent-purple" :title="t('common.downloaded')">
                <DownloadIcon class="size-3" />
              </div>
              <div v-else-if="downloadStore.isDownloading(item.id)"
                class="rounded-full p-1 bg-accent-purple/20 text-accent-purple animate-pulse">
                <Loader2 class="size-3 animate-spin" />
              </div>
              <div v-if="item.user.played" class="bg-accent-purple rounded-full p-0.5">
                <Check class="size-3 text-accent-ink" />
              </div>
              <button v-if="!isTv && !isSquare(item) && item.kind !== 'collection'"
                @click.prevent.stop="playItem(item)"
                :disabled="playingId === item.id"
                class="relative flex size-8 items-center justify-center after:absolute after:-inset-[7px] after:content-[''] bg-surface-raised border border-border-default rounded-full hover:border-accent-purple transition-colors"
                :aria-label="t('common.play')">
                <Loader2 v-if="playingId === item.id" class="size-3.5 animate-spin" />
                <Play v-else class="size-3.5 fill-text-primary stroke-none" />
              </button>
            </div>
          </router-link>
        </li>
        </MusicContextMenu>
      </ul>

      <p v-if="error && !items.length" class="py-12 text-center text-body text-error">{{ error }}</p>
      <p v-if="!loading && !error && !items.length && !(isTv && isOffline)" class="py-12 text-center text-body text-text-muted">{{ t('library.empty') }}</p>

      <!-- A-Z Quick Jump Sidebar -->
      <AlphaIndex v-if="showIndex" :letters="alphabet" :active="nameStartsWith" @select="jumpToLetter" />

      <!-- Infinite scroll: the next page loads as this comes near the viewport -->
      <div ref="sentinel" class="flex justify-center py-6">
        <Loader2 v-if="loadingMore" class="size-5 animate-spin text-text-muted" />
      </div>
    </section>

    <TvItemActions v-if="isTv" :item="held" :offline="isOffline" :set-watched="setWatched" :set-favorite="setFavorite" @close="held = null" />
  </AppPage>
</template>

<script setup lang="ts">
import { onActivated, onMounted, ref, computed, watch } from 'vue';
import { useIntersectionObserver } from '@vueuse/core';
import { useRetryWhileFailed } from '@/composables/useRetryWhileFailed';
import { useI18n } from 'vue-i18n';
import { logger } from '@/utils/logger';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { usePreferencesStore } from '@/store/preferences-store';
import LazyImg from '@/components/LazyImg.vue';
import { formatMsDuration } from '@/utils/helpers';
import { trackToAudioTrack } from '@/utils/audioTrack';
import { playedPercent } from '@/domain';
import type { ImageSize, LibraryQuery, MediaItem, SortField, Track } from '@/domain';
import { useBackend, useImageUrl } from '@/composables/useBackend';
import { useLibrariesStore } from '@/store/libraries-store';
import { useSessionStore } from '@/store/session-store';
import TrackActionsMenu from '@/components/TrackActionsMenu.vue';
import MusicContextMenu from '@/components/music/MusicContextMenu.vue';
import MusicCharts from '@/components/music/MusicCharts.vue';
import { albumTarget, trackTarget } from '@/utils/musicActions';
import { useAudioPlayerStore } from '@/store/audio-player-store';
import { useToast } from '@/composables/useToast';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Toggle } from '@/components/ui/toggle';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { AppPage, PageHeader } from '@/components/layout';
import AlphaIndex from '@/components/AlphaIndex.vue';
import LibraryTable from '@/components/library/LibraryTable.vue';
import LibraryToolbar from '@/components/library/LibraryToolbar.vue';
import SongTable from '@/components/library/SongTable.vue';
import TvCard from '@/components/tv/TvCard.vue';
import TvItemActions from '@/components/tv/TvItemActions.vue';
import TvLibraryToolbar from '@/components/tv/TvLibraryToolbar.vue';
import { useDesktopLayout } from '@/composables/useDesktopLayout';
import { useSongFavorite } from '@/composables/useSongFavorite';
import { usePlatform } from '@/composables/usePlatform';
import { useTvFocusRestore, useTvItem } from '@/composables/useTvFocusRestore';
import { useTvItemActions } from '@/composables/useTvItemActions';
import { formatDuration } from '@/i18n/format';
import { Play, Check, Download as DownloadIcon, Loader2, SlidersHorizontal, LayoutGrid, List, Shuffle, EyeOff, Heart, Star, WifiOff } from 'lucide-vue-next';
import { useOfflineStore } from '@/store/offline-store';
import { useDownloadStore } from '@/store/download-store';
import { useMetadataCacheStore } from '@/store/metadata-cache-store';
import { useOfflineArtwork } from '@/composables/useOfflineArtwork';
import { shuffleAround } from '@/utils/audioQueue';
import { downloadedTracks, downloadsInLibrary, localGenres, localLibraryPage } from '@/utils/offlineLibrary';
import { itemRoute, letterOnLayout, showAlphaIndex, sortForView, sortLabel, sortOptions, type SortScope } from '@/utils/libraryView';

// Every sort a saved state may hold (each tab's extra ones included).
const KNOWN_SORTS = new Set([...sortOptions('songs'), ...sortOptions('albums')].map((option) => option.value));

const { t } = useI18n();
const backend = useBackend();
const imageUrl = useImageUrl();
const session = useSessionStore();
const librariesStore = useLibrariesStore();
librariesStore.importLegacy();
const offlineStore = useOfflineStore();
const downloadStore = useDownloadStore();
const audioStore = useAudioPlayerStore();
const toast = useToast();
const prefs = usePreferencesStore();
const route = useRoute();
const { desktop } = useDesktopLayout();
const router = useRouter();
// Fixed for this instance: App.vue keeps it alive (keyed by path) while an
// item opened from it changes the route.
const libraryId = ref(route.params.id as string);
const libraryName = ref((route.params.name as string) || 'Library');

const playingId = ref<string | null>(null);
const watchingId = ref<string | null>(null);

const items = ref<MediaItem[]>([]);
const songs = computed(() => items.value.filter((item): item is Track => item.kind === 'track'));
const total = ref(0);
const limit = 50;
const hasMore = computed(() => items.value.length < total.value);
const loading = ref(true);
const loadingMore = ref(false);
const error = ref<string | null>(null);

let pageRequest = 0;
// Filtering and sorting: changes apply at once, the sheet shows the live total.
const sheetOpen = ref(false);
const sortBy = ref<SortField>('title');
const sortOrder = ref<'asc' | 'desc'>('asc');
const unplayedOnly = ref(false);
const favoritesOnly = ref(false);
const selectedGenres = ref<string[]>([]);
const SORT_ORDERS = [
  { value: 'asc' as const, label: 'library.ascending', arrow: '↑' },
  { value: 'desc' as const, label: 'library.descending', arrow: '↓' },
];
// Rendered sizes in CSS px (useImageUrl scales them to the screen density). Grid cells
// are up to ~200px wide: 3 columns on phones, auto-fill 150px+ on foldables/tablets.
const POSTER: ImageSize = { width: 200, height: 300 };
const SQUARE: ImageSize = { width: 200, height: 200 };
// Desktop grid cells reach ~290px (7 columns of a wide screen).
const POSTER_DESKTOP: ImageSize = { width: 300, height: 450 };
const SQUARE_DESKTOP: ImageSize = { width: 300, height: 300 };
const SONG_THUMB: ImageSize = { width: 48, height: 48 };
const RANDOM_TRACKS = 300;

type MusicTab = 'albums' | 'artists' | 'songs' | 'playlists' | 'tops';
const MUSIC_TABS: { value: MusicTab; label: string }[] = [
  { value: 'albums', label: 'library.music.albums' },
  { value: 'artists', label: 'library.music.artists' },
  { value: 'songs', label: 'library.music.songs' },
  { value: 'playlists', label: 'library.music.playlists' },
  { value: 'tops', label: 'library.music.tops' },
];
/** Tabs that need the server: hidden offline / with "Téléchargés" on. */
const SERVER_ONLY_TABS = new Set<MusicTab>(['playlists', 'tops']);
const musicTab = ref<MusicTab>('albums');
const currentLibrary = computed(() =>
  librariesStore.libraries.find((l) => l.id === libraryId.value) ?? { id: libraryId.value, kind: 'other' as const });
const isMusicLibrary = computed(() => currentLibrary.value.kind === 'music');

// "Téléchargés": list only downloaded media, built from the device (forced on offline).
const metadataCache = useMetadataCacheStore();
const { artworkUrl, preload } = useOfflineArtwork();
// Nothing is downloaded on television.
const { isTv } = usePlatform();
const downloadedOnly = ref(false);
const isOffline = computed(() => !offlineStore.isFullyOnline);
const localMode = computed(() => downloadedOnly.value || isOffline.value);
// Playlists are never downloaded as a whole: nothing to list with the filter on.
const visibleMusicTabs = computed(() => MUSIC_TABS.filter((tab) => !localMode.value || !SERVER_ONLY_TABS.has(tab.value)));
let localSeed = 1;

function libraryDownloads() {
  return downloadsInLibrary(offlineStore.reachableDownloads, currentLibrary.value, librariesStore.libraries);
}

function leavePlaylistsTab() {
  if (localMode.value && SERVER_ONLY_TABS.has(musicTab.value)) musicTab.value = 'albums';
}

function toggleDownloaded() {
  if (isOffline.value) return;
  downloadedOnly.value = !downloadedOnly.value;
  leavePlaylistsTab();
  loadGenres();
  onFilterChange();
}
const showSongList = computed(() => isMusicLibrary.value && musicTab.value === 'songs');
/** The Tops tab shows its own charts instead of the paged list and its filters. */
const showCharts = computed(() => isMusicLibrary.value && musicTab.value === 'tops');

/** Songs and albums tabs each have their own extra sorts (album/duration, album artist). */
function scopeOf(tab: MusicTab): SortScope {
  if (!isMusicLibrary.value) return 'other';
  return tab === 'songs' || tab === 'albums' ? tab : 'other';
}
const sortScope = computed(() => scopeOf(musicTab.value));

function selectMusicTab(tab: MusicTab) {
  musicTab.value = tab;
  sortBy.value = sortForView(scopeOf(tab), sortBy.value);
  onFilterChange();
}

const tableVariant = computed(() => {
  if (!isMusicLibrary.value) return 'video' as const;
  return musicTab.value === 'artists' || musicTab.value === 'playlists' ? musicTab.value : 'albums' as const;
});

const SQUARE_KINDS = new Set<MediaItem['kind']>(['track', 'album', 'artist', 'playlist']);

function isSquare(item: MediaItem): boolean {
  return SQUARE_KINDS.has(item.kind);
}


function playSongs(index: number) {
  audioStore.playAlbum(songs.value.map((song) => trackToAudioTrack(song)), index);
}

function localTracks(): Track[] {
  return downloadedTracks(libraryDownloads());
}

const shuffleLoading = ref(false);

/** Random songs from this library; audioPlayerService adds more as they run out. */
async function shuffleLibrary() {
  if (localMode.value) {
    const tracks = localTracks().map((song) => trackToAudioTrack(song));
    if (tracks.length) audioStore.playAlbum(shuffleAround(tracks, Math.floor(Math.random() * tracks.length)), 0);
    return;
  }
  const id = libraryId.value;
  shuffleLoading.value = true;
  try {
    const random = await backend.value.music.randomTracks(id, RANDOM_TRACKS);
    if (random.length) audioStore.playLibraryShuffle(id, random.map((song) => trackToAudioTrack(song)));
  } catch (e) {
    logger.error('Library shuffle failed', e);
    toast.showError(t('library.music.shuffleFailed'));
  } finally {
    shuffleLoading.value = false;
  }
}

/** Songs table headers: one click sorts by the column, a second flips the order. */
function sortSongs(sort: { by: SortField; order: 'asc' | 'desc' }) {
  sortBy.value = sort.by;
  sortOrder.value = sort.order;
  onFilterChange();
}

const canFavorite = computed(() => !isOffline.value && !!session.backend?.capabilities.favorites && !!session.backend.userData.setFavorite);

const { toggle: toggleSongFavorite } = useSongFavorite();

function enqueueSong(song: Track, where: 'next' | 'end') {
  if (where === 'next') audioStore.playNext([trackToAudioTrack(song)]);
  else audioStore.addToQueue([trackToAudioTrack(song)]);
  toast.show(where === 'next' ? t('audio.playingNext') : t('audio.addedToQueue'), 'success', 2000);
}
const nameStartsWith = ref('');
const sortChanged = computed(() => sortBy.value !== 'title' || sortOrder.value !== 'asc');
// The quick toggle (Non vus, or Favoris in music) is visible on its own: not counted.
const activeFilterCount = computed(() =>
  (sortChanged.value ? 1 : 0) + (selectedGenres.value.length ? 1 : 0) + (!isMusicLibrary.value && favoritesOnly.value ? 1 : 0));
const filterSummary = computed(() => {
  const parts: string[] = [];
  if (sortChanged.value) {
    parts.push(`${t(sortLabel(sortBy.value))} ${sortOrder.value === 'asc' ? '↑' : '↓'}`);
  }
  if (!isMusicLibrary.value && favoritesOnly.value) parts.push(t('library.favorites'));
  if (selectedGenres.value.length) parts.push(selectedGenres.value.join(', '));
  return parts.join(' · ');
});
const availableGenres = ref<string[]>([]);

type LibraryState = {
  sortBy: SortField;
  sortOrder: 'asc' | 'desc';
  unplayedOnly: boolean;
  favoritesOnly: boolean;
  selectedGenres: string[];
  nameStartsWith: string;
  musicTab: MusicTab;
  downloadedOnly: boolean;
};

function stateKey(id: string) {
  return `library-state:${JSON.stringify([session.activeKey, id])}`;
}

function restoreLibraryState() {
  sortBy.value = 'title';
  sortOrder.value = 'asc';
  unplayedOnly.value = false;
  favoritesOnly.value = false;
  selectedGenres.value = [];
  nameStartsWith.value = '';
  musicTab.value = 'albums';
  downloadedOnly.value = false;

  try {
    const saved = sessionStorage.getItem(stateKey(libraryId.value));
    if (saved) {
      const state = JSON.parse(saved) as Partial<LibraryState>;
      if (KNOWN_SORTS.has(state.sortBy!)) sortBy.value = state.sortBy!;
      if (state.sortOrder === 'asc' || state.sortOrder === 'desc') sortOrder.value = state.sortOrder;
      unplayedOnly.value = state.unplayedOnly === true;
      favoritesOnly.value = state.favoritesOnly === true;
      if (Array.isArray(state.selectedGenres)) selectedGenres.value = state.selectedGenres.filter((g) => typeof g === 'string');
      if (typeof state.nameStartsWith === 'string') nameStartsWith.value = state.nameStartsWith;
      if (MUSIC_TABS.some((t) => t.value === state.musicTab)) musicTab.value = state.musicTab!;
      downloadedOnly.value = state.downloadedOnly === true && !isTv;
    }
  } catch (e) {
    logger.warn('Failed to restore library state', e);
  }
}

function saveLibraryState() {
  try {
    sessionStorage.setItem(stateKey(libraryId.value), JSON.stringify({
      sortBy: sortBy.value,
      sortOrder: sortOrder.value,
      unplayedOnly: unplayedOnly.value,
      favoritesOnly: favoritesOnly.value,
      selectedGenres: selectedGenres.value,
      nameStartsWith: nameStartsWith.value,
      musicTab: musicTab.value,
      downloadedOnly: downloadedOnly.value,
    } satisfies LibraryState));
  } catch (e) {
    logger.warn('Failed to save library state', e);
  }
}

// View mode
const viewMode = computed(() => prefs.libraryViewMode);
function toggleViewMode() {
  prefs.libraryViewMode = prefs.libraryViewMode === 'grid' ? 'list' : 'grid';
}
function setViewMode(mode: 'grid' | 'list') {
  prefs.libraryViewMode = mode;
}

// A-Z sidebar
const alphabet = ['#', ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))];
// Short lists don't need an index; keep it while a letter is applied so it can be changed or cleared.
const showIndex = computed(() => showAlphaIndex({
  desktop: desktop.value, charts: showCharts.value, sortBy: sortBy.value,
  count: items.value.length, hasMore: hasMore.value, letter: nameStartsWith.value,
}));

function jumpToLetter(letter: string) {
  if (nameStartsWith.value === letter) {
    nameStartsWith.value = '';
  } else {
    nameStartsWith.value = letter;
  }
  loadPage();
}

const countLabel = computed(() => {
  if (loading.value && !items.value.length) return undefined;
  if (showCharts.value) return undefined;
  const key = isMusicLibrary.value ? `library.count.${musicTab.value}` : 'library.count.items';
  return t(key, total.value);
});

/** Offline, the copy cached with the download (keyed by item id) wins. */
function itemImageUrl(item: MediaItem) {
  const size = isSquare(item) ? (desktop.value ? SQUARE_DESKTOP : SQUARE) : (desktop.value ? POSTER_DESKTOP : POSTER);
  return artworkUrl(item.id, imageUrl(item.images.poster, size));
}

/** Songs show their album cover, cached offline under the album id. */
function songImageUrl(song: Track) {
  return artworkUrl(song.albumId ?? song.id, imageUrl(song.images.poster, SONG_THUMB));
}

function formatRuntime(ms: number): string {
  return formatDuration(Math.round(ms / 60_000) * 60);
}

const VIEW_BY_TAB: Record<Exclude<MusicTab, 'tops'>, LibraryQuery['view']> = { albums: 'albums', artists: 'artists', songs: 'tracks', playlists: 'playlists' };

function libraryQuery(offset: number): LibraryQuery {
  return {
    view: isMusicLibrary.value && musicTab.value !== 'tops' ? VIEW_BY_TAB[musicTab.value] : 'items',
    sort: { by: sortForView(sortScope.value, sortBy.value), order: sortOrder.value },
    filter: {
      unplayed: unplayedOnly.value && !isMusicLibrary.value,
      favorites: favoritesOnly.value,
      genres: selectedGenres.value,
      letter: nameStartsWith.value || undefined,
    },
    offset,
    limit,
  };
}

/** First page for the current tab / filters; replaces what was listed. */
async function loadPage() {
  saveLibraryState();
  if (showCharts.value) return;
  localSeed = Date.now();
  const id = libraryId.value;
  const request = ++pageRequest;
  loading.value = true;
  loadingMore.value = false;
  error.value = null;
  try {
    const page = await fetchPage(id, libraryQuery(0));
    if (request !== pageRequest) return;
    items.value = page.items;
    total.value = page.total;
  } catch (e) {
    if (request === pageRequest) error.value = t('library.loadError');
  } finally {
    if (request === pageRequest) loading.value = false;
  }
  if (request === pageRequest && !error.value && sentinelVisible) loadMore();
}

async function loadMore() {
  if (showCharts.value) return;
  if (loading.value || loadingMore.value || !hasMore.value) return;
  const request = pageRequest;
  loadingMore.value = true;
  try {
    const page = await fetchPage(libraryId.value, libraryQuery(items.value.length));
    if (request !== pageRequest) return;
    items.value = [...items.value, ...page.items];
    total.value = page.total;
    error.value = null;
  } catch (e) {
    if (request === pageRequest) error.value = t('library.loadError');
  } finally {
    if (request === pageRequest) loadingMore.value = false;
  }
  // Still in view (short page or tall screen): keep filling.
  if (request === pageRequest && !error.value && sentinelVisible) loadMore();
}

useRetryWhileFailed(computed(() => error.value !== null), () => (items.value.length ? loadMore() : loadPage()));

const sentinel = ref<HTMLElement | null>(null);
let sentinelVisible = false;
useIntersectionObserver(sentinel, ([entry]) => {
  sentinelVisible = entry?.isIntersecting ?? false;
  if (sentinelVisible) loadMore();
}, { rootMargin: '800px' });

/** Downloaded items, paged and filtered like the server's browse. */
function localPage(query: LibraryQuery) {
  return localLibraryPage(libraryDownloads(), currentLibrary.value.kind, query, localSeed,
    (seriesId) => metadataCache.get(seriesId, true) ?? undefined);
}

async function fetchPage(id: string, query: LibraryQuery) {
  return localMode.value ? localPage(query) : backend.value.catalog.browse(id, query);
}

async function loadGenres() {
  if (localMode.value) {
    availableGenres.value = localGenres(libraryDownloads().map((download) => download.item));
    return;
  }
  const id = libraryId.value;
  try {
    const genres = await backend.value.catalog.genres(id);
    if (id === libraryId.value) availableGenres.value = genres;
  } catch (e) {
    logger.error('Failed to load genres', e);
  }
}

function onFilterChange() {
  nameStartsWith.value = '';
  loadPage();
}

function toggleUnplayed() {
  unplayedOnly.value = !unplayedOnly.value;
  onFilterChange();
}

function toggleFavorites() {
  favoritesOnly.value = !favoritesOnly.value;
  onFilterChange();
}

function toggleGenre(genre: string) {
  selectedGenres.value = selectedGenres.value.includes(genre)
    ? selectedGenres.value.filter((g) => g !== genre)
    : [...selectedGenres.value, genre];
  onFilterChange();
}

function setSort(value: SortField) {
  if (sortBy.value === value) return;
  sortBy.value = value;
  onFilterChange();
}

function setOrder(value: 'asc' | 'desc') {
  if (sortOrder.value === value) return;
  sortOrder.value = value;
  onFilterChange();
}

function resetFilters() {
  sortBy.value = 'title';
  sortOrder.value = 'asc';
  unplayedOnly.value = false;
  favoritesOnly.value = false;
  selectedGenres.value = [];
  nameStartsWith.value = '';
  loadPage();
}

/** Desktop "Réinitialiser": the filters shown in the toolbar; sort and view stay. */
function resetQuickFilters() {
  const leaveDownloaded = downloadedOnly.value && !isOffline.value;
  if (leaveDownloaded) downloadedOnly.value = false;
  unplayedOnly.value = false;
  favoritesOnly.value = false;
  selectedGenres.value = [];
  if (leaveDownloaded) loadGenres();
  onFilterChange();
}

/** A series plays its next episode (details page offline or when none is left). */
async function playItem(item: MediaItem) {
  if (playingId.value) return;
  playingId.value = item.id;
  try {
    const next = item.kind === 'series' && !isOffline.value ? await backend.value.catalog.nextEpisode(item.id) : null;
    if (item.kind !== 'series') router.push({ name: 'Player', params: { id: item.id } });
    else if (next) router.push({ name: 'Player', params: { id: next.id } });
    else router.push({ name: 'ItemDetails', params: { id: item.id } });
  } finally {
    playingId.value = null;
  }
}

async function toggleWatched(item: MediaItem) {
  if (watchingId.value) return;
  watchingId.value = item.id;
  try {
    const played = !item.user.played;
    await backend.value.userData.setPlayed(item.id, played);
    item.user.played = played;
  } finally {
    watchingId.value = null;
  }
}

const tvItem = useTvItem();
const { held, hold, setWatched, setFavorite } = useTvItemActions();
/** Television: the title the page was left for, maybe watched since. */
let opened: MediaItem | null = null;
const markOpened = (item: MediaItem) => { opened = item; };
/** Its actions can leave the page too. */
function holdItem(item: MediaItem) {
  markOpened(item);
  hold(item);
}
function open(item: MediaItem) {
  markOpened(item);
  router.push(itemRoute(item));
}
async function refreshOpened() {
  const item = opened;
  opened = null;
  if (!isTv || !item || item.kind === 'collection' || localMode.value) return;
  const fresh = await backend.value.catalog.item(item.id).catch(() => null);
  if (fresh) item.user = fresh.user;
}
useTvFocusRestore(computed(() => !loading.value));

// Kept alive by App.vue: going back from something opened here keeps the list
// as it was; arriving from anywhere else (or after a failed load) reloads it.
const DRILL_DOWN_ROUTES = ['ItemDetails', 'libraryItem', 'PersonDetail', 'Player'];
let reloadOnReturn = false;
onBeforeRouteLeave((to) => {
  reloadOnReturn = !DRILL_DOWN_ROUTES.includes(String(to.name));
});
onActivated(() => {
  if (!reloadOnReturn && !error.value && items.value.length) return void refreshOpened();
  reloadOnReturn = false;
  if (!loading.value) loadPage();
});

// Desktop has no A–Z index to show or clear a letter: drop it when the window grows past 1280px.
watch(desktop, (isDesktop) => {
  const letter = letterOnLayout(isDesktop, nameStartsWith.value);
  if (letter === nameStartsWith.value) return;
  nameStartsWith.value = letter;
  loadPage();
});

// Losing or getting back the connection switches between local and server data.
watch(isOffline, () => {
  leavePlaylistsTab();
  loadGenres();
  loadPage();
});
watch(items, (list) => { void preload(list.flatMap((item) => [item.id, item.kind === 'track' ? item.albumId : undefined]).filter((id): id is string => !!id)); });

onMounted(async () => {
  restoreLibraryState();
  nameStartsWith.value = letterOnLayout(desktop.value, nameStartsWith.value);
  leavePlaylistsTab();
  loadGenres();
  // Needed to tell a music library apart (deep link / reload).
  if (!librariesStore.libraries.length && !isOffline.value) {
    try {
      await librariesStore.refresh();
    } catch (e) {
      logger.error('Failed to load libraries', e);
    }
  }
  loadPage();
});

</script>
