<template>
  <header class="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
    <h1 class="mr-auto min-w-0 truncate text-[32px] font-bold leading-tight text-text-heading">{{ title }}</h1>
    <div class="flex items-center gap-3">
      <button type="button" data-tv-button :class="BUTTON" @click="list = 'sort'">
        {{ t('library.sortLabel') }} {{ t(sortLabel(sortBy)) }} {{ arrow }}
      </button>
      <button v-if="genres.length" type="button" data-tv-button :class="[BUTTON, picked && ON]" @click="list = 'genres'">
        <span class="max-w-32 truncate">{{ picked?.first ?? t('library.genres') }}</span>
        <template v-if="picked?.more">{{ t('library.genresMore', { n: picked.more }) }}</template>
      </button>
      <button type="button" data-tv-button :class="[BUTTON, unplayed && ON]" :aria-pressed="unplayed" @click="emit('toggleUnplayed')">
        {{ t('library.unwatched') }}
      </button>
      <button v-if="canFavorite" type="button" data-tv-button :class="[BUTTON, favorites && ON]" :aria-pressed="favorites" @click="emit('toggleFavorites')">
        {{ t('library.favorites') }}
      </button>
      <!-- Last: nothing to reach beyond it, the arrows would change the view on the way. -->
      <ViewSwitch :view-mode="viewMode" @view="emit('view', $event)" />
    </div>
    <TvChoices :open="list !== null" :title="t(list === 'genres' ? 'library.genres' : 'library.sortBy')"
      :groups="list === 'genres' ? genreChoices : sortChoices" @update:open="list = null" @pick="pick" />
  </header>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import ViewSwitch from '@/components/library/ViewSwitch.vue';
import type { SortField } from '@/domain';
import { genresLabel, SORT_OPTIONS, sortLabel } from '@/utils/libraryView';

import TvChoices from './TvChoices.vue';

const props = defineProps<{
  title: string;
  sortBy: SortField;
  sortOrder: 'asc' | 'desc';
  genres: string[];
  selectedGenres: string[];
  unplayed: boolean;
  favorites: boolean;
  canFavorite: boolean;
  viewMode: 'grid' | 'list';
}>();
const emit = defineEmits<{
  sort: [by: SortField]; order: [order: 'asc' | 'desc']; toggleGenre: [genre: string];
  toggleUnplayed: []; toggleFavorites: []; view: [mode: 'grid' | 'list'];
}>();

const { t } = useI18n();

const BUTTON = 'flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-surface-raised px-4 text-base font-semibold text-text-heading';
const ON = 'text-accent-purple';

/** The list on screen. */
const list = ref<'sort' | 'genres' | null>(null);
const picked = computed(() => genresLabel(props.selectedGenres));

const arrow = computed(() => (props.sortBy === 'random' ? '' : { asc: '↑', desc: '↓' }[props.sortOrder]));
const ORDERS = [
  { value: 'asc', label: 'library.ascending' },
  { value: 'desc', label: 'library.descending' },
] as const;
const sortChoices = computed(() => [
  SORT_OPTIONS.map(({ value, label }) => ({ value: value as string, label: t(label), selected: value === props.sortBy })),
  ORDERS.map(({ value, label }) => ({ value: value as string, label: t(label), selected: value === props.sortOrder })),
]);
const genreChoices = computed(() => [props.genres.map((genre) => ({ value: genre, label: genre, selected: props.selectedGenres.includes(genre) }))]);

/** Several genres can be picked: their list stays open. */
function pick(value: string) {
  if (list.value === 'genres') return emit('toggleGenre', value);
  if (value === 'asc' || value === 'desc') emit('order', value);
  else emit('sort', value as SortField);
  list.value = null;
}
</script>
