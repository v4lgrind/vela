<template>
  <!-- Desktop (>= 1280px): sidebar above the player bar; wide with labels, or a 72px icon rail. -->
  <nav
    class="fixed left-0 top-[var(--sat,env(safe-area-inset-top,0px))] bottom-[var(--player-bar,0px)] z-40 flex flex-col gap-1
           overflow-y-auto overflow-x-hidden border-r border-border-default bg-background py-4 transition-[width] duration-200"
    :class="sidebarWide ? 'px-3' : 'items-center px-0'"
    :style="{ width: `${sidebarWide ? SIDEBAR_WIDE : SIDEBAR_ICONS}px` }">
    <div class="mb-2 flex h-11 shrink-0 items-center" :class="sidebarWide ? 'justify-between pl-2 pr-1' : 'justify-center'">
      <span v-if="sidebarWide" class="flex items-center gap-2.5 text-[22px] font-bold tracking-tight text-text-heading">
        <img :src="logoUrl" alt="" class="size-7 rounded-lg" />Vela
      </span>
      <button data-sidebar-toggle :aria-label="t(sidebarWide ? 'desktop.collapseSidebar' : 'desktop.expandSidebar')"
        :title="t(sidebarWide ? 'desktop.collapseSidebar' : 'desktop.expandSidebar')"
        class="flex size-10 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-surface-hover hover:text-text-heading"
        @click="toggleSidebar">
        <PanelLeft class="size-5" :stroke-width="1.8" />
      </button>
    </div>

    <label v-if="sidebarWide"
      class="mb-3 flex h-11 shrink-0 cursor-text items-center gap-2.5 rounded-md border border-border-input pl-3 pr-2.5 text-text-muted
             transition-colors focus-within:border-accent-purple hover:border-border-hover">
      <Search class="size-5 shrink-0" :stroke-width="1.8" />
      <input ref="searchInput" v-model="query" type="search" :placeholder="t('desktop.search')" :aria-label="t('desktop.search')"
        class="min-w-0 flex-1 bg-transparent text-sm text-text-heading outline-none placeholder:text-text-muted"
        @keydown.enter="search" />
      <kbd class="shrink-0 rounded border border-border-hover px-1.5 py-0.5 text-label text-text-muted">{{ t(isMac ? 'desktop.searchShortcutMac' : 'desktop.searchShortcut') }}</kbd>
    </label>
    <button v-else :aria-label="t('desktop.search')" :title="t('desktop.search')"
      class="mb-3 flex size-11 shrink-0 items-center justify-center rounded-full border border-border-input text-text-muted hover:text-text-heading"
      @click="router.push({ name: 'search' })">
      <Search class="size-5" :stroke-width="1.8" />
    </button>

    <RouterLink v-for="item in items" :key="item.route" :to="{ name: item.route }"
      :aria-current="item.active ? 'page' : undefined" :title="sidebarWide ? undefined : t(item.label)"
      :class="linkClass(item.active)">
      <span :class="iconClass(item.active)"><component :is="item.icon" class="size-5" :stroke-width="1.8" /></span>
      <span v-if="sidebarWide" class="truncate">{{ t(item.label) }}</span>
    </RouterLink>

    <template v-if="libraries.length">
      <hr class="my-3 shrink-0 border-border-default" :class="sidebarWide ? 'mx-2' : 'mx-auto w-10'" />
      <h2 v-if="sidebarWide" class="shrink-0 px-3 pb-2 pt-2 text-label font-semibold uppercase tracking-wider text-text-muted">
        {{ t('desktop.myLibraries') }}
      </h2>
      <RouterLink v-for="lib in libraries" :key="lib.id" :to="{ name: 'libraryItem', params: { name: lib.title, id: lib.id } }"
        :aria-current="lib.active ? 'page' : undefined" :title="sidebarWide ? undefined : lib.title"
        :class="linkClass(lib.active)">
        <span :class="iconClass(lib.active)"><component :is="lib.icon" class="size-5" :stroke-width="1.8" /></span>
        <span v-if="sidebarWide" class="truncate">{{ lib.title }}</span>
      </RouterLink>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { Clapperboard, Download, Film, Folder, Home, LibraryBig, Music, PanelLeft, Search, Settings, Tv } from 'lucide-vue-next';
