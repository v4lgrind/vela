<template>
  <!-- Desktop library toolbar: filters on the left, sort and view on the right. Phones use the chips and the sheet. -->
  <div class="sticky top-[var(--sat,env(safe-area-inset-top,0px))] z-10 -mx-1 mb-4 flex items-center gap-2 bg-background px-1 py-3">
    <Toggle variant="outline" :model-value="downloaded || offline" :disabled="offline" @update:model-value="emit('toggleDownloaded')">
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
      <div role="group" :aria-label="t('library.view.label')" class="flex rounded-full border border-border-default bg-surface-hover p-0.5">
        <button v-for="view in VIEWS" :key="view.value" type="button" :aria-label="t(view.label)" :title="t(view.label)"
          :aria-pressed="viewMode === view.value"
          class="grid size-10 place-items-center rounded-full text-text-muted transition-colors hover:text-text-heading aria-pressed:bg-accent-purple aria-pressed:text-accent-ink"
          @click="emit('view', view.value)" @focus="followView(view.value)" @blur="stopFollowing">
          <component :is="view.icon" class="size-4" :stroke-width="1.8" aria-hidden="true" />
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ChevronDown, Download as DownloadIcon, EyeOff, Heart, LayoutGrid, List, Tag, WifiOff,
} from 'lucide-vue-next';
import {
  DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItemIndicator, DropdownMenuPortal, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuRoot, DropdownMenuTrigger,
} from 'reka-ui';
import { computed, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';

import { MENU_CONTENT_CLASS, MENU_ITEM_CLASS, menuCollisionPadding } from '@/components/music/musicActionView';
import { Button } from '@/components/ui/button';
import { Toggle, toggleVariants } from '@/components/ui/toggle';
import { usePlatform } from '@/composables/usePlatform';
import type { SortField } from '@/domain';
import { cn } from '@/lib/utils';
import { genresLabel, SORT_OPTIONS, sortLabel } from '@/utils/libraryView';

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
const { isTv } = usePlatform();

// cn() merges the base and outline radii, as the Toggle component does.
const chip = cn(toggleVariants({ variant: 'outline' }));
// The highlight must read in both themes: white/10 does not by day, surface-hover does not by night.
const ITEM = cn(MENU_ITEM_CLASS, 'data-highlighted:bg-text-heading/10');
const VIEWS = [
  { value: 'grid' as const, label: 'library.view.grid', icon: LayoutGrid },
  { value: 'list' as const, label: 'library.view.list', icon: List },
];

/** Television: the view follows the arrows, but not on the way to the sort. */
const FOLLOW_DELAY = 300;
let following: ReturnType<typeof setTimeout> | undefined;
const stopFollowing = () => clearTimeout(following);
function followView(view: 'grid' | 'list') {
  stopFollowing();
  if (isTv && view !== props.viewMode) following = setTimeout(() => emit('view', view), FOLLOW_DELAY);
}
onBeforeUnmount(stopFollowing);

const label = computed(() => genresLabel(props.selectedGenres));
const filtered = computed(() => (props.downloaded && !props.offline) || props.unplayed || props.favorites || props.selectedGenres.length > 0);
const sortName = computed(() => t(sortLabel(props.sortBy)));
const orderLabel = computed(() => t('library.order', { order: t(props.sortOrder === 'asc' ? 'library.ascending' : 'library.descending') }));
</script>
