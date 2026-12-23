<template>
  <!-- Desktop library toolbar: filters on the left, sort and view on the right. Phones use the chips and the sheet. -->
  <div class="sticky top-[var(--sat,env(safe-area-inset-top,0px))] z-10 -mx-1 mb-4 flex items-center gap-2 bg-background px-1 py-3">
    <Toggle v-if="!isTv" variant="outline" :model-value="downloaded || offline" :disabled="offline" @update:model-value="emit('toggleDownloaded')">
      <WifiOff v-if="offline" :stroke-width="1.8" /><DownloadIcon v-else :stroke-width="1.8" /> {{ t('library.downloaded') }}
    </Toggle>
    <Toggle v-if="music" variant="outline" :model-value="favorites" @update:model-value="emit('toggleFavorites')">
      <Heart :stroke-width="1.8" /> {{ t('library.favorites') }}
    </Toggle>
    <Toggle v-else variant="outline" :model-value="unplayed" @update:model-value="emit('toggleUnplayed')">
      <EyeOff :stroke-width="1.8" /> {{ t('library.unwatched') }}
    </Toggle>

    <DropdownMenuRoot v-if="genres.length">
      <DropdownMenuTrigger data-genres :class="chip" :data-state="selectedGenres.length ? 'on' : 'off'">
        <Tag :stroke-width="1.8" aria-hidden="true" />
        <template v-if="label">{{ label.first }} <span v-if="label.more" class="opacity-70">{{ t('library.genresMore', { n: label.more }) }}</span></template>
        <template v-else>{{ t('library.genres') }}</template>
        <ChevronDown class="opacity-70" :stroke-width="1.8" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent align="start" :side-offset="6" :collision-padding="menuCollisionPadding()"
          :class="cn(MENU_CONTENT_CLASS, 'max-h-(--reka-dropdown-menu-content-available-height) overflow-y-auto')">
          <DropdownMenuCheckboxItem v-for="genre in genres" :key="genre" :class="ITEM" :model-value="selectedGenres.includes(genre)"
            @select.prevent="emit('toggleGenre', genre)">
            <span class="grid size-4 shrink-0 place-items-center">
              <DropdownMenuItemIndicator><Check class="size-4 text-accent-purple" :stroke-width="1.8" /></DropdownMenuItemIndicator>
            </span>
            <span class="truncate">{{ genre }}</span>
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <Button v-if="filtered" variant="link" class="text-accent-purple" @click="emit('reset')">{{ t('library.reset') }}</Button>
    <span class="flex-1" />

    <template v-if="!songs">
      <DropdownMenuRoot>
        <DropdownMenuTrigger data-sort :class="chip">
          <span class="text-text-muted">{{ t('library.sortLabel') }}</span> {{ sortName }}
          <ChevronDown class="opacity-70" :stroke-width="1.8" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent align="end" :side-offset="6" :collision-padding="menuCollisionPadding()" :class="MENU_CONTENT_CLASS">
            <DropdownMenuRadioGroup :model-value="sortBy" @update:model-value="emit('sort', $event as SortField)">
              <DropdownMenuRadioItem v-for="option in sortChoices ?? SORT_OPTIONS" :key="option.value" :value="option.value" :class="ITEM">
                <span class="grid size-4 shrink-0 place-items-center">
                  <DropdownMenuItemIndicator><Check class="size-4 text-accent-purple" :stroke-width="1.8" /></DropdownMenuItemIndicator>
                </span>
                {{ t(option.label) }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
      <button type="button" data-order :class="cn(chip, 'w-11 px-0')" :aria-label="orderLabel" :title="orderLabel"
        @click="emit('order', sortOrder === 'asc' ? 'desc' : 'asc')">
        <ArrowUpNarrowWide v-if="sortOrder === 'asc'" :stroke-width="1.8" aria-hidden="true" />
        <ArrowDownWideNarrow v-else :stroke-width="1.8" aria-hidden="true" />
      </button>
      <ViewSwitch :view-mode="viewMode" @view="emit('view', $event)" />
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ChevronDown, Download as DownloadIcon, EyeOff, Heart, Tag, WifiOff,
} from 'lucide-vue-next';
import {
  DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItemIndicator, DropdownMenuPortal, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuRoot, DropdownMenuTrigger,
} from 'reka-ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { MENU_CONTENT_CLASS, MENU_ITEM_CLASS, menuCollisionPadding } from '@/components/music/musicActionView';
import { Button } from '@/components/ui/button';
import { Toggle, toggleVariants } from '@/components/ui/toggle';
import { usePlatform } from '@/composables/usePlatform';
import type { SortField } from '@/domain';
import { cn } from '@/lib/utils';
import { genresLabel, SORT_OPTIONS, sortLabel } from '@/utils/libraryView';

import ViewSwitch from './ViewSwitch.vue';

const props = defineProps<{
  music: boolean; songs: boolean; offline: boolean;
  downloaded: boolean; unplayed: boolean; favorites: boolean;
  genres: string[]; selectedGenres: string[];
  sortBy: SortField; sortOrder: 'asc' | 'desc'; viewMode: 'grid' | 'list';
  /** The sorts this tab offers (the albums tab adds « Artiste »); every library's sorts by default. */
  sortChoices?: { value: SortField; label: string }[];
}>();
const emit = defineEmits<{
  toggleDownloaded: []; toggleUnplayed: []; toggleFavorites: []; toggleGenre: [string]; reset: [];
  sort: [SortField]; order: ['asc' | 'desc']; view: ['grid' | 'list'];
}>();

const { t } = useI18n();
// Nothing is downloaded on television.
const { isTv } = usePlatform();

// cn() merges the base and outline radii, as the Toggle component does.
const chip = cn(toggleVariants({ variant: 'outline' }));
// The highlight must read in both themes: white/10 does not by day, surface-hover does not by night.
const ITEM = cn(MENU_ITEM_CLASS, 'data-highlighted:bg-text-heading/10');

const label = computed(() => genresLabel(props.selectedGenres));
const filtered = computed(() => (props.downloaded && !props.offline) || props.unplayed || props.favorites || props.selectedGenres.length > 0);
const sortName = computed(() => t(sortLabel(props.sortBy)));
const orderLabel = computed(() => t('library.order', { order: t(props.sortOrder === 'asc' ? 'library.ascending' : 'library.descending') }));
</script>