import { computed, onMounted, onUnmounted, ref, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import { useDesktopLayout } from '@/composables/useDesktopLayout';
import { useNavSection, type NavSection } from '@/composables/useNavSection';
import type { LibraryKind } from '@/domain';
import { useLibrariesStore } from '@/store/libraries-store';
import { SIDEBAR_ICONS, SIDEBAR_WIDE } from '@/utils/shellLayout';

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const section = useNavSection();
const { sidebarWide, toggleSidebar } = useDesktopLayout();
const librariesStore = useLibrariesStore();
const logoUrl = `${import.meta.env.BASE_URL}favicon.svg`;
const isMac = /Mac/i.test(navigator.userAgent);

const SECTIONS: { section: NavSection; route: string; label: string; icon: Component }[] = [
  { section: 'home', route: 'libraries', label: 'nav.home', icon: Home },
  { section: 'library', route: 'libraryList', label: 'nav.library', icon: LibraryBig },
  { section: 'downloads', route: 'offline', label: 'nav.downloads', icon: Download },
  { section: 'settings', route: 'settings', label: 'nav.settings', icon: Settings },
];
const KIND_ICONS: Record<LibraryKind, Component> = { movies: Film, shows: Tv, music: Music, mixed: Clapperboard, other: Folder };

/** Inside a library grid, the library is the active entry, not the "Library" section. */
const openLibraryId = computed(() => (route.name === 'libraryItem' ? String(route.params.id) : null));
const items = computed(() => SECTIONS.map((s) => ({ ...s, active: !openLibraryId.value && section.value === s.section })));
// Alphabetical, in the app language (accents and case ignored): the server's order is arbitrary.
const byTitle = computed(() => new Intl.Collator(locale.value, { sensitivity: 'base', numeric: true }));
const libraries = computed(() => [...librariesStore.libraries]
  .sort((a, b) => byTitle.value.compare(a.title, b.title))
  .map((lib) => ({ id: lib.id, title: lib.title, icon: KIND_ICONS[lib.kind] ?? Folder, active: openLibraryId.value === lib.id })));

function linkClass(active: boolean): string[] {
  return [
    'flex shrink-0 items-center text-[15px] font-medium transition-colors',
    sidebarWide.value ? 'h-11 gap-3.5 rounded-full px-3' : 'h-11 w-full justify-center',
    sidebarWide.value && active ? 'bg-accent-purple/12' : '',
    sidebarWide.value && !active ? 'hover:bg-surface-hover' : '',
    active ? 'text-accent-purple' : 'text-text-muted hover:text-text-heading',
  ];
}

/** Collapsed: the active highlight hugs the icon only, like the tablet rail. */
function iconClass(active: boolean): string[] {
  if (sidebarWide.value) return ['flex'];
  return ['flex h-9 w-14 items-center justify-center rounded-full transition-colors', active ? 'bg-accent-purple/12' : 'hover:bg-surface-hover'];
}

const query = ref('');
const searchInput = ref<HTMLInputElement | null>(null);

function search() {
  const q = query.value.trim();
  router.push(q ? { name: 'search', query: { q } } : { name: 'search' });
}

function onShortcut(e: KeyboardEvent) {
  if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey)) return;
  // A modal (full-screen player, sheet, dialog) owns the keyboard: the sidebar behind it stays put.
  if (document.querySelector('[role="dialog"][aria-modal="true"], [role="dialog"][data-state="open"]')) return;
  e.preventDefault();
  if (searchInput.value) searchInput.value.focus();
  else router.push({ name: 'search' });
}

onMounted(() => window.addEventListener('keydown', onShortcut));
onUnmounted(() => window.removeEventListener('keydown', onShortcut));
</script>
