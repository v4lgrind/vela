package cloud.valgrind.vela

import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import java.io.File
import java.io.OutputStream
import java.net.Inet4Address
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.SecureRandom
import java.util.concurrent.LinkedBlockingDeque
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * Sends the music player's output to an AirPlay receiver through cliairplay
 * (music-assistant/airplay-cli, built by native/airplay and shipped as
 * libcliairplay.so).
 *
 * The music keeps being decoded by MusicService's ExoPlayer: a tee at the end
 * of its audio processor chain (resampled to 44.1 kHz) copies the PCM into
 * cliairplay's stdin while the local output is muted. Transport and metadata
 * go through cliairplay's command pipe. Android won't let an app bind the PTP
 * ports, so sessions run on cliairplay's NTP timing fallback.
 */
object AirPlayManager {
    private const val TAG = "AirPlay"
    private const val SAMPLE_RATE = 44100
    private const val BYTES_PER_SECOND = SAMPLE_RATE * 4 // s16le stereo
    private const val MAX_QUEUED_BYTES = BYTES_PER_SECOND * 2
    /** A paused receiver is released after this long, so other senders can use it. */
    private const val IDLE_RELEASE_MS = 120_000L
    private const val CONNECT_TIMEOUT_MS = 15_000L
    private const val MAX_RECONNECTS = 3
    private const val RECONNECT_DELAY_MS = 1000L
    /** A session that held this long was healthy: its drop starts a new round of reconnects. */
    private const val STABLE_SESSION_MS = 30_000L
    private const val PREFS = "airplay"

    data class Device(val id: String, val name: String, val host: String, val port: Int, val txt: Map<String, String>) {
        /** Apple TVs only stream after a one-time PIN pairing; other receivers pair transiently. */
        val needsPin: Boolean get() = txt["model"]?.startsWith("AppleTV") == true

        /**
         * cliairplay protocols to try, in order. Its native AirPlay 2 flow needs PTP, whose ports
         * Android won't let an app bind: Apple receivers accept its NTP fallback, others tend to
         * refuse it, so they get the RAOP-compatible flow (always NTP) first.
         */
        val protocols: List<String> get() {
            val apple = APPLE_MODELS.any { txt["model"]?.startsWith(it) == true }
            return if (apple || !isAirPlay2) listOf("auto") else listOf("airplay2-compat", "auto")
        }

        /** SupportsUnifiedMediaControl (38) or SupportsCoreUtilsPairingAndEncryption (48). */
        private val isAirPlay2: Boolean get() {
            val high = txt["features"]?.substringAfter(',', "")?.trim()?.removePrefix("0x")?.toLongOrNull(16) ?: 0L
            return high and ((1L shl (38 - 32)) or (1L shl (48 - 32))) != 0L
        }

        private companion object {
            val APPLE_MODELS = listOf("AppleTV", "AudioAccessory", "HomeAccessory", "AirPort", "Mac", "iMac")
        }
    }

    interface Listener {
        fun onStateChanged(state: String, device: Device?, error: String?)
        /** A diagnostic line for the in-app log page. Any thread. */
        fun onLog(line: String)
    }

    var listener: Listener? = null

