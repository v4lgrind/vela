<template>
  <!-- Icons only; opens over the page, with labels, while it has the focus. -->
  <nav data-tv-menu
    class="group peer fixed inset-y-0 left-0 z-40 flex w-[72px] flex-col gap-1.5 overflow-y-auto overflow-x-hidden bg-background px-3 py-7
           scrollbar-hide focus-within:w-[228px] focus-within:bg-surface">
    <div class="mb-5 flex h-12 shrink-0 items-center gap-3.5 px-2">
      <span class="grid size-8 shrink-0 place-items-center rounded-full bg-surface-raised text-body font-semibold uppercase text-accent-purple">
        {{ userName.charAt(0) }}
      </span>
      <span class="truncate text-base font-semibold text-text-heading opacity-0 group-focus-within:opacity-100">{{ userName }}</span>
    </div>
    <a v-for="entry in entries" :key="entry.key" :href="router.resolve(entry.to).href" :aria-current="entry.active ? 'page' : undefined"
      class="flex h-[46px] shrink-0 items-center gap-[18px] rounded-[10px] px-3 text-[17px] font-medium"
      :class="[entry.active ? 'text-accent-purple' : 'text-text-muted', entry.key === 'settings' && 'mt-auto']"
      @click.prevent="choose(entry.to)" @focus="onFocus(entry.to, $event)" @blur="onBlur">
      <component :is="entry.icon" class="size-6 shrink-0" :stroke-width="1.8" />
      <span class="truncate opacity-0 group-focus-within:opacity-100">{{ entry.label }}</span>
    </a>
  </nav>
  <div class="pointer-events-none fixed inset-0 z-30 bg-black opacity-0 transition-opacity duration-150 peer-focus-within:opacity-55" />
</template>

<script setup lang="ts">
import { Home, Search, Settings } from 'lucide-vue-next';
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter, type RouteLocationRaw } from 'vue-router';

import { useNavLibraries } from '@/composables/useNavLibraries';
import { navLibrary, useNavSection, type NavSection } from '@/composables/useNavSection';
import { useTvMenuFollow } from '@/composables/useTvMenuFollow';
import { useSessionStore } from '@/store/session-store';

type Entry = { key: string; label: string; icon: Component; to: RouteLocationRaw; active: boolean };

const { t } = useI18n();
const router = useRouter();
const section = useNavSection();
const session = useSessionStore();
const libraries = useNavLibraries();
const { onFocus, onBlur, choose } = useTvMenuFollow();
const userName = computed(() => session.active?.user.name ?? '');

function sectionEntry(key: NavSection, route: string, icon: Component): Entry {
  return { key, label: t(`nav.${key}`), icon, to: { name: route }, active: section.value === key };
}

const entries = computed<Entry[]>(() => [
  sectionEntry('search', 'search', Search),
  sectionEntry('home', 'libraries', Home),
  // No music on television yet.
  ...libraries.value.filter((lib) => lib.kind !== 'music').map((lib) => ({
    key: lib.id, label: lib.title, icon: lib.icon, active: navLibrary.value === lib.id,
    to: { name: 'libraryItem', params: { name: lib.title, id: lib.id } },
  })),
  sectionEntry('settings', 'settings', Settings),
]);
</script>
