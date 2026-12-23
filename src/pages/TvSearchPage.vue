<template>
  <div class="flex h-dvh flex-col bg-background pt-7 text-text-primary">
    <div class="shrink-0 pl-7 pr-12">
      <div data-tv-row>
        <label data-tv-field :data-tv-passing="untouched ? '' : undefined" class="flex h-[52px] items-center gap-3 rounded-[10px] bg-surface-raised px-5">
          <Search class="size-5 shrink-0 text-text-muted" :stroke-width="2" aria-hidden="true" />
          <!-- Not `v-model`: it waits for the end of a word, which the keyboard of the television only gives when it closes. -->
          <input ref="field" :value="term" type="search" :disabled="!restored" enterkeyhint="search" :aria-label="t('nav.search')" :placeholder="t('tv.searchPlaceholder')"
            class="min-w-0 flex-1 bg-transparent text-xl font-medium text-text-heading outline-none placeholder:text-text-muted [&::-webkit-search-cancel-button]:hidden" @input="onInput" @keydown="untouched = false" @keydown.enter.prevent="submit" />
        </label>
      </div>
      <!-- They follow the arrows, without OK. -->
      <div v-if="results.length" data-tv-row class="mt-4 flex gap-3">
        <button v-for="{ kind, label, count } in filters" :key="kind" type="button" data-tv-button :data-tv-current="kind === filter ? '' : undefined"
          :data-focus-key="`filter:${kind}`" :aria-pressed="kind === filter" class="h-11 rounded-[10px] bg-surface-raised px-5 text-[17px] font-semibold"
          :class="kind === filter ? 'text-accent-purple' : 'text-text-heading'" @focus="filter = kind" @click="filter = kind">
          {{ t(label) }} <span class="ml-1 opacity-65">{{ count }}</span>
        </button>
      </div>
    </div>

    <p v-if="message" role="status" class="m-0 pl-7 pr-12 pt-8 text-[22px] text-text-body">{{ message }}</p>
    <!-- Scroll padding: the row's title stays in view. -->
    <div v-else class="min-h-0 flex-1 scroll-pt-12 overflow-y-auto pb-12 pt-5 scrollbar-hide">
      <TvRow v-for="row in shownRows" :key="row.kind" :title="t(row.label)">
        <TvCard v-for="item in row.items" :key="item.id" :item="item" :wide="row.kind === 'episode'" still captioned :title="resumeTitle(item)"
          :subtitle="episodeLabel(item)" :data-focus-key="`result:${item.id}`" @click="open(item)" @tv-hold="hold(item)" />
      </TvRow>
    </div>

    <TvItemActions :item="held" :offline="isOffline" :set-watched="setWatched" :set-favorite="setFavorite" @close="held = null" />
  </div>
</template>

<script setup lang="ts">
import { Search } from 'lucide-vue-next';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import TvCard from '@/components/tv/TvCard.vue';
import TvItemActions from '@/components/tv/TvItemActions.vue';
import TvRow from '@/components/tv/TvRow.vue';
import { useBackend } from '@/composables/useBackend';
import { useRetryWhileFailed } from '@/composables/useRetryWhileFailed';
import { useTvFocusRestore } from '@/composables/useTvFocusRestore';
import { useTvItemActions } from '@/composables/useTvItemActions';
import type { MediaItem } from '@/domain';
import { useOfflineStore } from '@/store/offline-store';
import { episodeLabel, resumeRoute, resumeTitle } from '@/utils/homeCards';
import { latestOnly } from '@/utils/latestOnly';
import { itemRoute } from '@/utils/libraryView';
import { logger } from '@/utils/logger';

/** No music on television yet. */
const KINDS = [
  { kind: 'movie', label: 'search.tabs.movies' },
  { kind: 'series', label: 'search.tabs.shows' },
  { kind: 'episode', label: 'search.tabs.episodes' },
] as const;
type Filter = 'all' | (typeof KINDS)[number]['kind'];
/** For each kind: together, the episodes could leave no room for the rest. */
const SEARCH_LIMIT = 60;
const TYPING_PAUSE = 300;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const backend = useBackend();
const offlineStore = useOfflineStore();
const isOffline = computed(() => !offlineStore.isFullyOnline);

