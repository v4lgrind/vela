package cloud.valgrind.vela

import android.view.KeyEvent

/** Remote control rules of the TV player that need no Android view. */

/** Step of a held arrow at its [repeat]th key event, about 20 a second: 5 s, then a fraction of the video. */
fun heldSeekStepMs(repeat: Int, durationMs: Long): Long =
    if (repeat < 20) 5_000L else maxOf(10_000L, durationMs / 300)

/**
 * "Next episode in 10 s": starts at the credits, or 10 s before the end when the server does not
 * know them. Counted in video time, so it stops with a pause.
 */
class NextEpisodeCountdown(private val creditsStartMs: Long) {
    private var startMs: Long? = null
    private var cancelled = false

    /** Seconds before the next episode, 0 when it must start, null outside the countdown. */
    fun secondsLeft(positionMs: Long, durationMs: Long): Int? {
        if (durationMs <= 0) return null
        // A marker past the end says nothing about this video.
        val from = if (creditsStartMs in 0 until durationMs) creditsStartMs else durationMs - COUNTDOWN_MS
        if (positionMs < from) {
            startMs = null
            cancelled = false
            return null
        }
        if (cancelled) return null
        val start = startMs ?: positionMs.also { startMs = it }
        val endMs = minOf(start + COUNTDOWN_MS, durationMs)
        return ((endMs - positionMs + 999) / 1000).toInt().coerceIn(0, 10)
    }

    /** After a jump in the video: the full 10 s again. */
    fun restart() {
        startMs = null
    }

    fun cancel() {
        cancelled = true
    }

    private companion object {
        const val COUNTDOWN_MS = 10_000L
    }
}

/** 1: next channel, -1: previous one, 0: the key has another use. [arrows]: a channel has no position to seek to. */
fun channelStep(keyCode: Int, arrows: Boolean): Int = when (keyCode) {
    KeyEvent.KEYCODE_CHANNEL_UP, KeyEvent.KEYCODE_PAGE_UP -> 1
    KeyEvent.KEYCODE_CHANNEL_DOWN, KeyEvent.KEYCODE_PAGE_DOWN -> -1
    KeyEvent.KEYCODE_DPAD_RIGHT -> if (arrows) 1 else 0
    KeyEvent.KEYCODE_DPAD_LEFT -> if (arrows) -1 else 0
    else -> 0
}
