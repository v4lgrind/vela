package cloud.valgrind.vela

import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.SonicAudioProcessor

/**
 * Resamples to [outputSampleRateHz]. Sonic alone forgets its output rate on every reset, which
 * the player does each time it stops: the rate is given again whenever a track is configured.
 */
class ResamplingAudioProcessor(
    private val sonic: SonicAudioProcessor = SonicAudioProcessor(),
) : AudioProcessor by sonic {
    /** Set from the main thread, read on the playback thread; applies from the next configuration. */
    @Volatile var outputSampleRateHz = SonicAudioProcessor.SAMPLE_RATE_NO_CHANGE

    override fun configure(inputAudioFormat: AudioFormat): AudioFormat {
        sonic.setOutputSampleRateHz(outputSampleRateHz)
        return sonic.configure(inputAudioFormat)
    }

    // A Java default method: `by` does not delegate it.
    override fun getDurationAfterProcessorApplied(durationUs: Long) = sonic.getDurationAfterProcessorApplied(durationUs)
}
