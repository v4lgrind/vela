import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { useBackend } from '@/composables/useBackend';
import { usePlatform } from '@/composables/usePlatform';
import { useRetryWhileFailed } from '@/composables/useRetryWhileFailed';
import type { Episode, Library, MediaBackend, MediaItem } from '@/domain';
import { useHomeStore } from '@/store/home-store';
import { useLibrariesStore } from '@/store/libraries-store';
import { useOfflineStore } from '@/store/offline-store';
import { useSessionStore } from '@/store/session-store';

const RESUME_LIMIT = 12;
const UP_NEXT_LIMIT = 20;
const LATEST_LIMIT = 10;

/** The home screen's rows: loading, the snapshot kept between visits, and "mark as watched". */
export function useHomeData() {
  const { t } = useI18n();
  const backend = useBackend();
  const session = useSessionStore();
  const homeStore = useHomeStore();
  const librariesStore = useLibrariesStore();
  const offlineStore = useOfflineStore();
  const { isTv } = usePlatform();

  const libraries = ref<Library[]>([]);
  const resumeItems = ref<MediaItem[]>([]);
  const nextUpItems = ref<Episode[]>([]);
  const latestByLibrary = ref<Record<string, MediaItem[]>>({});
  const loading = ref(true);
  const latestLoading = ref(false);
  const refreshing = ref(false);
  const error = ref<string | null>(null);
  /** The server no longer accepts this account: trying again is useless. */
  const isRefused = ref(false);

  function restoreCachedHome(): boolean {
    const snapshot = homeStore.snapshot;
    if (!snapshot || snapshot.accountKey !== session.activeKey) return false;
    libraries.value = snapshot.libraries;
    resumeItems.value = snapshot.resumeItems;
    nextUpItems.value = snapshot.upNext;
    latestByLibrary.value = snapshot.latestByLibrary;
    loading.value = false;
    latestLoading.value = false;
    return true;
  }

  function cacheCurrentHome() {
    if (!session.activeKey) return;
    homeStore.snapshot = {
      accountKey: session.activeKey,
      libraries: libraries.value,
      resumeItems: resumeItems.value,
      upNext: nextUpItems.value,
      latestByLibrary: latestByLibrary.value,
    };
  }

  const isOffline = computed(() => !offlineStore.isFullyOnline);

  async function loadLatest(libs: Library[], server: MediaBackend, isCurrent: () => boolean) {
    latestLoading.value = Object.keys(latestByLibrary.value).length === 0;
    const latest = await Promise.all(libs.map((lib) => server.catalog.latest(lib.id, LATEST_LIMIT)));
    if (!isCurrent()) return;
    latestByLibrary.value = Object.fromEntries(libs.map((lib, index) => [lib.id, latest[index]]));
  }

  async function loadMedia(force = false) {
    if (isOffline.value) return;
    // A stale snapshot stays rendered while fresh data loads without a spinner.
    if (!force && restoreCachedHome() && !homeStore.snapshot?.isStale) return;

    const hasCachedContent = libraries.value.length > 0;
    loading.value = !hasCachedContent;
    refreshing.value = force;
    error.value = null;
    // The user can switch accounts meanwhile: these rows are then nobody's.
    const account = session.activeKey;
    const isCurrent = () => session.activeKey === account;
    try {
      const server = backend.value;
      const [allLibraries, resume, upNext] = await Promise.all([
        librariesStore.refresh(),
        server.catalog.resumeItems(RESUME_LIMIT),
        server.catalog.upNext(UP_NEXT_LIMIT),
      ]);
      if (!isCurrent()) return;
      // Channels are not « recently added »; no music on television yet.
      const libs = allLibraries.filter((lib) => lib.kind !== 'livetv' && !(isTv && lib.kind === 'music'));
      void offlineStore.cacheLibraryArtwork();
      libraries.value = libs;
      resumeItems.value = resume;
      const resumeIds = new Set(resume.map((item) => item.id));
      nextUpItems.value = upNext.filter((item) => !resumeIds.has(item.id));
      loading.value = false;
      await loadLatest(libs, server, isCurrent);
      if (isCurrent()) cacheCurrentHome();
    } catch (e) {
      isRefused.value = (e as { status?: number })?.status === 401;
      if (!hasCachedContent) error.value = t('home.loadError');
    } finally {
      loading.value = false;
      latestLoading.value = false;
      refreshing.value = false;
    }
  }

  /** The same title can be in several rows, as separate objects. */
  const copiesOf = (item: MediaItem): MediaItem[] =>
    [item, ...[resumeItems.value, nextUpItems.value, ...Object.values(latestByLibrary.value)].flat().filter(({ id }) => id === item.id)];

  /** Only on servers with `capabilities.favorites`. */
  async function setFavorite(item: MediaItem, favorite: boolean) {
    await backend.value.userData.setFavorite?.(item.id, favorite);
    for (const copy of copiesOf(item)) copy.user.favorite = favorite;
  }

  const markingPlayed = ref<Set<string>>(new Set());

  async function markPlayed(item: MediaItem, played = true) {
    if (markingPlayed.value.has(item.id)) return;
    markingPlayed.value.add(item.id);
    try {
      await backend.value.userData.setPlayed(item.id, played);
      for (const { user } of copiesOf(item)) {
        user.played = played;
        if (played) user.resumePositionMs = undefined;
      }
      if (!played) return;
      resumeItems.value = resumeItems.value.filter((candidate) => candidate.id !== item.id);
      nextUpItems.value = nextUpItems.value.filter((candidate) => candidate.id !== item.id);
      cacheCurrentHome();
    } finally {
      markingPlayed.value.delete(item.id);
    }
  }

  useRetryWhileFailed(computed(() => error.value !== null), () => loadMedia());

  watch(isOffline, (offline) => { if (!offline) loadMedia(); });

  onMounted(() => {
    loadMedia();
  });

  return {
    libraries, resumeItems, nextUpItems, latestByLibrary, loading, latestLoading, refreshing, error, isRefused, isOffline,
    loadMedia, markingPlayed, markPlayed, setFavorite,
  };
}
