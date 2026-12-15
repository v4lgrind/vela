<template>
  <!-- No artwork (missing or broken): a quiet tile in the theme, the kind's icon in the middle. -->
  <div v-if="showTile" role="img" :aria-label="alt"
    :class="cn($attrs.class as string, 'flex items-center justify-center bg-surface-raised text-text-muted')">
    <component :is="placeholderIcon(kind)" class="size-[28%] max-h-12 max-w-12 opacity-60" :stroke-width="1.5" aria-hidden="true" />
  </div>
  <img v-else ref="imgRef" :src="loaded ? src : placeholder" :alt="alt"
    :class="cn('opacity-0 transition-opacity duration-300', loaded && 'opacity-100', $attrs.class as string)"
    @error="onError" />
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch } from 'vue';
import type { ItemKind } from '@/domain';
import { placeholderIcon } from '@/utils/placeholders';
import { cn } from '@/lib/utils';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  src: string;
  alt?: string;
  /** Picks the placeholder artwork. */
  kind?: ItemKind;
  rootMargin?: string;
}>();

const imgRef = ref<HTMLImageElement | null>(null);
const loaded = ref(false);
const hasError = ref(false);
let observer: IntersectionObserver | null = null;

const placeholder = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"%3E%3Crect fill="%231e1e1e" width="1" height="1"/%3E%3C/svg%3E';
const showTile = computed(() => loaded.value && (hasError.value || !props.src));

function onError() {
  hasError.value = true;
}

function observe() {
  if (!imgRef.value) return;
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          loaded.value = true;
          observer?.disconnect();
          observer = null;
          break;
        }
      }
    },
    { rootMargin: props.rootMargin ?? '200px' }
  );
  observer.observe(imgRef.value);
}

onMounted(observe);

watch(() => props.src, async () => {
  hasError.value = false;
  loaded.value = false;
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  // The <img> replaces the tile on the next render: observe it once it exists.
  await nextTick();
  observe();
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
});
</script>
