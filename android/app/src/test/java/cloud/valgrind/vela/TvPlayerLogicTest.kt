package cloud.valgrind.vela

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TvPlayerLogicTest {

    private val movie = 2 * 3_600_000L

    @Test
    fun `a held arrow starts slowly then crosses a movie in under 30 seconds`() {
        assertEquals(5_000L, heldSeekStepMs(1, movie))
        var position = 0L
        var repeat = 0
        while (position < movie) position += heldSeekStepMs(++repeat, movie)
        assertTrue("$repeat repeats", repeat in 100..600) // about 20 repeats a second
    }

    @Test
    fun `a held arrow never steps less than 5 seconds, even without a duration`() {
        assertEquals(5_000L, heldSeekStepMs(1, 0))
        assertEquals(10_000L, heldSeekStepMs(500, 0))
    }

    @Test
    fun `counts down 10 seconds from the credits`() {
        val next = NextEpisodeCountdown(creditsStartMs = 100_000)
        assertNull(next.secondsLeft(99_999, 200_000))
        assertEquals(10, next.secondsLeft(100_000, 200_000))
        assertEquals(1, next.secondsLeft(109_500, 200_000))
        assertEquals(0, next.secondsLeft(110_000, 200_000))
    }

    @Test
    fun `without credits, counts down the last 10 seconds`() {
        val next = NextEpisodeCountdown(creditsStartMs = -1)
        assertNull(next.secondsLeft(189_000, 200_000))
        assertEquals(10, next.secondsLeft(190_000, 200_000))
        assertEquals(0, next.secondsLeft(200_000, 200_000))
    }

    @Test
    fun `credits past the end count as unknown`() {
        assertEquals(10, NextEpisodeCountdown(creditsStartMs = 300_000).secondsLeft(190_000, 200_000))
    }

    @Test
    fun `jumping into the credits still leaves 10 seconds`() {
        val next = NextEpisodeCountdown(creditsStartMs = 100_000)
        assertEquals(10, next.secondsLeft(150_000, 200_000))
        assertEquals(5, next.secondsLeft(155_000, 200_000))
        // A second jump, forward: again 10 seconds.
        next.restart()
        assertEquals(10, next.secondsLeft(180_000, 200_000))
        // Less than 10 seconds of video left.
        next.restart()
        assertEquals(4, next.secondsLeft(196_000, 200_000))
    }

    @Test
    fun `cancelled, stays cancelled until playback goes back before the credits`() {
        val next = NextEpisodeCountdown(creditsStartMs = 100_000)
        next.secondsLeft(100_000, 200_000)
        next.cancel()
        assertNull(next.secondsLeft(101_000, 200_000))
        next.restart()
        assertNull(next.secondsLeft(150_000, 200_000))
        assertNull(next.secondsLeft(50_000, 200_000))
        assertEquals(10, next.secondsLeft(100_000, 200_000))
    }

    @Test
    fun `unknown duration never starts the next episode`() {
        assertNull(NextEpisodeCountdown(creditsStartMs = -1).secondsLeft(5_000, 0))
        assertNull(NextEpisodeCountdown(creditsStartMs = 0).secondsLeft(5_000, 0))
    }

    @Test
    fun `channel keys always work, left and right only while they are free`() {
        for (arrows in listOf(true, false)) {
            assertEquals(1, channelStep(KeyEvent.KEYCODE_CHANNEL_UP, arrows))
            assertEquals(-1, channelStep(KeyEvent.KEYCODE_PAGE_DOWN, arrows))
            assertEquals(0, channelStep(KeyEvent.KEYCODE_DPAD_CENTER, arrows))
            assertEquals(0, channelStep(KeyEvent.KEYCODE_DPAD_UP, arrows))
        }
        assertEquals(1, channelStep(KeyEvent.KEYCODE_DPAD_RIGHT, true))
        assertEquals(-1, channelStep(KeyEvent.KEYCODE_DPAD_LEFT, true))
        assertEquals(0, channelStep(KeyEvent.KEYCODE_DPAD_RIGHT, false))
    }
}
