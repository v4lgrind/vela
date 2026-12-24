<template>
  <LiveTvPage v-if="isLive" />
  <LibraryItemsPage v-else />
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';

import { useLibrariesStore } from '@/store/libraries-store';

import LibraryItemsPage from './LibraryItemsPage.vue';
import LiveTvPage from './LiveTvPage.vue';

// Read once: the page stays alive behind the pages opened from it, whose route has another id.
const { id } = useRoute().params;
const librariesStore = useLibrariesStore();
const isLive = computed(() => librariesStore.libraries.some((library) => library.id === id && library.kind === 'livetv'));
</script>
