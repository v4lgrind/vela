<template>
  <!-- Opened by holding OK on a card; Back closes it. -->
  <Dialog :open="item !== null" @update:open="(open) => { if (!open) emit('close'); }">
    <DialogContent v-if="item" :aria-describedby="undefined"
      class="w-[380px] gap-2 rounded-2xl border-border-default bg-surface p-6 shadow-none sm:rounded-2xl [&>button]:hidden">
      <div class="mb-2">
        <DialogTitle class="line-clamp-2 text-[22px] font-semibold leading-snug text-text-heading">{{ resumeTitle(item) }}</DialogTitle>
        <p v-if="item.kind === 'episode'" class="mt-1 truncate text-lg text-text-muted">{{ episodeLabel(item) }}</p>
      </div>
      <div class="flex flex-col gap-1.5">
        <button v-for="action in actions" :key="action.key" type="button" data-tv-button
          class="flex h-12 items-center gap-3.5 rounded-[10px] px-4 text-[19px] font-medium text-text-body" @click="run(action)">
          <component :is="action.icon" class="size-5 shrink-0" :stroke-width="1.8" />
          {{ action.label }}
        </button>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Check, Heart, Info, Play, RotateCcw } from 'lucide-vue-next';
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useBackend } from '@/composables/useBackend';
import { useToast } from '@/composables/useToast';
import type { MediaItem } from '@/domain';
import { episodeLabel, resumeRoute, resumeTitle } from '@/utils/homeCards';
import { itemRoute } from '@/utils/libraryView';
import { logger } from '@/utils/logger';

type Action = { key: string; label: string; icon: Component; run: () => unknown };

const props = defineProps<{
  item: MediaItem | null;
  offline: boolean;
  /** The page owns the rows, so it applies the changes to them. */
  setWatched: (item: MediaItem, played: boolean) => Promise<void>;
  setFavorite: (item: MediaItem, favorite: boolean) => Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const router = useRouter();
const backend = useBackend();
const { showError } = useToast();

function detailsAction(item: MediaItem): Action[] {
  // A season is held on the page of its series.
  if (item.kind === 'season') return [];
  return [{ key: 'details', label: t('tv.details'), icon: Info, run: () => router.push(itemRoute(item)) }];
}

function playAction(item: MediaItem): Action[] {
  if (item.kind !== 'movie' && item.kind !== 'episode') return [];
  const started = Boolean(item.user.resumePositionMs);
  return [{
    key: 'play', label: t(started ? 'detail.fromStart' : 'common.play'), icon: started ? RotateCcw : Play,
    run: () => router.push(resumeRoute(item, true)),
  }];
}

function watchedAction(item: MediaItem): Action[] {
  if (props.offline) return [];
  const { played } = item.user;
  return [{
    key: 'watched', label: t(played ? 'common.markUnwatched' : 'common.markWatched'), icon: Check,
    run: () => props.setWatched(item, !played).catch((e) => fail(e, 'detail.watchedFailed')),
  }];
}

function favoriteAction(item: MediaItem): Action[] {
  const { capabilities, userData } = backend.value;
  if (props.offline || !capabilities.favorites || !userData.setFavorite) return [];
  const { favorite } = item.user;
  return [{
    key: 'favorite', label: t(favorite ? 'audio.favoriteRemove' : 'audio.favoriteAdd'), icon: Heart,
    run: () => props.setFavorite(item, !favorite).catch((e) => fail(e, 'audio.favoriteFailed')),
  }];
}

const actions = computed<Action[]>(() => {
  const { item } = props;
  if (!item) return [];
  return [
    ...detailsAction(item),
    ...playAction(item),
    ...watchedAction(item),
    ...favoriteAction(item),
  ];
});

function fail(error: unknown, message: string) {
  logger.error('[TV] Action failed:', error);
  showError(t(message));
}

function run(action: Action) {
  emit('close');
  void action.run();
}
</script>
