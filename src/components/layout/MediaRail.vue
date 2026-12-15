<template>
  <!-- Phones and tablets: bleeds to the screen edges so the first card sits on the page gutter and the row swipes edge to edge.
       Desktop with a shape: whole cards fill the content width (container queries), with hover arrows. -->
  <div class="group/rail relative" :class="shape && 'rail-fluid'" :data-shape="shape">
    <!-- Attributes from the page (role="list"…) go on the scroller, so the arrows stay outside the list. -->
    <div ref="scroller" data-rail-scroll v-bind="$attrs"
      :class="cn('-mx-gutter snap-x snap-mandatory scroll-px-gutter overflow-x-auto [scrollbar-width:none] md:-mx-gutter-wide md:scroll-px-gutter-wide [&::-webkit-scrollbar]:hidden',
                 shape ? 'xl:mx-0 xl:scroll-px-0 xl:scroll-smooth' : 'xl:-mx-gutter-desktop xl:scroll-px-gutter-desktop')"
      @scroll.passive="update">
      <div :class="cn('flex w-max gap-3 px-gutter md:px-gutter-wide [&>*]:snap-start',
                      shape ? 'rail-row xl:px-0' : 'xl:px-gutter-desktop')">
        <slot />
      </div>
    </div>
    <button v-if="canPrev" type="button" :aria-label="t('common.previous')" :title="t('common.previous')"
      :class="arrowClass" class="-left-[22px]" :style="arrowStyle" @click="page(-1)">
      <ChevronLeft class="size-5" :stroke-width="1.8" />
    </button>
    <button v-if="canNext" type="button" :aria-label="t('common.next')" :title="t('common.next')"
      :class="arrowClass" class="-right-[22px]" :style="arrowStyle" @click="page(1)">
      <ChevronRight class="size-5" :stroke-width="1.8" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
import { computed, onBeforeUnmount, onMounted, onUpdated, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { cn } from '@/lib/utils';

defineOptions({ inheritAttrs: false });

defineProps<{
  /** Card shape: turns on the desktop rule of whole cards (posters/squares 7 × ≥ 180px, landscape 5 × ≥ 280px, people 10 × ≥ 120px). */
  shape?: 'poster' | 'square' | 'landscape' | 'person';
}>();

const { t } = useI18n();
const GAP = 24;

const scroller = ref<HTMLElement | null>(null);
const canPrev = ref(false);
const canNext = ref(false);
const artTop = ref<number | null>(null);

const arrowClass = 'absolute z-[2] -mt-[22px] hidden size-11 place-items-center rounded-full border border-border-hover bg-surface text-text-heading shadow-[0_8px_24px_rgba(0,0,0,0.45)] opacity-0 transition-[opacity,transform] duration-150 hover:scale-105 focus-visible:opacity-100 group-hover/rail:opacity-100 xl:pointer-fine:grid';
const arrowStyle = computed(() => ({ top: artTop.value === null ? '40%' : `${artTop.value}px` }));

/** Arrows (mouse and trackpad only: touch screens swipe) hide at either end; they sit on the middle of the artwork (the child marked data-art). */
function update() {
  const el = scroller.value;
  if (!el) return;
  canPrev.value = el.scrollLeft > 2;
  canNext.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
  const art = el.querySelector<HTMLElement>('[data-art]');
  artTop.value = art?.offsetHeight ? art.offsetTop + art.offsetHeight / 2 : null;
}

/** One click = one page. */
function page(direction: 1 | -1) {
  scroller.value?.scrollBy({ left: direction * (scroller.value.clientWidth + GAP), behavior: 'smooth' });
}

let observer: ResizeObserver | null = null;
onMounted(() => {
  update();
  if (typeof ResizeObserver !== 'undefined' && scroller.value) {
    observer = new ResizeObserver(update);
    observer.observe(scroller.value);
  }
});
// Items added or removed (refresh, "mark played") change the overflow without resizing the scroller.
onUpdated(update);
onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
/* Desktop: the content width is the container; the card count steps down so cards are always whole. */
@media (min-width: 1280px) {
  .rail-fluid { container-type: inline-size; --n: 7; --min: 180px; }
  .rail-fluid[data-shape='landscape'] { --n: 5; --min: 280px; }
  .rail-fluid[data-shape='person'] { --n: 10; --min: 120px; }
  .rail-fluid .rail-row {
    display: grid; grid-auto-flow: column; gap: 24px; width: auto; padding-top: 6px;
    grid-auto-columns: max(var(--min), calc((100cqw - (var(--n) - 1) * 24px) / var(--n)));
  }
  .rail-fluid .rail-row > :deep(*) { width: auto; min-width: 0; }
}
@container (max-width: 1403px) { .rail-row { --n: 6; } }
@container (max-width: 1199px) { .rail-row { --n: 5; } }
@container (max-width: 995px) { .rail-row { --n: 4; } }
@container (max-width: 1495px) { .rail-fluid[data-shape='landscape'] .rail-row { --n: 4; } }
@container (max-width: 1191px) { .rail-fluid[data-shape='landscape'] .rail-row { --n: 3; } }
/* After the generic steps: these win over them for people (same specificity as landscape, more than .rail-row).
   n whole photos need n × 120 + (n − 1) × 24 px; 5 and 4 cover the queue panel open at 1280 px. */
@container (max-width: 1415px) { .rail-fluid[data-shape='person'] .rail-row { --n: 8; } }
@container (max-width: 1127px) { .rail-fluid[data-shape='person'] .rail-row { --n: 6; } }
@container (max-width: 839px) { .rail-fluid[data-shape='person'] .rail-row { --n: 5; } }
@container (max-width: 695px) { .rail-fluid[data-shape='person'] .rail-row { --n: 4; } }
</style>
