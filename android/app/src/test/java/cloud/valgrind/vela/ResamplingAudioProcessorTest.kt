package cloud.valgrind.vela

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.SonicAudioProcessor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ResamplingAudioProcessorTest {
    private val hiRes = AudioFormat(96_000, 2, C.ENCODING_PCM_16BIT)

    private fun rateAfterReset(processor: AudioProcessor): Int {
        processor.reset()
        val output = processor.configure(hiRes)
        return if (processor.isActive) output.sampleRate else hiRes.sampleRate
    }

    /** Why the class exists: if this fails after a Media3 update, plain Sonic is enough. */
    @Test
    fun sonicForgetsItsRateOnReset() {
        assertEquals(96_000, rateAfterReset(SonicAudioProcessor().apply { setOutputSampleRateHz(44_100) }))
    }

    @Test
    fun keepsTheRateWhenThePlayerStops() {
        val processor = ResamplingAudioProcessor().apply { outputSampleRateHz = 44_100 }
        assertEquals(44_100, rateAfterReset(processor))
        assertTrue(processor.isActive)
    }

    @Test
    fun leavesTheRateAloneByDefault() {
        val processor = ResamplingAudioProcessor()
        assertEquals(96_000, rateAfterReset(processor))
        assertFalse(processor.isActive)
    }
}
