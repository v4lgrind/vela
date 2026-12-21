# Issue #62 — music player collapse animation

## Found
- `ExpandedAudioPlayer` was a bare `v-if` in `App.vue`: closing (button or swipe) removed it instantly, no slide.
- The swipe used a passive `touchmove`, so dragging the sheet down also scrolled the page behind (scroll chaining to the viewport, visible as the sheet moves away).
- The sheet's full-screen `blur(60px)` cover backdrop was re-painted on every drag frame (no compositor layer) → slow, jerky drag.

## Changes
- `App.vue`: `<Transition>` slides the sheet up on open and down on close (timed by the sheet's own `transition-transform duration-200`).
- `ExpandedAudioPlayer.vue`: non-passive `touchmove` calls `preventDefault()` while dragging down; past the threshold the offset is kept so the slide-out continues from the finger; `will-change-transform`, `overscroll-contain`, `motion-reduce:transition-none`.
- `ExpandedAudioPlayer.test.ts`: swipe tests (2 of them fail on the old code).

## Left to do
- Check on the tablet: drag smoothness, page behind stays still, slide-in/out feel.