const term = ref(String(route.query.q ?? ''));
const field = ref<HTMLInputElement | null>(null);
/** Back from a result, nothing done here yet: the focus only waits in the field until the result is there. */
const untouched = ref(Boolean(term.value.trim()));
const results = ref<MediaItem[]>([]);
const searching = ref(false);
const failed = ref(false);
const filter = ref<Filter>(KINDS.find(({ kind }) => kind === route.query.kind)?.kind ?? 'all');

const rows = computed(() => KINDS.map((row) => ({ ...row, items: results.value.filter(({ kind }) => kind === row.kind) })).filter(({ items }) => items.length));
const shownRows = computed(() => rows.value.filter(({ kind }) => filter.value === 'all' || filter.value === kind));
const isCut = (items: MediaItem[]) => items.length >= SEARCH_LIMIT;
const filters = computed(() => [
  { kind: 'all' as const, label: 'search.tabs.all', count: `${results.value.length}${rows.value.some(({ items }) => isCut(items)) ? '+' : ''}` },
  ...rows.value.map(({ kind, label, items }) => ({ kind, label, count: `${items.length}${isCut(items) ? '+' : ''}` })),
]);
const message = computed(() => {
  if (failed.value) return t(isOffline.value ? 'tv.offline' : 'search.failed');
  const query = term.value.trim();
  if (!query) return t('search.hint');
  if (results.value.length) return '';
  return searching.value ? t('search.searching') : t('search.noResults', { query });
});

const requests = latestOnly();
async function search() {
  const query = term.value.trim();
  requests.cancel();
  if (!query) {
    results.value = [];
    failed.value = false;
    searching.value = false;
    return;
  }
  searching.value = true;
  // Never rejects: a late failure must not hide newer results.
  const found = await requests(Promise.all(KINDS.map(({ kind }) => backend.value.catalog.search({ term: query, limit: SEARCH_LIMIT, kinds: [kind] })))
    .then((lists) => lists.flat(), (e) => { logger.error('[TV] Search failed:', e); return null; }));
  if (found === undefined) return;
  searching.value = false;
  failed.value = found === null;
  results.value = found ?? [];
  if (found && !rows.value.some(({ kind }) => kind === filter.value)) filter.value = 'all';
  if (untouched.value && found?.length) {
    untouched.value = false;
    // `useTvFocusRestore` then finds the result.
    field.value?.blur();
  }
}

/** The text and the filter: Back shows the same results again. */
function saveQuery() {
  const q = term.value.trim();
  void router.replace({ name: 'search', query: { ...(q && { q }), ...(filter.value !== 'all' && { kind: filter.value }) } });
}
watch(filter, saveQuery);

let typing: ReturnType<typeof setTimeout> | undefined;
/** The search under way, if any. */
let running: Promise<void> | undefined;
function startSearch() {
  typing = undefined;
  running = search();
  return running;
}
function onInput() {
  untouched.value = false;
  // The keyboard also says so when it closes.
  if (field.value!.value === term.value) return;
  term.value = field.value!.value;
  clearTimeout(typing);
  requests.cancel();
  // « No results » would show for a moment, about what is not searched yet.
  searching.value = true;
  typing = setTimeout(startSearch, TYPING_PAUSE);
  saveQuery();
}
/** The search key of the keyboard, OK on the field does not send it: on to the results, which also closes the keyboard. */
async function submit() {
  if (searching.value) {
    if (typing) {
      clearTimeout(typing);
      void startSearch();
    }
    await running;
    await nextTick();
  }
  if (searching.value || document.activeElement !== field.value) return;
  document.querySelector<HTMLElement>('[data-focus-key^="result:"]')?.focus();
}
onBeforeUnmount(() => {
  clearTimeout(typing);
  clearTimeout(tooLong);
  requests.cancel();
});

function open(item: MediaItem) {
  // Its end could change the filter, so the address, and undo this.
  clearTimeout(typing);
  requests.cancel();
  void router.push(item.kind === 'episode' ? resumeRoute(item) : itemRoute(item));
}

const { held, hold, setWatched, setFavorite } = useTvItemActions();

/** Back from a result: the focus waits for it, the field is out of reach meanwhile. Otherwise it goes to the field. */
const restored = ref(!term.value.trim());
const settle = () => { restored.value = true; };
const tooLong = setTimeout(settle, 2000);
void startSearch().finally(settle);
useRetryWhileFailed(failed, startSearch);
useTvFocusRestore(restored);
</script>