    // Audio processors spliced into MusicService's audio sink. Inactive (pass
    // through) unless a session is up.
    val resampler = ResamplingAudioProcessor()
    val tee = TeeAudioProcessor(object : TeeAudioProcessor.AudioBufferSink {
        // Also called at the end of every track: only the format matters here,
        // real flushes (seek, stop) come through onSinkFlush.
        override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) {
            sinkRate = sampleRateHz
            sinkChannels = channelCount
            sinkEncoding = encoding
            if (session != null) log("Audio format: $sampleRateHz Hz, $channelCount channels, encoding $encoding")
        }

        override fun handleBuffer(buffer: ByteBuffer) = onPcm(buffer)
    })

    private val mainHandler = Handler(Looper.getMainLooper())
    private var player: ExoPlayer? = null
    private var session: Session? = null
    /** Selected device without a session (released while idle, or being reconnected); respawned on play. */
    private var standby: Device? = null
    private var reconnects = 0
    private var appContext: Context? = null
    private var airplayVolume = 50
    private var pairing: Process? = null
    private var localVolume = 1f

    /** Mirrors player.isPlaying for the I/O threads (the player is main-thread only). */
    @Volatile private var playing = false
    @Volatile private var sinkRate = 0
    @Volatile private var sinkChannels = 0
    @Volatile private var sinkEncoding = C.ENCODING_INVALID

    private class Session(val device: Device, val process: Process, val cmdPipe: File, val protocols: List<String>) {
        val audio = LinkedBlockingDeque<ByteArray>()
        val queuedBytes = AtomicInteger()
        val commands = LinkedBlockingQueue<String>()
        @Volatile var started = false
        /** cliairplay reported audio buffered for the current feed (once per start cycle). */
        @Volatile var buffered = false
        /** FLUSH commands not acknowledged yet: audio written before the ack would be thrown away. */
        val pendingFlushes = AtomicInteger()
        /** SystemClock.elapsedRealtime() of the connection, 0 until then. */
        @Volatile var connectedAt = 0L
        /** Main thread. */
        var paused = false
        @Volatile var lastError: String? = null
        @Volatile var idleTimedOut = false
        @Volatile var closed = false
        /** Playback thread: the first decoded audio was logged. */
        var pcmLogged = false
    }

    private val playerListener = object : Player.Listener {
        override fun onPlaybackStateChanged(playbackState: Int) {
            val name = when (playbackState) {
                Player.STATE_IDLE -> "idle"
                Player.STATE_BUFFERING -> "loading"
                Player.STATE_READY -> "ready"
                else -> "ended"
            }
            if (session != null) log("Player: $name, playWhenReady=${player?.playWhenReady}")
        }

        override fun onPlayerError(error: PlaybackException) {
            if (session != null) log("Player error: ${error.errorCodeName} (${error.cause})", warn = true)
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            playing = isPlaying
            if (isPlaying && session == null) standby?.let { device -> appContext?.let { spawn(it, device) } }
            mainHandler.removeCallbacks(releaseIdle)
            if (!isPlaying) mainHandler.postDelayed(releaseIdle, IDLE_RELEASE_MS)
        }

        // Pausing keeps what is already buffered, so resuming neither skips
        // music nor restarts with an empty buffer. Rebuffering and the end of
        // the queue are no pause: what was sent plays out.
        override fun onEvents(player: Player, events: Player.Events) {
            val s = session ?: return
            if (player.isPlaying) {
                if (s.paused && s.started) s.commands.offer("ACTION=PLAY")
                s.paused = false
                // Connected or seeked while paused: the feed was buffered before playback began.
                startIfReady(s)
            } else if (player.playbackState == Player.STATE_READY && s.started && !s.paused) {
                s.paused = true
                s.commands.offer("ACTION=PAUSE")
            }
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            session?.let { sendMetadata(it) }
        }
    }

    private val releaseIdle = Runnable {
        session?.let {
            it.idleTimedOut = true
            close(it)
        }
    }

    fun binary(context: Context): File = File(context.applicationInfo.nativeLibraryDir, "libcliairplay.so")

    fun isSupported(context: Context) = binary(context).canExecute()

    // --- Called by MusicService ---

    fun attach(exoPlayer: ExoPlayer) {
        player = exoPlayer
        playing = exoPlayer.isPlaying
        exoPlayer.addListener(playerListener)
    }

    fun detach(exoPlayer: ExoPlayer) {
        if (player !== exoPlayer) return
        disconnect()
        mainHandler.removeCallbacks(releaseIdle)
        exoPlayer.removeListener(playerListener)
        player = null
    }

    // --- Pairing (Apple TV PIN) ---

    /** Starts HomeKit pair-setup; [onPinRequested] fires once the device shows its PIN. */
    fun startPairing(context: Context, device: Device, onPinRequested: () -> Unit, onDone: (Boolean, String?) -> Unit) {
        cancelPairing()
        val process = try {
            ProcessBuilder(binary(context).path, "--pair-setup", "--port", device.port.toString(),
                "--dacp", dacpId(context), device.host).start()
        } catch (e: Exception) {
            onDone(false, e.message)
            return
        }
        pairing = process
        var credentials: String? = null
        thread("airplay-pair-err") {
            process.errorStream.bufferedReader().forEachLine { line ->
                log("pair: $line")
                if (line.contains("Enter the PIN")) mainHandler.post(onPinRequested)
            }
        }
        thread("airplay-pair-out") {
            process.inputStream.bufferedReader().forEachLine { line ->
                if (line.startsWith("CREDENTIALS:")) credentials = line.substringAfter(':').trim()
            }
            val ok = process.waitFor() == 0 && credentials != null
            if (ok) prefs(context).edit().putString("creds:${device.id}", credentials).apply()
            mainHandler.post {
                if (pairing === process) pairing = null
                onDone(ok, if (ok) null else "Pairing failed")
            }
        }
    }

    fun submitPin(pin: String): Boolean {
        val stdin = pairing?.outputStream ?: return false
        return try {
            stdin.write("${pin.filter(Char::isDigit)}\n".toByteArray())
            stdin.flush()
            true
        } catch (e: Exception) {
            false
        }
    }

    fun cancelPairing() {
        pairing?.destroy()
        pairing = null
    }

    fun isPaired(context: Context, device: Device) = prefs(context).contains("creds:${device.id}")

    // --- Streaming session ---

    /** Main thread. Starts streaming the player's output to [device]. */
    fun connect(context: Context, device: Device, volume: Int) {
        disconnect()
        val exo = player ?: run { emit("error", device, "Music player not running"); return }
        appContext = context.applicationContext
        airplayVolume = volume.coerceIn(0, 100)
        reconnects = 0
        if (!spawn(context, device)) return

        // Route the player into the tee: resample to 44.1 kHz and mute the
        // local output. Re-preparing makes the audio sink pick up the change.
        localVolume = exo.volume
        exo.volume = 0f
        resampler.outputSampleRateHz = SAMPLE_RATE
        reconfigure(exo)
    }

    /** Starts a cliairplay process for [device]; the player routing is left as is. */
    private fun spawn(context: Context, device: Device, protocols: List<String> = device.protocols): Boolean {
        standby = null
        // One pipe per process: an ending one deletes its pipe when it exits.
        val cmdPipe = File(context.cacheDir, "airplay-${SystemClock.elapsedRealtimeNanos()}.cmd")
        val args = mutableListOf(
            binary(context).path, "--protocol", protocols.first(), "--port", device.port.toString(),
            "--dacp", dacpId(context), "--volume", airplayVolume.toString(),
            "--cmdpipe", cmdPipe.path, "--name", "Vela",
            "--txt", device.txt.entries.joinToString(" ") { "${it.key}=${it.value}" },
        )
        prefs(context).getString("creds:${device.id}", null)?.let { args += listOf("--auth", it) }
        // Left to itself, cliairplay binds to the first interface it finds, e.g. mobile data:
        // the receiver's answers never come back and the connection hangs.
        localAddress(device)?.let { args += listOf("--if", it) }
        args += device.host

        val process = try {
            ProcessBuilder(args).directory(context.cacheDir).start()
        } catch (e: Exception) {
            emit("error", device, e.message)
            return false
        }
        log("Connecting to ${device.name} (${device.txt["model"]}) at ${device.host}:${device.port}, protocol ${protocols.first()}")
        // Scheme and host only: the query may hold the server token.
        val source = player?.currentMediaItem?.localConfiguration?.uri
        log("Track source: ${source?.scheme}://${source?.host}")
        thread("airplay-route") { log(AirPlayDiagnostics.route(device.host, device.port)) }
        val s = Session(device, process, cmdPipe, protocols)
        session = s
        emit("connecting", device, null)
        startIo(s)
        sendMetadata(s)
        mainHandler.postDelayed({
            if (session === s && s.connectedAt == 0L) {
                log("No connection after ${CONNECT_TIMEOUT_MS / 1000} s, giving up", warn = true)
                kill(s.process)
            }
        }, CONNECT_TIMEOUT_MS)
        return true
    }

    /** Null when unknown: cliairplay then picks an interface. */
    private fun localAddress(device: Device): String? {
        var address: String? = null
        // Instant, but Android forbids socket calls on the main thread.
        thread("airplay-local-ip") {
            address = (AirPlayDiagnostics.localAddress(device.host, device.port) as? Inet4Address)?.hostAddress
        }.join(500)
        return address
    }

    /** Main thread. Ends the session and gives the sound back to the device. */
    fun disconnect() {
        val s = session
        val device = s?.device ?: standby ?: return
        session = null
        standby = null
        s?.let(::close)
        restoreLocalOutput()
        emit("disconnected", device, null)
    }

    private fun close(s: Session) {
        s.closed = true
        s.commands.offer("ACTION=DISCONNECT")
        mainHandler.postDelayed({
            if (s.connectedAt == 0L) kill(s.process) else s.process.destroy()
        }, 2000)
    }

    /** cliairplay ignores SIGTERM while it is connecting. */
    private fun kill(process: Process) {
        if (Build.VERSION.SDK_INT >= 26) process.destroyForcibly() else process.destroy()
    }

    fun setVolume(volume: Int) {
        airplayVolume = volume.coerceIn(0, 100)
        session?.commands?.offer("VOLUME=$airplayVolume")
    }

    fun currentDevice(): Device? = session?.device ?: standby

    private fun restoreLocalOutput() {
        player?.let { exo ->
            resampler.outputSampleRateHz = SonicAudioProcessor.SAMPLE_RATE_NO_CHANGE
            exo.volume = localVolume
            reconfigure(exo)
        }
    }

    private fun reconfigure(exo: ExoPlayer) {
        if (exo.mediaItemCount == 0) return
        val index = exo.currentMediaItemIndex
        val position = exo.currentPosition
        val playWhenReady = exo.playWhenReady
        exo.stop()
        exo.prepare()
        exo.seekTo(index, position)
        exo.playWhenReady = playWhenReady
    }

    @Synchronized
    private fun flush(s: Session) {
        s.started = false
        s.buffered = false
        s.pendingFlushes.incrementAndGet()
        s.audio.clear()
        s.queuedBytes.set(0)
        s.commands.offer("ACTION=FLUSH")
    }

    private fun startIo(s: Session) {
        // Commands: cliairplay creates the FIFO, then we open it for writing.
        thread("airplay-cmd") {
            var out: OutputStream? = null
            try {
                val deadline = System.currentTimeMillis() + 10_000
                while (!s.cmdPipe.exists() && !s.closed && System.currentTimeMillis() < deadline) Thread.sleep(50)
                out = s.cmdPipe.outputStream()
                while (true) {
                    val cmd = s.commands.poll(500, TimeUnit.MILLISECONDS)
                    if (cmd == null) {
                        if (s.closed && s.commands.isEmpty()) break else continue
                    }
                    out.write("$cmd\n".toByteArray())
                    out.flush()
                }
            } catch (e: Exception) {
                log("Command pipe closed: ${e.message}", warn = true)
            } finally {
                runCatching { out?.close() }
            }
        }
        // Audio: PCM from the tee into stdin.
        thread("airplay-audio") {
            try {
                s.process.outputStream.use { stdin ->
                    while (!s.closed) {
                        if (s.connectedAt == 0L || s.pendingFlushes.get() > 0) {
                            Thread.sleep(5)
                            continue
                        }
                        val chunk = s.audio.poll(500, TimeUnit.MILLISECONDS) ?: continue
                        s.queuedBytes.addAndGet(-chunk.size)
                        stdin.write(chunk)
                    }
                }
            } catch (e: Exception) {
                log("Audio stream closed: ${e.message}", warn = true)
            }
        }
        // Status lines come on both streams.
        thread("airplay-out") { s.process.inputStream.bufferedReader().forEachLine { onStatus(s, it) } }
        thread("airplay-err") {
            s.process.errorStream.bufferedReader().forEachLine { onStatus(s, it) }
            val code = s.process.waitFor()
            mainHandler.post { if (session === s) onExit(s, code) }
        }
    }

    /** Main thread. cliairplay ended without [disconnect]. */
    private fun onExit(s: Session, code: Int) {
        session = null
        s.closed = true
        val context = appContext ?: return
        val connected = s.connectedAt != 0L
        log("Sender exited with code $code, connected=$connected, last error: ${s.lastError}")
        if (!connected) thread("airplay-probe") { log(AirPlayDiagnostics.probe(s.device.host, s.device.port)) }
        if (connected && SystemClock.elapsedRealtime() - s.connectedAt > STABLE_SESSION_MS) reconnects = 0
        when {
            // Nothing played for a while: stay on this device and start a
            // new session as soon as playback resumes.
            s.idleTimedOut -> if (playing) spawn(context, s.device) else standby = s.device
            !connected && s.protocols.size > 1 -> spawn(context, s.device, s.protocols.drop(1))
            // Dropped (exit 0 is the receiver leaving us for another sender).
            code != 0 && reconnects < MAX_RECONNECTS && (connected || reconnects > 0) -> {
                reconnects++
                log("Connection lost (${s.lastError}), reconnecting ($reconnects/$MAX_RECONNECTS)", warn = true)
                standby = s.device
                val protocols = if (connected) s.protocols else s.device.protocols
                mainHandler.postDelayed({
                    if (session == null && standby === s.device) spawn(context, s.device, protocols)
                }, RECONNECT_DELAY_MS)
            }
            else -> {
                restoreLocalOutput()
                emit("error", s.device, s.lastError)
            }
        }
    }

    private fun onStatus(s: Session, line: String) {
        if (!line.startsWith("[STATUS]") && !line.startsWith("[EVENT]") && !line.startsWith("[ERROR]")) {
            // e.g. "PCM input starved", the trace of an audible gap.
            // Until connected, every line helps to see where the handshake stops.
            val warn = line.contains("WARN") || line.contains("ERROR") || line.contains("starved")
            if (warn || s.connectedAt == 0L) log(line, warn)
            return
        }
        log(line)
        when {
            line.startsWith("[STATUS] connected") -> {
                s.connectedAt = SystemClock.elapsedRealtime()
                mainHandler.post { if (session === s) emit("connected", s.device, null) }
            }
            line.startsWith("[STATUS] flushed") || line.startsWith("[STATUS] error code=flush_failed") ->
                s.pendingFlushes.decrementAndGet()
            line.startsWith("[STATUS] audio buffered_ms") -> onBuffered(s)
            line.startsWith("[EVENT] remote command=") ->
                mainHandler.post { if (session === s) onRemoteCommand(line.substringAfter("=").trim()) }
            line.startsWith("[STATUS] idle_timeout") -> s.idleTimedOut = true
            // A failed command doesn't end the session; if it is fatal the process exits (onExit).
            line.startsWith("[ERROR]") -> s.lastError = line.substringAfter("] ")
        }
    }

    /** The feed (initial, or after a flush) has audio: start it now. */
    @Synchronized
    private fun onBuffered(s: Session) {
        if (s.pendingFlushes.get() > 0) return // about audio being thrown away
        s.buffered = true
        startIfReady(s)
    }

    @Synchronized
    private fun startIfReady(s: Session) {
        if (s.started || !s.buffered || !playing) return
        s.started = true
        s.commands.offer("START_UNIX_MS=0")
        s.commands.offer("ACTION=START")
    }

    /** Buttons pressed on the receiver's remote (e.g. the Apple TV remote). */
    private fun onRemoteCommand(command: String) {
        val exo = player ?: return
        when (command) {
            "play" -> exo.play()
            "pause" -> exo.pause()
            "play_pause" -> if (exo.isPlaying) exo.pause() else exo.play()
            "next" -> exo.seekToNext()
            "previous" -> exo.seekToPrevious()
        }
    }

    private fun sendMetadata(s: Session) {
        val exo = player ?: return
        val meta = exo.mediaMetadata
        val lines = listOfNotNull(
            "TITLE=${clean(meta.title)}",
            "ARTIST=${clean(meta.artist)}",
            "ALBUM=${clean(meta.albumTitle)}",
            exo.currentMediaItem?.mediaId?.let { "ITEMID=$it" },
            exo.duration.takeIf { it != C.TIME_UNSET }?.let { "DURATION=${it / 1000}" },
        )
        val artwork = meta.artworkUri?.toString()
        thread("airplay-meta") {
            val file = artwork?.let { downloadArtwork(it, s) }
            lines.forEach { s.commands.offer(it) }
            if (file != null) s.commands.offer("ARTWORKFILE=${file.path}")
            s.commands.offer("ACTION=SENDMETA")
        }
    }

    private fun downloadArtwork(url: String, s: Session): File? = try {
        val file = File(s.cmdPipe.parentFile, "airplay-artwork.jpg")
        URL(url).openStream().use { input -> file.outputStream().use { input.copyTo(it) } }
        file
    } catch (e: Exception) {
        Log.w(TAG, "Artwork download failed: ${e.message}")
        null
    }

    // --- Tee (playback thread) ---

    /** The player dropped its buffered audio (seek, stop, new queue). */
    fun onSinkFlush() {
        val s = session ?: return
        if (s.connectedAt != 0L) {
            flush(s)
        } else {
            // Nothing was handed to cliairplay yet.
            s.audio.clear()
            s.queuedBytes.set(0)
        }
    }

    private fun onPcm(buffer: ByteBuffer) {
        val s = session ?: return
        if (!s.pcmLogged) {
            s.pcmLogged = true
            log("First audio from the player: ${buffer.remaining()} bytes at $sinkRate Hz, encoding $sinkEncoding")
        }
        if (s.closed || sinkRate != SAMPLE_RATE || sinkEncoding != C.ENCODING_PCM_16BIT) return
        val chunk = toStereo(buffer.duplicate().order(ByteOrder.LITTLE_ENDIAN), sinkChannels) ?: return
        s.audio.offer(chunk)
        // Never let a stalled receiver grow the queue without bound.
        if (s.queuedBytes.addAndGet(chunk.size) > MAX_QUEUED_BYTES) {
            s.audio.pollFirst()?.let { s.queuedBytes.addAndGet(-it.size) }
        }
    }

    /** s16le with any channel count → s16le stereo (mono duplicated, extra channels dropped). */
    private fun toStereo(buffer: ByteBuffer, channels: Int): ByteArray? {
        if (channels == 2) return ByteArray(buffer.remaining()).also { buffer.get(it) }
        if (channels < 1) return null
        val frames = buffer.remaining() / (2 * channels)
        val out = ByteBuffer.allocate(frames * 4).order(ByteOrder.LITTLE_ENDIAN)
        repeat(frames) {
            val left = buffer.short
            val right = if (channels > 1) buffer.short else left
            repeat(channels - 2) { buffer.short }
            out.putShort(left).putShort(right)
        }
        return out.array()
    }

    // --- Helpers ---

    fun log(line: String, warn: Boolean = false) {
        if (warn) Log.w(TAG, line) else Log.d(TAG, line)
        listener?.onLog(line)
    }

    private fun emit(state: String, device: Device?, error: String?) {
        log("State: $state${error?.let { " ($it)" } ?: ""}")
        listener?.onStateChanged(state, device, error)
    }

    private fun clean(value: CharSequence?) = value?.toString()?.replace('\n', ' ') ?: ""

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Stable per-install identity: Apple TV credentials are bound to it. */
    private fun dacpId(context: Context): String {
        val prefs = prefs(context)
        prefs.getString("dacp", null)?.let { return it }
        val bytes = ByteArray(8).also { SecureRandom().nextBytes(it) }
        val id = bytes.joinToString("") { "%02X".format(it) }
        prefs.edit().putString("dacp", id).apply()
        return id
    }

    private fun thread(name: String, block: () -> Unit) =
        Thread({ runCatching(block).onFailure { Log.w(TAG, "$name: ${it.message}") } }, name).apply { isDaemon = true; start() }
}
