package cloud.valgrind.vela

import android.app.Dialog
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ActivityInfo
import android.graphics.Color
import androidx.core.content.res.ResourcesCompat
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.GestureDetector
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.ViewConfiguration
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.core.view.GestureDetectorCompat
import android.widget.Button
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.SeekBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import android.app.NotificationChannel
import android.app.NotificationManager
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingSimpleBasePlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.Player
import androidx.media3.common.TrackGroup
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.exoplayer.SeekParameters
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerNotificationManager
import androidx.media3.ui.PlayerView
import org.json.JSONArray
import org.json.JSONObject

class NativePlayerActivity : AppCompatActivity() {

    companion object {
        /** Players on screen (two for a moment during a restart). */
        var openCount = 0
            private set

        /** The opening the page still wants, 0 once stopped: a stop sent while the player is being created reaches nobody. */
        @Volatile
        var wantedOpening = 0

        const val EXTRA_URL = "url"
        const val EXTRA_HEADERS = "headers"
        const val EXTRA_START_MS = "startPositionMs"
        const val EXTRA_START_PAUSED = "startPaused"
        const val EXTRA_TITLE = "title"
        const val EXTRA_PLAY_METHOD = "playMethod"
        const val EXTRA_SUBTITLE_TRACKS = "subtitleTracks"
        const val EXTRA_BURN_IN_SUBTITLE_TRACKS = "burnInSubtitleTracks"
        const val EXTRA_SELECTED_BURN_IN_SUBTITLE_INDEX = "selectedBurnInSubtitleIndex"

        const val ACTION_COMMAND = "cloud.valgrind.vela.PLAYER_COMMAND"
        const val ACTION_PROGRESS = "cloud.valgrind.vela.PLAYER_PROGRESS"
        const val ACTION_ENDED = "cloud.valgrind.vela.PLAYER_ENDED"
        const val ACTION_STOPPED = "cloud.valgrind.vela.PLAYER_STOPPED"
        const val ACTION_ERROR = "cloud.valgrind.vela.PLAYER_ERROR"
        const val ACTION_TRACKS = "cloud.valgrind.vela.PLAYER_TRACKS"
        const val ACTION_AUDIO_SELECTED = "cloud.valgrind.vela.AUDIO_SELECTED"
        const val ACTION_SUBTITLE_SELECTED = "cloud.valgrind.vela.SUBTITLE_SELECTED"
        const val ACTION_QUALITY_SELECTED = "cloud.valgrind.vela.QUALITY_SELECTED"
        const val ACTION_AUDIO_ERROR = "cloud.valgrind.vela.AUDIO_ERROR"
        const val ACTION_AUDIO_SWITCH_JELLYFIN = "cloud.valgrind.vela.AUDIO_SWITCH_JELLYFIN"
        const val ACTION_VIDEO_ERROR = "cloud.valgrind.vela.VIDEO_ERROR"
        const val ACTION_DEBUG_LOG = "cloud.valgrind.vela.DEBUG_LOG"

        const val EXTRA_AUDIO_TRACKS = "audioTracks"
        const val EXTRA_SELECTED_AUDIO_INDEX = "selectedAudioIndex"

        const val CMD_STOP = "stop"
        const val CMD_PAUSE = "pause"
        const val CMD_RESUME = "resume"
        const val CMD_SEEK = "seek"
        const val CMD_SELECT_AUDIO = "selectAudio"
        const val CMD_SELECT_SUBTITLE = "selectSubtitle"
        const val CMD_SET_INTRO = "setIntro"
        const val CMD_UPDATE_QUALITY_PRESETS = "updateQualityPresets"
        const val CMD_UPDATE_STREAM_INFO = "updateStreamInfo"
        const val CMD_UPDATE_SUBTITLE_SIZE = "updateSubtitleSize"

        const val EXTRA_QUALITY_PRESETS = "qualityPresets"
        const val EXTRA_SELECTED_BITRATE = "selectedBitrate"
        const val EXTRA_STREAM_INFO = "streamInfo"
        const val EXTRA_SUBTITLE_TEXT_SIZE = "subtitleTextSize"
        const val EXTRA_NEXT_EPISODE_ID = "nextEpisodeId"
        const val EXTRA_IS_LIVE = "isLive"
        const val EXTRA_CAN_CHANGE_CHANNEL = "canChangeChannel"
        const val EXTRA_OPENING = "opening"
        /** The first playlist of a transcoded channel takes up to 10 s; ExoPlayer gives up after 8. */
        private const val LIVE_READ_TIMEOUT_MS = 30_000
        const val EXTRA_CHAPTERS_JSON = "chaptersJson"
        const val EXTRA_INTRO_START_MS = "introStartMs"
        const val EXTRA_INTRO_END_MS = "introEndMs"
        const val EXTRA_CREDITS_START_MS = "creditsStartMs"
        const val EXTRA_DURATION_HINT_MS = "durationHintMs"
        const val EXTRA_SRT_FILE_PATH = "srtFilePath"
        const val EXTRA_TRICKPLAY_JSON = "trickplayJson"
        const val EXTRA_AUTOPLAY_NEXT = "autoplayNext"
        const val ACTION_NEXT_EPISODE = "cloud.valgrind.vela.PLAYER_NEXT_EPISODE"
        const val ACTION_CHANNEL_STEP = "cloud.valgrind.vela.PLAYER_CHANNEL_STEP"
        const val ACTION_SUBTITLE_SIZE_CHANGED = "cloud.valgrind.vela.SUBTITLE_SIZE_CHANGED"

        const val NOTIFICATION_ID = 1001
        const val NOTIFICATION_CHANNEL_ID = "media_playback"

        /** Television: next episode whose countdown was cancelled. Outlives a restart of the player (quality, track). */
        private var cancelledNextId = ""
    }

    private var player: ExoPlayer? = null
    /** Opens on pause; false once the player is on screen. */
    private var startPaused = false
    private var mediaSession: MediaSession? = null
    private var playerNotificationManager: PlayerNotificationManager? = null
    private lateinit var playerView: PlayerView
    private lateinit var controlsOverlay: View
    private lateinit var controlsInset: View
    private lateinit var btnBack: ImageButton
    private lateinit var btnPlayPause: View
    private lateinit var btnAudio: View
    private lateinit var btnSubtitle: View
    private lateinit var btnFullscreen: ImageButton
    private lateinit var btnQuality: View
    private lateinit var btnInfo: View
    private lateinit var btnSkipIntro: Button
    private lateinit var btnNextEpisode: Button
    private lateinit var loadingSpinner: View
    private lateinit var seekBar: SeekBar
    private lateinit var chapterMarkersContainer: FrameLayout
    private var chapterMarkersAdded = false
    private lateinit var tvCurrentTime: TextView
    private lateinit var tvTotalTime: TextView
    private lateinit var tvTitle: TextView
    /** Television only: the touch player starts with its title on screen. */
    private val tvLoadingChannel: TextView? by lazy { findViewById(R.id.tv_loading_channel) }
    private val tvLoadingHint: View? by lazy { findViewById(R.id.tv_loading_hint) }

    private lateinit var seekFeedbackBack: LinearLayout
    private lateinit var seekFeedbackFwd: LinearLayout
    private lateinit var gestureDetector: GestureDetectorCompat
    private lateinit var scaleDetector: ScaleGestureDetector

    private val handler = Handler(Looper.getMainLooper())
    private var controlsVisible = true
    private var isFullscreen = true
    private var tracksReported = false
    private var stoppedSent = false

    // Track data parsed from ExoPlayer
    private val audioTrackGroups = mutableListOf<Pair<Int, TrackGroup>>() // groupIndex, group
    private val subtitleTrackGroups = mutableListOf<Pair<Int, TrackGroup>>()
    private var selectedAudioGroupIndex = -1
    private var selectedSubtitleGroupIndex = -1
    private var sidecarSubtitleCount = 0
    // Fallback subtitle info from Vue when ExoPlayer doesn't expose sidecar tracks
    private val sidecarSubtitles = mutableListOf<Pair<String, String>>() // (label, language)
    private data class BurnInSubtitleTrack(val index: Int, val label: String)
    private val burnInSubtitleTracks = mutableListOf<BurnInSubtitleTrack>()
    private var selectedBurnInSubtitleIndex = -1

    // Subtitle size scale (persisted via preferencesStore on Vue side; passed via intent)
    private var currentSubtitleScale = 1.0f

    // Quality presets & stream info (passed from Vue)
    private var qualityPresets = mutableListOf<Pair<Int, String>>() // (bitrate, label)
    private var selectedBitrate = 0
    private var streamInfoJson = ""

    // Jellyfin audio tracks passed from Vue — used when ExoPlayer only has 1 track (transcoded stream)
    // Triple: (jellyfinIndex, label, language)
    private val jellyfinAudioTracks = mutableListOf<Triple<Int, String, String>>()
    // The Jellyfin audio stream index that was requested for this playback session.
    // Used to pre-select the correct item in the audio picker for transcoded streams.
    private var selectedJellyfinAudioIndex = -1

    private val commandReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.getStringExtra("command")) {
                CMD_STOP -> {
                    // Suppress the stopped broadcast so the Vue stopped listener
                    // doesn't fire when the activity is being replaced (audio fallback).
                    stoppedSent = true
                    finish()
                }
                CMD_PAUSE -> player?.pause()
                CMD_RESUME -> player?.play()
                CMD_SEEK -> {
                    val ms = intent.getLongExtra("positionMs", 0L)
                    safeSeekTo(ms)
                }
                CMD_SELECT_AUDIO -> {
                    val groupIdx = intent.getIntExtra("groupIndex", -1)
                    selectAudioTrack(groupIdx)
                }
                CMD_SELECT_SUBTITLE -> {
                    val groupIdx = intent.getIntExtra("groupIndex", -1)
                    selectSubtitleTrack(groupIdx)
                }
                CMD_SET_INTRO -> {
                    introStartMs = intent.getLongExtra("introStartMs", -1L)
                    introEndMs = intent.getLongExtra("introEndMs", -1L)
                    introSkipped = false
                    android.util.Log.d("NativePlayer", "Intro set: $introStartMs-$introEndMs ms")
                }
                CMD_UPDATE_QUALITY_PRESETS -> {
                    val json = intent.getStringExtra("presets") ?: return
                    selectedBitrate = intent.getIntExtra("selectedBitrate", 0)
                    parseQualityPresets(json)
                    btnQuality.visibility = if (qualityPresets.size > 1) View.VISIBLE else View.GONE
                }
                CMD_UPDATE_STREAM_INFO -> {
                    streamInfoJson = intent.getStringExtra("streamInfo") ?: ""
                    btnInfo.visibility = if (streamInfoJson.isNotEmpty()) View.VISIBLE else View.GONE
                }
                CMD_UPDATE_SUBTITLE_SIZE -> {
                    currentSubtitleScale = intent.getFloatExtra("subtitleSizeScale", 1.0f)
                    val scale = currentSubtitleScale
                    handler.post { applySubtitleTextSize(scale) }
                }
            }
        }
    }

    private val hideControlsRunnable = Runnable {
        if (controlsVisible) {
            controlsOverlay.animate().alpha(0f).setDuration(300).withEndAction {
                controlsOverlay.visibility = View.GONE
            }.start()
            controlsVisible = false
            if (isTv) tvPrompt()?.requestFocus()
        }
    }

    /** Return player duration (0 for a TV channel), falling back to durationHintMs for transcoded files with no container duration. */
    private fun effectiveDuration(): Long {
        if (isLive) return 0L
        val dur = player?.duration ?: -1L
        return if (dur > 0) dur else durationHintMs
    }

    /**
     * Seek to a position. For non-seekable media (transcoded downloads without container
     * seek indices), re-prepare the player at the target position.
     */
    private fun safeSeekTo(positionMs: Long) {
        if (isLive) return
        val p = player ?: return
        if (p.isCurrentMediaItemSeekable) {
            p.seekTo(positionMs)
        } else {
            val item = p.currentMediaItem ?: return
            val wasPlaying = p.playWhenReady
            p.setMediaItem(item, positionMs)
            p.prepare()
            p.playWhenReady = wasPlaying
        }
    }

    private val progressRunnable = object : Runnable {
        override fun run() {
            val p = player ?: return
            val dur = effectiveDuration()
            sendProgressBroadcast(p.currentPosition, dur)
            updateTimeUI(p.currentPosition, dur)
            handler.postDelayed(this, 5000)
        }
    }

    private val seekBarUpdateRunnable = object : Runnable {
        override fun run() {
            val p = player ?: return
            val pos = p.currentPosition
            val dur = effectiveDuration().coerceAtLeast(1L)
            val progress = ((pos.toDouble() / dur) * seekBar.max).toInt()
            if (!isUserSeeking) {
                seekBar.progress = progress
                tvCurrentTime.text = formatTime(pos)
            }
            tvTotalTime.text = formatTime(dur)

            // Show/hide Skip Intro button
            if (introStartMs >= 0 && introEndMs >= 0) {
                if (introSkipped && pos < introEndMs) introSkipped = false
                val showSkip = !introSkipped && pos >= introStartMs && pos <= introEndMs + 10_000L
                btnSkipIntro.visibility = if (showSkip) View.VISIBLE else View.GONE
            }

            // Show/hide Next Episode button
            if (nextEpisodeId.isNotEmpty() && isTv) {
                if (updateTvCountdown(pos)) return
            } else if (nextEpisodeId.isNotEmpty()) {
                val showNext = if (creditsStartMs >= 0L) {
                    // Use credits marker: show from credits start until end
                    dur > 1L && pos >= creditsStartMs
                } else {
                    // Fallback: last 60 seconds
                    dur > 1L && (dur - pos) in 1L..60_000L
                }
                btnNextEpisode.visibility = if (showNext) View.VISIBLE else View.GONE
            }

            if (isTv && !controlsVisible) tvPrompt()?.let { if (!it.isFocused) it.requestFocus() }

            // Add chapter markers once we know the duration
            if (!chapterMarkersAdded && chapters.isNotEmpty() && dur > 1L) {
                addChapterMarkers(dur)
                chapterMarkersAdded = true
            }

            // Update SRT subtitle overlay
            updateSrtSubtitle(pos)

            handler.postDelayed(this, 500)
        }
    }

    private var isUserSeeking = false
    private var seekTouchStartX = 0f
    private var seekTouchStartProgress = 0
    private var seekTouchDragged = false
    private var introStartMs = -1L
    private var introEndMs = -1L
    private var introSkipped = false
    private var nextEpisodeId = ""
    private var isLive = false
    private var canChangeChannel = false
    private var creditsStartMs = -1L
    private var durationHintMs = 0L

    // SRT subtitle rendering (bypasses ExoPlayer MergingMediaSource)
    private data class SrtCue(val startMs: Long, val endMs: Long, val text: String)
    private var srtCues = emptyList<SrtCue>()
    private var srtEnabled = false
    private var tvSrtSubtitle: android.widget.TextView? = null

    private data class Chapter(val name: String, val startMs: Long)
    private var chapters = emptyList<Chapter>()

    // Long-press scrubbing
    private var isScrubbing = false
    private var scrubStartX = 0f
    private var scrubStartPositionMs = 0L
    private val SCRUB_MS_PER_PX = 300L
    private lateinit var tvScrubOverlay: TextView

    // Trickplay thumbnails shown while seeking (null when the server has none)
    private var trickplay: SeekPreviews? = null
    private lateinit var trickplayPreview: View
    private lateinit var trickplayImage: android.widget.ImageView
    private lateinit var trickplayTime: TextView

    // Dolby Vision → HEVC fallback: when the device can't decode DV profile 8,
    // restart with a codec selector that maps video/dolby-vision → video/hevc.
    private var dvFallbackMode = false

    // Video capability fallback: when the hardware decoder reports
    // NO_EXCEEDS_CAPABILITIES (e.g. HEVC Main 10 Level 5.1 on a limited device),
    // for online streams tell Vue to restart with server-side transcoding,
    // for offline files retry with software video decoder.
    private var videoCapFallbackMode = false
    private var forceSoftwareVideo = false

    // Store build parameters so we can rebuild the player for DV fallback.
    private var buildUrl = ""
    private var buildHeaders: Map<String, String> = emptyMap()
    private var buildPlayMethod = ""
    private var buildSubtitleTracksJson = "[]"

    // Audio switch fallback — set when user picks a new audio track; cleared on error or after a
    // short window (decoder errors surface within ~1 s; 4 s gives ample margin).
    private var audioSwitchPendingGroupIndex = -1
    private var audioSwitchPendingLanguage = ""
    private val clearAudioSwitchPending = Runnable {
        audioSwitchPendingGroupIndex = -1
        audioSwitchPendingLanguage = ""
    }

    override fun attachBaseContext(base: Context) = super.attachBaseContext(base.withTvSize())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        openCount++

        // Set in code, not the manifest: the theme is translucent (see
        // AppTheme.NativePlayer) and Android 8.0 throws when a translucent
        // activity requests a fixed orientation.
        if (Build.VERSION.SDK_INT != Build.VERSION_CODES.O) {
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        }

        // Keep screen on, extend layout edge-to-edge, then hide system bars.
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowInsetsControllerCompat(window, window.decorView).let { ctrl ->
            ctrl.hide(WindowInsetsCompat.Type.systemBars())
            ctrl.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        WindowCompat.setDecorFitsSystemWindows(window, false)
        // Keep content outside the display cutout (hole-punch camera).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER
        }

        setContentView(if (isTv) R.layout.activity_native_player_tv else R.layout.activity_native_player)

        playerView = findViewById(R.id.player_view)
        playerView.visibility = View.INVISIBLE  // Hide until playback is ready
        controlsOverlay = findViewById(R.id.controls_overlay)
        controlsInset = findViewById(R.id.controls_inset)
        btnBack = findViewById(R.id.btn_back)
        btnPlayPause = findViewById(R.id.btn_play_pause)
        btnAudio = findViewById(R.id.btn_audio)
        btnSubtitle = findViewById(R.id.btn_subtitle)
        btnFullscreen = findViewById(R.id.btn_fullscreen)
        seekBar = findViewById(R.id.seek_bar)
        chapterMarkersContainer = findViewById(R.id.chapter_markers)
        tvCurrentTime = findViewById(R.id.tv_current_time)
        tvTotalTime = findViewById(R.id.tv_total_time)
        tvTitle = findViewById(R.id.tv_title)
        btnSkipIntro = findViewById(R.id.btn_skip_intro)
        btnNextEpisode = findViewById(R.id.btn_next_episode)
        tvScrubOverlay = findViewById(R.id.tv_scrub_overlay)
        trickplayPreview = findViewById(R.id.trickplay_preview)
        trickplayImage = findViewById(R.id.trickplay_image)
        trickplayTime = findViewById(R.id.trickplay_time)
        loadingSpinner = findViewById(R.id.loading_spinner)
        btnQuality = findViewById(R.id.btn_quality)
        btnInfo = findViewById(R.id.btn_info)
        seekFeedbackBack = findViewById(R.id.seek_feedback_back)
        seekFeedbackFwd = findViewById(R.id.seek_feedback_fwd)

        gestureDetector = GestureDetectorCompat(this, object : GestureDetector.SimpleOnGestureListener() {
            override fun onSingleTapConfirmed(e: MotionEvent): Boolean {
                if (!isTapOnInteractiveView(e.rawX.toInt(), e.rawY.toInt())) toggleControls()
                return true
            }
            override fun onDoubleTap(e: MotionEvent): Boolean {
                if (isLive || isTapOnInteractiveView(e.rawX.toInt(), e.rawY.toInt())) return true
                val isForward = e.x > controlsOverlay.width / 2f
                val deltaMs = if (isForward) 10_000L else -10_000L
                player?.let { safeSeekTo(maxOf(0L, it.currentPosition + deltaMs)) }
                showSeekFeedback(isForward)
                return true
            }
            override fun onLongPress(e: MotionEvent) {
                if (isLive || isTapOnInteractiveView(e.rawX.toInt(), e.rawY.toInt())) return
                isScrubbing = true
                scrubStartX = e.x
                scrubStartPositionMs = player?.currentPosition ?: 0L
                handler.removeCallbacks(hideControlsRunnable)
                controlsOverlay.visibility = View.INVISIBLE
                controlsVisible = false
                showScrubOverlay(scrubStartPositionMs)
            }
        })

        // Pinch out fills the screen (cropping the edges), pinch in shows the whole frame.
        scaleDetector = ScaleGestureDetector(this, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
            private var pinchScale = 1f
            override fun onScaleBegin(detector: ScaleGestureDetector): Boolean {
                pinchScale = 1f
                return !isScrubbing
            }
            override fun onScale(detector: ScaleGestureDetector): Boolean {
                pinchScale *= detector.scaleFactor
                return true
            }
            override fun onScaleEnd(detector: ScaleGestureDetector) {
                when {
                    pinchScale > 1.1f -> playerView.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                    pinchScale < 0.9f -> playerView.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
                }
            }
        })

        val url = intent.getStringExtra(EXTRA_URL) ?: run {
            finish()
            return
        }
        val headers = parseHeaders(intent.getStringExtra(EXTRA_HEADERS))
        val startMs = intent.getLongExtra(EXTRA_START_MS, 0L)
        startPaused = intent.getBooleanExtra(EXTRA_START_PAUSED, false)
        android.util.Log.d("NativePlayer", "NativePlayerActivity.onCreate: url=$url startMs=$startMs")
        val title = intent.getStringExtra(EXTRA_TITLE) ?: ""
        val playMethod = intent.getStringExtra(EXTRA_PLAY_METHOD) ?: "Transcode"
        val subtitleTracksJson = intent.getStringExtra(EXTRA_SUBTITLE_TRACKS) ?: "[]"
        parseBurnInSubtitleTracks(intent.getStringExtra(EXTRA_BURN_IN_SUBTITLE_TRACKS) ?: "[]")
        selectedBurnInSubtitleIndex = intent.getIntExtra(EXTRA_SELECTED_BURN_IN_SUBTITLE_INDEX, -1)
        if (burnInSubtitleTracks.isNotEmpty()) btnSubtitle.visibility = View.VISIBLE
        if (selectedBurnInSubtitleIndex >= 0) {
            markInUse(btnSubtitle, true)
        }

        // Quality presets & stream info
        val qualityPresetsJson = intent.getStringExtra(EXTRA_QUALITY_PRESETS) ?: "[]"
        selectedBitrate = intent.getIntExtra(EXTRA_SELECTED_BITRATE, 0)
        streamInfoJson = intent.getStringExtra(EXTRA_STREAM_INFO) ?: ""
        parseQualityPresets(qualityPresetsJson)
        if (qualityPresets.size > 1) btnQuality.visibility = View.VISIBLE
        if (streamInfoJson.isNotEmpty()) btnInfo.visibility = View.VISIBLE

        // Jellyfin audio tracks (used for picker when stream is transcoded)
        parseJellyfinAudioTracks(intent.getStringExtra(EXTRA_AUDIO_TRACKS) ?: "[]")
        selectedJellyfinAudioIndex = intent.getIntExtra(EXTRA_SELECTED_AUDIO_INDEX, -1)
        android.util.Log.d("NativePlayer", "selectedJellyfinAudioIndex=$selectedJellyfinAudioIndex jellyfinAudioTracks=${jellyfinAudioTracks.map { "(${it.first},${it.third})" }}")
        if (jellyfinAudioTracks.size > 1) btnAudio.visibility = View.VISIBLE

        isLive = intent.getBooleanExtra(EXTRA_IS_LIVE, false)
        canChangeChannel = intent.getBooleanExtra(EXTRA_CAN_CHANGE_CHANNEL, false)
        nextEpisodeId = intent.getStringExtra(EXTRA_NEXT_EPISODE_ID) ?: ""
        autoplayNext = intent.getBooleanExtra(EXTRA_AUTOPLAY_NEXT, true)
        introStartMs = intent.getLongExtra(EXTRA_INTRO_START_MS, -1L)
        introEndMs = intent.getLongExtra(EXTRA_INTRO_END_MS, -1L)
        creditsStartMs = intent.getLongExtra(EXTRA_CREDITS_START_MS, -1L)
        durationHintMs = intent.getLongExtra(EXTRA_DURATION_HINT_MS, 0L)
        android.util.Log.d("NativePlayer", "nextEpisodeId='$nextEpisodeId' creditsStartMs=$creditsStartMs durationHintMs=$durationHintMs")

        // Parse chapter markers
        try {
            val chaptersStr = intent.getStringExtra(EXTRA_CHAPTERS_JSON) ?: "[]"
            val arr = org.json.JSONArray(chaptersStr)
            chapters = (0 until arr.length()).map { i ->
                val obj = arr.getJSONObject(i)
                Chapter(obj.optString("name", ""), obj.optLong("startMs", 0))
            }
        } catch (_: Exception) { chapters = emptyList() }

        tvTitle.text = title
        if (isLive) tvLoadingChannel?.apply { text = title; visibility = View.VISIBLE }
        if (canChangeChannel) tvLoadingHint?.visibility = View.VISIBLE

        trickplay = SeekPreviews.from(intent.getStringExtra(EXTRA_TRICKPLAY_JSON), headers)

        // SRT subtitle overlay — parsed from file, rendered outside ExoPlayer pipeline
        val srtPath = intent.getStringExtra(EXTRA_SRT_FILE_PATH) ?: ""
        setupSrtSubtitle(srtPath)

        // Pad only the inner control container so buttons stay outside the
        // display cutout / system bars. The scrims live outside this container
        // and remain full-bleed, covering every edge of the screen.
        ViewCompat.setOnApplyWindowInsetsListener(controlsInset) { view, windowInsets ->
            val cutout = windowInsets.getInsets(WindowInsetsCompat.Type.displayCutout())
            val sysBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(
                maxOf(cutout.left, sysBars.left),
                maxOf(cutout.top, sysBars.top),
                maxOf(cutout.right, sysBars.right),
                maxOf(cutout.bottom, sysBars.bottom)
            )
            // Centred like the buttons around it.
            loadingSpinner.translationX = (view.paddingLeft - view.paddingRight) / 2f
            loadingSpinner.translationY = (view.paddingTop - view.paddingBottom) / 2f
            windowInsets
        }

        setupControls()
        ContextCompat.registerReceiver(
            this,
            commandReceiver,
            IntentFilter(ACTION_COMMAND),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        if (savedInstanceState == null && intent.getIntExtra(EXTRA_OPENING, 0) != wantedOpening) {
            stoppedSent = true
            finish()
            return
        }
        buildPlayer(url, headers, startMs, playMethod, subtitleTracksJson)

        // Back gesture / button
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (isTv && closeTvLayer()) return
                sendStoppedBroadcast()
                finish()
            }
        })
    }

    private fun setupControls() {
        btnBack.setOnClickListener {
            sendStoppedBroadcast()
            finish()
        }

        btnPlayPause.setOnClickListener {
            val p = player ?: return@setOnClickListener
            if (p.isPlaying) {
                p.pause()
                setPlayPauseIcon(false)
            } else {
                p.play()
                setPlayPauseIcon(true)
            }
            scheduleHideControls()
        }

        // Default SeekBar max is 100: for a movie that rounds every seek to minutes.
        seekBar.max = 1_000_000

        seekBar.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(sb: SeekBar, progress: Int, fromUser: Boolean) {
                if (fromUser) {
                    val dur = effectiveDuration().coerceAtLeast(1L)
                    val positionMs = (progress.toLong() * dur) / sb.max
                    tvCurrentTime.text = formatTime(positionMs)
                    // Keyboard and accessibility adjustments have no touch-up event.
                    if (!isUserSeeking) safeSeekTo(positionMs)
                }
            }

            override fun onStartTrackingTouch(sb: SeekBar) {
                isUserSeeking = true
                handler.removeCallbacks(hideControlsRunnable)
            }

            override fun onStopTrackingTouch(sb: SeekBar) {
                isUserSeeking = false
                val dur = effectiveDuration().coerceAtLeast(1L)
                val seekMs = (sb.progress.toLong() * dur) / sb.max
                safeSeekTo(seekMs)
                scheduleHideControls()
            }
        })

        // A tap seeks to its location; a drag moves the playhead relative to where
        // playback was when the finger landed, even if it starts far from the thumb.
        val seekTouchSlop = ViewConfiguration.get(this).scaledTouchSlop
        seekBar.setOnTouchListener { bar, event ->
            if (effectiveDuration() <= 0L) return@setOnTouchListener true
            val slider = bar as SeekBar
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    isUserSeeking = true
                    seekTouchStartX = event.x
                    seekTouchStartProgress = slider.progress
                    seekTouchDragged = false
                    handler.removeCallbacks(hideControlsRunnable)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val deltaX = event.x - seekTouchStartX
                    if (kotlin.math.abs(deltaX) >= seekTouchSlop) seekTouchDragged = true
                    if (seekTouchDragged) updateRelativeSeekPreview(slider, deltaX)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    val deltaX = event.x - seekTouchStartX
                    val dragged = seekTouchDragged || kotlin.math.abs(deltaX) >= seekTouchSlop
                    val seekMs = if (dragged) updateRelativeSeekPreview(slider, deltaX)
                                 else updateSeekPreviewAt(slider, event.x)
                    isUserSeeking = false
                    hideTrickplay()
                    safeSeekTo(seekMs)
                    bar.performClick()
                    scheduleHideControls()
                    true
                }
                MotionEvent.ACTION_CANCEL -> {
                    isUserSeeking = false
                    hideTrickplay()
                    updateTimeUI(player?.currentPosition ?: 0L, effectiveDuration())
                    scheduleHideControls()
                    true
                }
                else -> false
            }
        }

        // Single-tap and double-tap handled via gestureDetector in dispatchTouchEvent

        // Quality picker
        btnQuality.setOnClickListener {
            showQualityPicker()
        }

        // Stream info
        btnInfo.setOnClickListener {
            showStreamInfoDialog()
        }

        // Audio track picker
        btnAudio.setOnClickListener {
            showAudioPicker()
        }

        // Subtitle track picker
        btnSubtitle.setOnClickListener {
            showSubtitlePicker()
        }

        // Fullscreen toggle
        btnFullscreen.setOnClickListener {
            toggleFullscreen()
            scheduleHideControls()
        }

        btnSkipIntro.setOnClickListener {
            introSkipped = true
            btnSkipIntro.visibility = View.GONE
            safeSeekTo(introEndMs)
        }

        btnNextEpisode.setOnClickListener {
            // On television the card only shows during the credits: the episode counts as watched.
            startNextEpisode(finished = isTv)
        }

        if (isLive) showLiveBadge()
        if (canChangeChannel) channelButtons.forEach { (button, step) ->
            button.visibility = View.VISIBLE
            button.setOnClickListener { changeChannel(step) }
        }
        if (isTv) setupTvControls()
    }

    /** Touch only: the remote has its own keys. */
    private val channelButtons: Map<View, Int> by lazy {
        listOf(R.id.btn_previous_channel to -1, R.id.btn_next_channel to 1)
            .mapNotNull { (id, step) -> findViewById<View?>(id)?.let { it to step } }.toMap()
    }

    /** The page opens the other channel in a new player, once this one has given its tuner back. */
    private fun changeChannel(step: Int) {
        if (isFinishing) return
        stoppedSent = true // the page stays in the player
        sendBroadcast(Intent(ACTION_CHANNEL_STEP).putExtra("step", step).setPackage(packageName))
        finish()
    }

    /** A TV channel has no position: the badge takes the place of the seek bar and times. */
    private fun showLiveBadge() {
        (seekBar.parent as View).visibility = View.GONE
        findViewById<View?>(R.id.tv_time_separator)?.visibility = View.GONE
        tvTotalTime.visibility = View.GONE
        tvCurrentTime.text = getString(R.string.player_live)
    }

    @Suppress("DEPRECATION")
    private fun toggleFullscreen() {
        isFullscreen = !isFullscreen
        val insetsController = WindowInsetsControllerCompat(window, window.decorView)
        if (isFullscreen) {
            insetsController.hide(WindowInsetsCompat.Type.systemBars())
            insetsController.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            btnFullscreen.setImageResource(R.drawable.ic_fullscreen_exit)
        } else {
            insetsController.show(WindowInsetsCompat.Type.systemBars())
            btnFullscreen.setImageResource(R.drawable.ic_fullscreen)
        }
    }

    private fun buildPlayer(
        url: String,
        headers: Map<String, String>,
        startMs: Long,
        playMethod: String,
        subtitleTracksJson: String
    ) {
        // Store params for potential DV fallback rebuild
        buildUrl = url
        buildHeaders = headers
        buildPlayMethod = playMethod
        buildSubtitleTracksJson = subtitleTracksJson

        val httpFactory = DefaultHttpDataSource.Factory()
            .setDefaultRequestProperties(headers)
        if (isLive) httpFactory.setReadTimeoutMs(LIVE_READ_TIMEOUT_MS)
        val dataFactory = DefaultDataSource.Factory(this, httpFactory)

        val audioAttr = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
            .build()

        // Parse subtitle configurations from JSON
        val subtitleConfigs = parseSubtitleConfigs(subtitleTracksJson)
        sidecarSubtitleCount = subtitleConfigs.size
        sidecarSubtitles.clear()
        subtitleConfigs.forEach { cfg ->
            sidecarSubtitles.add(Pair(cfg.label?.toString() ?: (cfg.language?.toString() ?: "und"), cfg.language?.toString() ?: "und"))
        }

        val mediaItem = MediaItem.Builder()
            .setUri(url)
            .setSubtitleConfigurations(subtitleConfigs)
            .build()

        // Use DefaultMediaSourceFactory instead of raw HlsMediaSource.Factory /
        // ProgressiveMediaSource.Factory.  DefaultMediaSourceFactory:
        //   1. auto-detects HLS (.m3u8) vs Progressive from the URI
        //   2. processes SubtitleConfigurations — creates SingleSampleMediaSources
        //      with the new subtitle-parsing pipeline (text/vtt → x-media3-cues)
        //   3. merges sidecar subtitle sources via MergingMediaSource
        // Raw child factories ignore SubtitleConfigurations entirely and the new
        // Media3 1.5 text renderer rejects raw text/vtt samples.
        @Suppress("DEPRECATION")
        val defaultFactory = DefaultMediaSourceFactory(dataFactory)

        // Let Android's MediaCodec renderer handle formats it actually exposes,
        // especially AAC. FFmpeg remains enabled after the platform renderer for
        // DTS/TrueHD and other formats absent from MediaCodec. Capability probing
        // prevents unsupported E-AC3 JOC streams from reaching this point.
        val renderersFactory = androidx.media3.exoplayer.DefaultRenderersFactory(this)
            .setExtensionRendererMode(
                androidx.media3.exoplayer.DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON
            )

        // When hardware video decoder fails (e.g. HEVC Main 10 on limited hardware),
        // use the FFmpeg software video renderer if its native lib supports the codec.
        // This is triggered on the second attempt (forceSoftwareVideo=true) after the
        // first attempt fails with NO_EXCEEDS_CAPABILITIES.
        val ffmpegVideoAvailable = forceSoftwareVideo &&
            androidx.media3.decoder.ffmpeg.FfmpegLibrary.isAvailable() &&
            (androidx.media3.decoder.ffmpeg.FfmpegLibrary.supportsFormat("video/hevc") ||
             androidx.media3.decoder.ffmpeg.FfmpegLibrary.supportsFormat("video/avc"))

        val exo = if (ffmpegVideoAvailable) {
            debugLog("[SWVideo] FFmpeg video renderer available — using custom renderer factory")
            // Make PlayerView shutter transparent so Canvas-rendered frames are visible
            // (PlayerView keeps a black shutter until its standard renderer reports first frame,
            // but our custom renderer draws via Canvas directly to the Surface).
            playerView.setShutterBackgroundColor(android.graphics.Color.TRANSPARENT)
            val ffmpegVideoRenderer = androidx.media3.decoder.ffmpeg.FfmpegVideoRenderer(
                /* allowedJoiningTimeMs= */ 5000L,
                /* eventHandler= */ null,
                /* eventListener= */ null,
                /* maxDroppedFramesToNotify= */ 50
            )
            // Wrap DefaultRenderersFactory, prepending FFmpegVideoRenderer so ExoPlayer
            // tries it before the MediaCodec renderers.
            val wrappedFactory = androidx.media3.exoplayer.RenderersFactory { eventHandler,
                videoListener, audioListener, textOutput, metadataOutput ->
                val base = renderersFactory.createRenderers(
                    eventHandler, videoListener, audioListener, textOutput, metadataOutput)
                arrayOf(ffmpegVideoRenderer, *base)
            }
            ExoPlayer.Builder(this, wrappedFactory)
                .setMediaSourceFactory(defaultFactory)
                .setAudioAttributes(audioAttr, true)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build()
        } else {
            if (forceSoftwareVideo) {
                debugLog("[SWVideo] FFmpeg video not available — MediaCodec software fallback")
                renderersFactory.setMediaCodecSelector { mimeType, requiresSecureDecoder, requiresTunnelingDecoder ->
                    val all = androidx.media3.exoplayer.mediacodec.MediaCodecSelector.DEFAULT
                        .getDecoderInfos(mimeType, requiresSecureDecoder, requiresTunnelingDecoder)
                    if (mimeType.startsWith("video/")) {
                        val sw = all.filter { it.softwareOnly }
                        debugLog("[SWVideo] $mimeType: ${all.size} total, ${sw.size} software: ${sw.map { it.name }}")
                        sw.toMutableList()
                    } else all
                }
            }
            ExoPlayer.Builder(this, renderersFactory)
                .setMediaSourceFactory(defaultFactory)
                .setAudioAttributes(audioAttr, true)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build()
        }

        android.util.Log.d("NativePlayer", "buildPlayer: startMs=$startMs playMethod=$playMethod isHls=${url.contains(".m3u8")} sidecarSubs=${subtitleConfigs.size}")

        if (startMs > 0) {
            exo.setMediaItem(mediaItem, startMs)
            android.util.Log.d("NativePlayer", "buildPlayer setMediaItem with startMs=$startMs")
        } else {
            exo.setMediaItem(mediaItem)
            android.util.Log.d("NativePlayer", "buildPlayer setMediaItem from beginning")
        }
        exo.prepare()
        exo.playWhenReady = true
        // Use exact seeking so the decoder always renders a frame at the target position.
        // Default CLOSEST_SYNC can leave a stale frame on hardware decoders (progressive files).
        exo.setSeekParameters(SeekParameters.EXACT)

        exo.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                val stateName = when (state) {
                    Player.STATE_IDLE -> "IDLE"
                    Player.STATE_BUFFERING -> "BUFFERING"
                    Player.STATE_READY -> "READY"
                    Player.STATE_ENDED -> "ENDED"
                    else -> "UNKNOWN($state)"
                }
                android.util.Log.d("NativePlayer", "onPlaybackStateChanged: $stateName pos=${exo.currentPosition}ms dur=${exo.duration}ms")
                when (state) {
                    Player.STATE_READY -> {
                        playerView.visibility = View.VISIBLE
                        loadingSpinner.visibility = View.GONE
                        tvLoadingChannel?.visibility = View.GONE
                        tvLoadingHint?.visibility = View.GONE
                        // The play/pause button takes the place of the spinner.
                        btnPlayPause.visibility = View.VISIBLE
                        if (!tracksReported) {
                            tracksReported = true
                            reportTracks(exo)
                        }
                        // Every seek comes back here: keep a single loop of each.
                        handler.removeCallbacks(seekBarUpdateRunnable)
                        handler.removeCallbacks(progressRunnable)
                        if (!isLive) handler.post(seekBarUpdateRunnable)
                        handler.post(progressRunnable)
                    }
                    Player.STATE_ENDED -> {
                        if (tvSeekTargetMs >= 0) return // an arrow is still down: its release goes back
                        loadingSpinner.visibility = View.GONE
                        handler.removeCallbacks(progressRunnable)
                        handler.removeCallbacks(seekBarUpdateRunnable)
                        val endDur = effectiveDuration()
                        if (isTv && autoplayNext && nextEpisodeId.isNotEmpty() && tvOpenPanel == null &&
                            tvCountdown.secondsLeft(endDur, endDur) != null) {
                            startNextEpisode(finished = true)
                            return
                        }
                        sendProgressBroadcast(endDur, endDur)
                        sendEndedBroadcast()
                    }
                    Player.STATE_BUFFERING -> {
                        loadingSpinner.visibility = View.VISIBLE
                        if (!isTv) btnPlayPause.visibility = View.INVISIBLE
                    }
                    Player.STATE_IDLE -> { /* idle */ }
                }
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (!isTv) setPlayPauseIcon(isPlaying)
            }

            // Pause / play reaches the server at once instead of at the next 5 s tick.
            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                val p = player ?: return
                if (isTv) {
                    if (isFinishing) return // the last position is already sent
                    setPlayPauseIcon(playWhenReady)
                    if (controlsVisible) scheduleHideControls()
                }
                sendProgressBroadcast(p.currentPosition, effectiveDuration(), !playWhenReady)
            }

            override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
                debugLog("[AudioCrash] onPlayerError: code=${error.errorCode} msg=${error.message}")
                debugLog("[AudioCrash]   pendingIdx=$audioSwitchPendingGroupIndex pendingLang=$audioSwitchPendingLanguage selectedAudioGroupIndex=$selectedAudioGroupIndex")
                debugLog("[AudioCrash]   isAudioPlaybackError=${isAudioPlaybackError(error)}")
                var c: Throwable? = error.cause
                var depth = 0
                while (c != null) {
                    debugLog("[AudioCrash]   cause[$depth]: ${c.javaClass.name}: ${c.message}")
                    c = c.cause; depth++
                }
                // Dolby Vision video decode failure → tell Vue to restart with
                // server-side transcoding (online) or show error (offline).
                // The device's HEVC decoder can't handle DV Profile 8 NAL units.
                if (!dvFallbackMode && isDolbyVisionVideoError(error)) {
                    dvFallbackMode = true
                    val resumeMs = player?.currentPosition ?: 0L
                    debugLog("[DVFallback] DV video decode failed, notifying Vue to transcode (resumeMs=$resumeMs)")
                    stoppedSent = true // prevent the generic stopped broadcast
                    val intent = Intent(ACTION_VIDEO_ERROR)
                    intent.putExtra("reason", "dolby_vision_unsupported")
                    intent.putExtra("positionMs", resumeMs)
                    intent.setPackage(packageName)
                    sendBroadcast(intent)
                    finish()
                    return
                }

                // Hardware decoder reports NO_EXCEEDS_CAPABILITIES (e.g. HEVC Main 10
                // Level 5.1 on a device that only supports up to Level 4.1 or 8-bit).
                // Tell Vue to restart with server-side video transcoding.
                debugLog("[VideoFallback] isVideoCapabilityExceededError=${isVideoCapabilityExceededError(error)} isDolbyVision=${isDolbyVisionVideoError(error)}")
                if (!videoCapFallbackMode && isVideoCapabilityExceededError(error)) {
                    videoCapFallbackMode = true
                    val resumeMs = player?.currentPosition ?: 0L

                    // Offline files: retry with software video decoder before giving up
                    val isOffline = buildUrl.startsWith("file://") || buildUrl.startsWith("content://")
                    if (isOffline && !forceSoftwareVideo) {
                        debugLog("[VideoFallback] Offline file — retrying with software video decoder (resumeMs=$resumeMs)")
                        forceSoftwareVideo = true
                        tracksReported = false
                        player?.release()
                        player = null
                        buildPlayer(buildUrl, buildHeaders, resumeMs, buildPlayMethod, buildSubtitleTracksJson)
                        return
                    }

                    // Online or software decoder also failed → tell Vue
                    debugLog("[VideoFallback] Video codec exceeds device capabilities, notifying Vue to transcode (resumeMs=$resumeMs)")
                    stoppedSent = true
                    val intent = Intent(ACTION_VIDEO_ERROR)
                    intent.putExtra("reason", "video_codec_unsupported")
                    intent.putExtra("positionMs", resumeMs)
                    intent.setPackage(packageName)
                    sendBroadcast(intent)
                    finish()
                    return
                }

                handler.removeCallbacks(clearAudioSwitchPending)
                val pendingIdx = audioSwitchPendingGroupIndex
                val pendingLang = audioSwitchPendingLanguage
                audioSwitchPendingGroupIndex = -1
                audioSwitchPendingLanguage = ""
                when {
                    pendingIdx >= 0 -> {
                        debugLog("[AudioCrash] → branch: pendingSwitch (idx=$pendingIdx lang=$pendingLang)")
                        sendAudioErrorBroadcast(pendingIdx, pendingLang)
                    }
                    selectedAudioGroupIndex >= 0 && isAudioPlaybackError(error) -> {
                        val group = audioTrackGroups.firstOrNull { it.first == selectedAudioGroupIndex }
                        val language = group?.second?.getFormat(0)?.language ?: "und"
                        debugLog("[AudioCrash] → branch: autoSelected (selectedIdx=$selectedAudioGroupIndex lang=$language)")
                        sendAudioErrorBroadcast(selectedAudioGroupIndex, language)
                    }
                    isAudioPlaybackError(error) -> {
                        // Audio decoder crash before reportTracks (e.g. single eac3+Atmos track).
                        // Send groupIndex=-1 so Vue falls back to the default audio stream.
                        debugLog("[AudioCrash] → branch: earlyAudioError (tracks not yet reported)")
                        sendAudioErrorBroadcast(-1, "und")
                    }
                    else -> {
                        debugLog("[AudioCrash] → branch: genericError (no audio fallback)")
                        sendErrorBroadcast(error.message ?: "Playback error")
                    }
                }
            }
        })

        playerView.player = exo
        player = exo

        // Create MediaSession for system media controls (lock screen, notification, Bluetooth)
        mediaSession?.release()
        mediaSession = MediaSession.Builder(this, systemControlsPlayer(exo))
            .setId("NativePlayer_${System.currentTimeMillis()}")
            .build()

        // Remove the black background box behind subtitles; keep white text with a
        // dark outline so they remain readable on any content.
        playerView.subtitleView?.setStyle(
            androidx.media3.ui.CaptionStyleCompat(
                android.graphics.Color.WHITE,
                android.graphics.Color.TRANSPARENT,
                android.graphics.Color.TRANSPARENT,
                androidx.media3.ui.CaptionStyleCompat.EDGE_TYPE_OUTLINE,
                android.graphics.Color.BLACK,
                null
            )
        )
        // Scale glyphs, not the entire SubtitleView: scaling the view around its
        // bottom edge moves captions toward the top of the video at large sizes.
        currentSubtitleScale = intent.getFloatExtra(EXTRA_SUBTITLE_TEXT_SIZE, 1.0f)
        playerView.subtitleView?.setApplyEmbeddedFontSizes(false)
        applySubtitleTextSize(currentSubtitleScale)

        scheduleHideControls()
        setupMediaNotification()
    }

    /** The player as the notification, lock screen and headset see it: a channel cannot be seeked. */
    private fun systemControlsPlayer(exo: ExoPlayer): Player = if (!isLive) exo else object : ForwardingSimpleBasePlayer(exo) {
        override fun getState(): State {
            val state = super.getState()
            val commands = state.availableCommands.buildUpon().removeAll(
                Player.COMMAND_SEEK_BACK, Player.COMMAND_SEEK_FORWARD, Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM,
                Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_DEFAULT_POSITION,
            ).build()
            return state.buildUpon().setAvailableCommands(commands).build()
        }
    }

    private fun setupMediaNotification() {
        val exo = player ?: return

        // Create notification channel (no-op if already exists)
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(
            NotificationChannel(
                NOTIFICATION_CHANNEL_ID,
                getString(R.string.player_channel_name),
                NotificationManager.IMPORTANCE_LOW
            )
        )

        // PlayerNotificationManager shows a media notification with play/pause/seek controls
        playerNotificationManager = PlayerNotificationManager.Builder(this, NOTIFICATION_ID, NOTIFICATION_CHANNEL_ID)
            .setMediaDescriptionAdapter(object : PlayerNotificationManager.MediaDescriptionAdapter {
                override fun getCurrentContentTitle(player: Player): CharSequence =
                    tvTitle.text
                override fun createCurrentContentIntent(player: Player) = null
                override fun getCurrentContentText(player: Player): CharSequence? = null
                override fun getCurrentLargeIcon(
                    player: Player,
                    callback: PlayerNotificationManager.BitmapCallback
                ) = null
            })
            .setSmallIconResourceId(android.R.drawable.ic_media_play)
            .build()
            .also { mgr ->
                mgr.setMediaSessionToken(mediaSession!!.sessionCompatToken)
                mgr.setPlayer(systemControlsPlayer(exo))
            }
    }

    private fun applySubtitleTextSize(scale: Float) {
        // 29 of the television's 720 dp (withTvSize): the size 22 has on its usual 540.
        playerView.subtitleView?.setFixedTextSize(TypedValue.COMPLEX_UNIT_SP, (if (isTv) 29f else 22f) * scale)
        // Offline SRT sidecars use a separate bottom-anchored TextView.
        tvSrtSubtitle?.textSize = 22f * scale
    }

    /** `{"Header": "value"}` from the plugin; malformed input sends no extra header. */
    private fun parseHeaders(json: String?): Map<String, String> = try {
        val obj = JSONObject(json ?: "{}")
        obj.keys().asSequence().associateWith { obj.optString(it) }
    } catch (e: Exception) {
        emptyMap()
    }

    private fun parseSubtitleConfigs(json: String): List<MediaItem.SubtitleConfiguration> {
        return try {
            val arr = JSONArray(json)
            (0 until arr.length()).mapNotNull { i ->
                val obj = arr.getJSONObject(i)
                val url = obj.optString("url").takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                val lang = obj.optString("lang", "und")
                val label = obj.optString("label", lang)
                MediaItem.SubtitleConfiguration.Builder(android.net.Uri.parse(url))
                    .setMimeType(obj.optString("mimeType").takeIf { it.isNotEmpty() } ?: MimeTypes.TEXT_VTT)
                    .setLanguage(lang)
                    .setLabel(label)
                    .build()
            }
        } catch (e: Exception) {
            emptyList()
        }
    }

    private fun reportTracks(exo: ExoPlayer) {
        val tracks = exo.currentTracks
        val audioArr = JSONArray()
        val subtitleArr = JSONArray()

        audioTrackGroups.clear()
        subtitleTrackGroups.clear()

        for (groupIndex in 0 until tracks.groups.size) {
            val group = tracks.groups[groupIndex]
            val trackGroup = group.mediaTrackGroup
            val type = group.type
            if (type == C.TRACK_TYPE_AUDIO) {
                val obj = JSONObject()
                val format = trackGroup.getFormat(0)
                obj.put("groupIndex", groupIndex)
                obj.put("language", format.language ?: "und")
                obj.put("label", format.label ?: (format.language ?: "und"))
                obj.put("channelCount", format.channelCount)
                obj.put("codec", format.codecs ?: "")
                audioArr.put(obj)
                audioTrackGroups.add(Pair(groupIndex, trackGroup))
                if (group.isSelected) {
                    selectedAudioGroupIndex = groupIndex
                    debugLog("[AudioCrash] reportTracks: auto-selected audio groupIndex=$groupIndex lang=${format.language} codec=${format.codecs}")
                }
            } else if (type == C.TRACK_TYPE_TEXT) {
                val obj = JSONObject()
                val format = trackGroup.getFormat(0)
                obj.put("groupIndex", groupIndex)
                obj.put("language", format.language ?: "und")
                obj.put("label", format.label ?: (format.language ?: "und"))
                subtitleArr.put(obj)
                subtitleTrackGroups.add(Pair(groupIndex, trackGroup))
            }
        }

        // Show/hide buttons based on track availability
        if (audioTrackGroups.size > 1 || jellyfinAudioTracks.size > 1) btnAudio.visibility = View.VISIBLE
        if (
            subtitleTrackGroups.isNotEmpty()
            || sidecarSubtitleCount > 0
            || burnInSubtitleTracks.isNotEmpty()
            || srtCues.isNotEmpty()
        ) {
            btnSubtitle.visibility = View.VISIBLE
        }

        android.util.Log.d("NativePlayer", "[Subtitles] reportTracks: ${audioTrackGroups.size} audio, ${subtitleTrackGroups.size} subtitle")
        subtitleTrackGroups.forEach { (idx, group) ->
            val f = group.getFormat(0)
            android.util.Log.d("NativePlayer", "[Subtitles]   groupIndex=$idx lang=${f.language} label=${f.label}")
        }

        val result = JSONObject()
        result.put("audioTracks", audioArr)
        result.put("subtitleTracks", subtitleArr)

        val broadcastIntent = Intent(ACTION_TRACKS)
        broadcastIntent.putExtra("tracks", result.toString())
        broadcastIntent.setPackage(packageName)
        sendBroadcast(broadcastIntent)
    }

    private fun selectAudioTrack(groupIndex: Int) {
        val p = player ?: return
        val group = audioTrackGroups.firstOrNull { it.first == groupIndex } ?: return
        val language = group.second.getFormat(0).language ?: "und"

        // No MediaCodec or FFmpeg renderer can decode this track on this device:
        // ask Vue for a server-side audio transcode instead of letting it crash.
        val supported = p.currentTracks.groups
            .firstOrNull { it.mediaTrackGroup == group.second }
            ?.isTrackSupported(0) ?: true
        if (!supported) {
            debugLog("[AudioCrash] selectAudioTrack: groupIndex=$groupIndex codec=${group.second.getFormat(0).sampleMimeType} unsupported on this device, requesting transcode")
            sendAudioErrorBroadcast(groupIndex, language)
            return
        }

        // Mark pending — onPlayerError will check this if the decoder fails on the new track.
        // Auto-cleared after 4 s (success path); cancelled and handled immediately on error.
        debugLog("[AudioCrash] selectAudioTrack: groupIndex=$groupIndex lang=$language codec=${group.second.getFormat(0).codecs}")
        handler.removeCallbacks(clearAudioSwitchPending)
        audioSwitchPendingGroupIndex = groupIndex
        audioSwitchPendingLanguage = language
        handler.postDelayed(clearAudioSwitchPending, 4000)

        p.trackSelectionParameters = p.trackSelectionParameters
            .buildUpon()
            .setOverrideForType(TrackSelectionOverride(group.second, 0))
            .build()
        selectedAudioGroupIndex = groupIndex

        val broadcastIntent = Intent(ACTION_AUDIO_SELECTED)
        broadcastIntent.putExtra("language", language)
        broadcastIntent.putExtra("groupIndex", groupIndex)
        broadcastIntent.setPackage(packageName)
        sendBroadcast(broadcastIntent)

        // Show selected state on button when a non-default track is active
        val isDefault = audioTrackGroups.firstOrNull()?.first == groupIndex
        markInUse(btnAudio, !isDefault)
    }

    private fun selectSubtitleTrack(groupIndex: Int) {
        val p = player ?: return
        if (groupIndex < 0) {
            p.trackSelectionParameters = p.trackSelectionParameters
                .buildUpon()
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
                .build()
            selectedSubtitleGroupIndex = -1

            val broadcastIntent = Intent(ACTION_SUBTITLE_SELECTED)
            broadcastIntent.putExtra("groupIndex", -1)
            broadcastIntent.putExtra("label", "")
            broadcastIntent.setPackage(packageName)
            sendBroadcast(broadcastIntent)
            markInUse(btnSubtitle, false)
        } else {
            val group = subtitleTrackGroups.firstOrNull { it.first == groupIndex } ?: return
            p.trackSelectionParameters = p.trackSelectionParameters
                .buildUpon()
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                .setOverrideForType(TrackSelectionOverride(group.second, 0))
                .build()
            selectedSubtitleGroupIndex = groupIndex

            val format = group.second.getFormat(0)
            val label = format.label ?: (format.language ?: "und")
            android.util.Log.d("NativePlayer", "[Subtitles] selectSubtitleTrack: groupIndex=$groupIndex label=$label")
            val broadcastIntent = Intent(ACTION_SUBTITLE_SELECTED)
            broadcastIntent.putExtra("groupIndex", groupIndex)
            // Use same fallback as reportTracks so save and restore labels always match.
            broadcastIntent.putExtra("label", label)
            broadcastIntent.setPackage(packageName)
            sendBroadcast(broadcastIntent)
            markInUse(btnSubtitle, true)
        }
    }

    /** Normalize a language code to ISO 639-1 (2-letter) for comparison.
     *  Handles ISO 639-2/T ("fra"), ISO 639-2/B ("fre"), and BCP 47 ("fr"). */
    private fun normalizeLang(code: String): String {
        if (code.isBlank() || code == "und") return code
        if (code.length == 2) return code.lowercase()
        // 3-letter → 2-letter: find a Locale whose ISO 639-2 code matches
        val lower = code.lowercase()
        return java.util.Locale.getAvailableLocales()
            .firstOrNull { it.language.length == 2 && it.getISO3Language() == lower }
            ?.language?.lowercase()
            ?: lower
    }

    // ── Bottom-sheet pickers ─────────────────────────────────────────────────────
    // Custom Dialog-based bottom sheet (no Material dependency) so the picker style
    // matches the web player's PlayerBottomSheet exactly.

    private data class SheetOption(val label: String, val selected: Boolean, val onSelect: () -> Unit)

    private fun showOptionSheet(
        titleText: String,
        options: List<SheetOption>,
        footerBuilder: ((LinearLayout) -> Unit)? = null
    ) {
        val dialog = Dialog(this)
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        val view = layoutInflater.inflate(R.layout.bottom_sheet_options, null)
        dialog.setContentView(if (isTv) tvPanel(view, R.id.sheet_close) else view)

        view.findViewById<TextView>(R.id.sheet_title).text = titleText
        view.findViewById<ImageButton>(R.id.sheet_close).setOnClickListener { dialog.dismiss() }

        val container = view.findViewById<LinearLayout>(R.id.sheet_options_container)
        for (opt in options) {
            val row = layoutInflater.inflate(R.layout.item_sheet_option, container, false)
            row.findViewById<TextView>(R.id.sheet_option_label).text = opt.label
            row.findViewById<ImageView>(R.id.sheet_option_check).visibility =
                if (opt.selected) View.VISIBLE else View.INVISIBLE
            // Exposes the choice to accessibility services (TalkBack: "selected").
            row.isSelected = opt.selected
            if (isTv) {
                row.setBackgroundResource(R.drawable.bg_tv_row)
                row.findViewById<TextView>(R.id.sheet_option_label).apply {
                    textSize = 17f
                    setTextColor(getColorStateList(R.color.tv_button_text))
                }
            } else if (opt.selected) row.setBackgroundResource(R.drawable.bg_sheet_row_selected)
            row.setOnClickListener {
                opt.onSelect()
                dialog.dismiss()
            }
            container.addView(row)
        }

        val footer = view.findViewById<LinearLayout>(R.id.sheet_footer)
        if (footerBuilder != null) {
            footer.visibility = View.VISIBLE
            footerBuilder(footer)
        }

        dialog.window?.apply {
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            setGravity(android.view.Gravity.BOTTOM)
            setWindowAnimations(R.style.BottomSheetAnim)
        }
        if (isTv) showTvPanel(dialog) else dialog.show()
    }

    /** Inline subtitle-size stepper used as the subtitle sheet footer (mirrors the web). */
    private fun buildSubtitleSizeFooter(footer: LinearLayout) {
        val d = resources.displayMetrics.density
        val label = TextView(this).apply {
            text = getString(R.string.player_size)
            setTextColor(0x99FFFFFF.toInt())
            textSize = 14f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val value = TextView(this).apply {
            text = "${Math.round(currentSubtitleScale * 100)}%"
            setTextColor(Color.WHITE)
            textSize = 14f
            gravity = android.view.Gravity.CENTER
            minWidth = (52 * d).toInt()
        }
        fun stepButton(symbol: String, delta: Float): TextView = TextView(this).apply {
            text = symbol
            setTextColor(Color.WHITE)
            textSize = 20f
            gravity = android.view.Gravity.CENTER
            val size = (36 * d).toInt()
            layoutParams = LinearLayout.LayoutParams(size, size).apply { marginStart = (8 * d).toInt() }
            setBackgroundResource(if (isTv) R.drawable.bg_tv_button else R.drawable.bg_player_button)
            if (isTv) setTextColor(getColorStateList(R.color.tv_button_text))
            setOnClickListener {
                val next = (currentSubtitleScale + delta).coerceIn(0.5f, 2.0f)
                currentSubtitleScale = Math.round(next * 4) / 4f
                value.text = "${Math.round(currentSubtitleScale * 100)}%"
                val scale = currentSubtitleScale
                handler.post { applySubtitleTextSize(scale) }
                val notify = Intent(ACTION_SUBTITLE_SIZE_CHANGED)
                notify.putExtra("scale", scale)
                notify.setPackage(packageName)
                sendBroadcast(notify)
            }
        }
        footer.addView(label)
        footer.addView(stepButton("−", -0.25f))
        value.layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { marginStart = (8 * d).toInt() }
        footer.addView(value)
        footer.addView(stepButton("+", 0.25f))
    }

    private fun showAudioPicker() {
        // If ExoPlayer has multiple tracks (DirectPlay), use them directly.
        // Otherwise fall back to the Jellyfin track list and trigger a Vue-side restart.
        if (audioTrackGroups.size > 1) {
            val options = audioTrackGroups.map { (groupIndex, group) ->
                val format = group.getFormat(0)
                val label = "${format.language ?: "und"} ${if (format.channelCount > 0) "(${format.channelCount}ch)" else ""} ${if (!format.codecs.isNullOrEmpty()) "- ${format.codecs!!.uppercase()}" else ""}".trim()
                SheetOption(label, groupIndex == selectedAudioGroupIndex) { selectAudioTrack(groupIndex) }
            }
            showOptionSheet(getString(R.string.player_audio_track), options)
        } else if (jellyfinAudioTracks.isNotEmpty()) {
            // Use the Jellyfin audio index that was requested for this session.
            // Language matching is unreliable here because the transcoded stream
            // has only one ExoPlayer track whose language may not match.
            android.util.Log.d("NativePlayer", "showAudioPicker: jellyfin branch, selectedJellyfinAudioIndex=$selectedJellyfinAudioIndex")
            val options = jellyfinAudioTracks.map { (jellyfinIndex, label, _) ->
                SheetOption(label, jellyfinIndex == selectedJellyfinAudioIndex) {
                    if (jellyfinIndex == selectedJellyfinAudioIndex) return@SheetOption // would restart the stream
                    selectedJellyfinAudioIndex = jellyfinIndex
                    val broadcastIntent = Intent(ACTION_AUDIO_SWITCH_JELLYFIN)
                    broadcastIntent.putExtra("jellyfinIndex", jellyfinIndex)
                    broadcastIntent.setPackage(packageName)
                    sendBroadcast(broadcastIntent)
                }
            }
            showOptionSheet(getString(R.string.player_audio_track), options)
        }
    }

    private fun parseJellyfinAudioTracks(json: String) {
        jellyfinAudioTracks.clear()
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                jellyfinAudioTracks.add(Triple(
                    obj.getInt("index"),
                    obj.getString("label"),
                    obj.optString("language", "und")
                ))
            }
        } catch (e: Exception) {
            android.util.Log.e("NativePlayer", "parseJellyfinAudioTracks error", e)
        }
    }

    private fun parseBurnInSubtitleTracks(json: String) {
        burnInSubtitleTracks.clear()
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                burnInSubtitleTracks.add(
                    BurnInSubtitleTrack(
                        obj.getInt("index"),
                        obj.getString("label")
                    )
                )
            }
        } catch (e: Exception) {
            android.util.Log.e("NativePlayer", "parseBurnInSubtitleTracks error", e)
            burnInSubtitleTracks.clear()
        }
    }

    private fun showSubtitlePicker() {
        // SRT subtitle (offline transcoded downloads) — on/off toggle with size stepper
        if (srtCues.isNotEmpty()) {
            val options = listOf(
                SheetOption(getString(R.string.player_off), !srtEnabled) {
                    srtEnabled = false
                    tvSrtSubtitle?.visibility = View.GONE
                    markInUse(btnSubtitle, false)
                    sendSubtitleSelectedBroadcast(-1, "Off")
                },
                SheetOption(getString(R.string.player_subtitles), srtEnabled) {
                    srtEnabled = true
                    markInUse(btnSubtitle, true)
                    sendSubtitleSelectedBroadcast(0, "Subtitles")
                }
            )
            showOptionSheet(getString(R.string.player_subtitles), options) { footer -> buildSubtitleSizeFooter(footer) }
            return
        }

        val hasNoSubtitleTracks = subtitleTrackGroups.isEmpty()
            && sidecarSubtitles.isEmpty()
            && burnInSubtitleTracks.isEmpty()
        if (hasNoSubtitleTracks) return

        val options = buildList {
            addOffSubtitleOption()
            if (subtitleTrackGroups.isNotEmpty()) addNativeSubtitleOptions()
            else addSidecarSubtitleOptions()
            addBurnInSubtitleOptions()
        }
        showOptionSheet(getString(R.string.player_subtitles), options) { footer -> buildSubtitleSizeFooter(footer) }
    }

    private fun MutableList<SheetOption>.addOffSubtitleOption() {
        val isOff = selectedSubtitleGroupIndex < 0 && selectedBurnInSubtitleIndex < 0
        add(SheetOption(getString(R.string.player_off), isOff) { selectSubtitleOff() })
    }

    private fun selectSubtitleOff() {
        if (selectedBurnInSubtitleIndex >= 0) {
            selectedBurnInSubtitleIndex = -1
            sendSubtitleSelectedBroadcast(-1, "Off", -1)
            return
        }
        selectSubtitleTrack(-1)
    }

    private fun MutableList<SheetOption>.addNativeSubtitleOptions() {
        subtitleTrackGroups.forEach { (groupIndex, group) ->
            val format = group.getFormat(0)
            val label = format.label ?: (format.language ?: "und")
            add(SheetOption(label.toString(), groupIndex == selectedSubtitleGroupIndex) {
                selectNativeSubtitle(groupIndex, label.toString())
            })
        }
    }

    private fun selectNativeSubtitle(groupIndex: Int, label: String) {
        if (selectedBurnInSubtitleIndex >= 0) {
            selectedBurnInSubtitleIndex = -1
            sendSubtitleSelectedBroadcast(groupIndex, label, -1)
            return
        }
        selectSubtitleTrack(groupIndex)
    }

    private fun MutableList<SheetOption>.addSidecarSubtitleOptions() {
        sidecarSubtitles.forEachIndexed { index, subtitle ->
            add(SheetOption(subtitle.first, selectedSubtitleGroupIndex == index) {
                selectSidecarSubtitle(index, subtitle.first)
            })
        }
    }

    private fun selectSidecarSubtitle(index: Int, label: String) {
        if (selectedBurnInSubtitleIndex >= 0) {
            selectedBurnInSubtitleIndex = -1
            sendSubtitleSelectedBroadcast(index, label, -1)
            return
        }
        sendSubtitleSelectedBroadcast(index, label)
        selectedSubtitleGroupIndex = index
        markInUse(btnSubtitle, true)
    }

    private fun MutableList<SheetOption>.addBurnInSubtitleOptions() {
        burnInSubtitleTracks.forEach { subtitle ->
            add(SheetOption(subtitle.label, subtitle.index == selectedBurnInSubtitleIndex) {
                if (subtitle.index == selectedBurnInSubtitleIndex) return@SheetOption // would restart the stream
                selectedBurnInSubtitleIndex = subtitle.index
                selectedSubtitleGroupIndex = -1
                markInUse(btnSubtitle, true)
                sendSubtitleSelectedBroadcast(-1, subtitle.label, subtitle.index)
            })
        }
    }

    private fun sendSubtitleSelectedBroadcast(
        groupIndex: Int,
        label: String,
        burnInSubtitleIndex: Int? = null
    ) {
        val broadcastIntent = Intent(ACTION_SUBTITLE_SELECTED)
        broadcastIntent.putExtra("groupIndex", groupIndex)
        broadcastIntent.putExtra("label", label)
        if (burnInSubtitleIndex != null) {
            broadcastIntent.putExtra("burnInSubtitleIndex", burnInSubtitleIndex)
        }
        broadcastIntent.setPackage(packageName)
        sendBroadcast(broadcastIntent)
    }

    private fun parseQualityPresets(json: String) {
        qualityPresets.clear()
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                qualityPresets.add(Pair(obj.getInt("bitrate"), obj.getString("label")))
            }
        } catch (e: Exception) {
            android.util.Log.e("NativePlayer", "parseQualityPresets error", e)
        }
    }

    private fun showQualityPicker() {
        if (qualityPresets.isEmpty()) return
        val options = qualityPresets.map { (bitrate, label) ->
            SheetOption(label, bitrate == selectedBitrate) {
                selectedBitrate = bitrate
                // Broadcast back to Vue so it can do the actual quality switch
                val broadcastIntent = Intent(ACTION_QUALITY_SELECTED)
                broadcastIntent.putExtra("bitrate", bitrate)
                broadcastIntent.setPackage(packageName)
                sendBroadcast(broadcastIntent)
            }
        }
        showOptionSheet(getString(R.string.player_quality), options)
    }

    private fun showStreamInfoDialog() {
        if (streamInfoJson.isEmpty()) return
        try {
            val info = JSONObject(streamInfoJson)

            val dialog = Dialog(this)
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
            val view = layoutInflater.inflate(R.layout.view_stream_info, null)
            dialog.setContentView(if (isTv) tvPanel(view, R.id.info_close) else view)
            view.findViewById<ImageButton>(R.id.info_close).setOnClickListener { dialog.dismiss() }

            val badgeRow = view.findViewById<LinearLayout>(R.id.info_badge_row)
            val content = view.findViewById<LinearLayout>(R.id.info_content)

            // Play-method badge + transcode reason
            val method = info.optString("playMethod", "")
            if (method.isNotEmpty()) {
                val color = when (method) {
                    "DirectPlay" -> 0xFF43E97B.toInt()
                    "DirectStream" -> 0xFF00A4DC.toInt()
                    else -> 0xFF2F9BFF.toInt()
                }
                badgeRow.addView(makeInfoBadge(method, color))
            }
            val reason = info.optString("transcodeReason", "")
            if (reason.isNotEmpty()) {
                val d = resources.displayMetrics.density
                badgeRow.addView(TextView(this).apply {
                    text = reason
                    setTextColor(0x66FFFFFF.toInt())
                    textSize = 12f
                    layoutParams = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply { marginStart = (8 * d).toInt() }
                })
            }

            // Video
            val vCodec = info.optString("videoCodec", "")
            val vRes = info.optString("resolution", "")
            val vBitrate = info.optInt("videoBitrate", 0)
            val vDirect = info.optBoolean("isVideoDirect", true)
            val fps = info.optDouble("framerate", 0.0)
            if (vCodec.isNotEmpty() || vRes.isNotEmpty()) {
                addInfoSection(content, getString(R.string.player_video))
                if (vRes.isNotEmpty()) addInfoRow(content, getString(R.string.player_resolution), vRes)
                if (vCodec.isNotEmpty()) addInfoRow(content, getString(R.string.player_codec), "${vCodec.uppercase()} ${if (vDirect) getString(R.string.player_copy) else getString(R.string.player_transcoding)}")
                if (vBitrate > 0) addInfoRow(content, getString(R.string.player_bitrate), "${vBitrate / 1000} kbps")
                if (fps > 0) addInfoRow(content, getString(R.string.player_frame_rate), "%.1f fps".format(fps))
            }

            // Audio
            val aCodec = info.optString("audioCodec", "")
            val aChannels = info.optString("audioChannels", "")
            val aBitrate = info.optInt("audioBitrate", 0)
            val aDirect = info.optBoolean("isAudioDirect", true)
            if (aCodec.isNotEmpty() || aChannels.isNotEmpty()) {
                addInfoSection(content, getString(R.string.player_audio))
                if (aCodec.isNotEmpty()) addInfoRow(content, getString(R.string.player_codec), "${aCodec.uppercase()} ${if (aDirect) getString(R.string.player_copy) else getString(R.string.player_transcoding)}")
                if (aChannels.isNotEmpty()) addInfoRow(content, getString(R.string.player_channels), aChannels)
                if (aBitrate > 0) addInfoRow(content, getString(R.string.player_bitrate), "${aBitrate / 1000} kbps")
            }

            dialog.window?.apply {
                setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
                setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                setGravity(android.view.Gravity.BOTTOM)
                setWindowAnimations(R.style.BottomSheetAnim)
            }
            if (isTv) showTvPanel(dialog) else dialog.show()
        } catch (e: Exception) {
            android.util.Log.e("NativePlayer", "showStreamInfoDialog error", e)
        }
    }

    private fun makeInfoBadge(text: String, color: Int): TextView {
        val d = resources.displayMetrics.density
        return TextView(this).apply {
            this.text = text
            setTextColor(color)
            textSize = 12f
            typeface = ResourcesCompat.getFont(context, R.font.outfit_semibold)
            setPadding((10 * d).toInt(), (4 * d).toInt(), (10 * d).toInt(), (4 * d).toInt())
            background = GradientDrawable().apply {
                cornerRadius = 999f
                setColor((color and 0x00FFFFFF) or (0x33 shl 24))
            }
        }
    }

    private fun addInfoSection(container: LinearLayout, title: String) {
        val d = resources.displayMetrics.density
        container.addView(TextView(this).apply {
            text = title.uppercase()
            setTextColor(0x66FFFFFF.toInt())
            textSize = 11f
            letterSpacing = 0.08f
            typeface = ResourcesCompat.getFont(context, R.font.outfit_semibold)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = (14 * d).toInt(); bottomMargin = (6 * d).toInt() }
        })
    }

    private fun addInfoRow(container: LinearLayout, label: String, value: String) {
        val d = resources.displayMetrics.density
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = (5 * d).toInt() }
        }
        row.addView(TextView(this).apply {
            text = label
            setTextColor(0x80FFFFFF.toInt())
            textSize = if (isTv) 16f else 13f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        row.addView(TextView(this).apply {
            text = value
            setTextColor(Color.WHITE)
            textSize = if (isTv) 16f else 13f
            gravity = android.view.Gravity.END
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        container.addView(row)
    }

    private fun toggleControls() {
        if (controlsVisible) {
            handler.removeCallbacks(hideControlsRunnable)
            controlsOverlay.animate().alpha(0f).setDuration(300).withEndAction {
                controlsOverlay.visibility = View.GONE
            }.start()
            controlsVisible = false
        } else {
            controlsOverlay.visibility = View.VISIBLE
            controlsOverlay.animate().alpha(1f).setDuration(300).start()
            controlsVisible = true
            scheduleHideControls()
        }
    }

    override fun dispatchTouchEvent(ev: MotionEvent?): Boolean {
        if (ev != null) {
            scaleDetector.onTouchEvent(ev)
            gestureDetector.onTouchEvent(ev)
            when (ev.action) {
                MotionEvent.ACTION_MOVE -> {
                    if (isScrubbing) {
                        val deltaX = ev.x - scrubStartX
                        val dur = effectiveDuration()
                        val newPos = (scrubStartPositionMs + deltaX * SCRUB_MS_PER_PX)
                            .toLong().coerceIn(0L, dur)
                        safeSeekTo(newPos)
                        updateScrubOverlay(newPos)
                    }
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (isScrubbing) {
                        isScrubbing = false
                        hideScrubOverlay()
                        controlsOverlay.visibility = View.VISIBLE
                        controlsOverlay.alpha = 1f
                        controlsVisible = true
                        scheduleHideControls()
                    }
                }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    /** Returns true if the touch coordinates land on one of the interactive control buttons. */
    private fun isTapOnInteractiveView(x: Int, y: Int): Boolean {
        val views = listOf(btnBack, btnPlayPause, btnAudio, btnSubtitle, btnFullscreen, btnQuality, btnInfo, seekBar, btnSkipIntro, btnNextEpisode) + channelButtons.keys
        val loc = IntArray(2)
        for (v in views) {
            if (!v.isShown) continue
            v.getLocationOnScreen(loc)
            if (x >= loc[0] && x <= loc[0] + v.width && y >= loc[1] && y <= loc[1] + v.height) return true
        }
        return false
    }

    private fun showSeekFeedback(isForward: Boolean) {
        val show = if (isForward) seekFeedbackFwd else seekFeedbackBack
        val hide = if (isForward) seekFeedbackBack else seekFeedbackFwd
        hide.visibility = View.INVISIBLE
        hide.clearAnimation()
        show.alpha = 1f
        show.visibility = View.VISIBLE
        show.animate().setStartDelay(400).alpha(0f).setDuration(300).withEndAction {
            show.visibility = View.INVISIBLE
        }.start()
    }

    private fun showScrubOverlay(posMs: Long) {
        tvScrubOverlay.text = formatTime(posMs)
        tvScrubOverlay.visibility = View.VISIBLE
        showTrickplay(posMs)
    }

    private fun updateScrubOverlay(posMs: Long) {
        tvScrubOverlay.text = formatTime(posMs)
        showTrickplay(posMs)
    }

    private fun hideScrubOverlay() {
        tvScrubOverlay.visibility = View.GONE
        hideTrickplay()
    }

    private fun showSeekPreview(bar: SeekBar, progress: Int): Long {
        bar.progress = progress.coerceIn(0, bar.max)
        val positionMs = (bar.progress.toLong() * effectiveDuration()) / bar.max
        tvCurrentTime.text = formatTime(positionMs)
        if (isUserSeeking) {
            val trackWidth = bar.width - bar.paddingLeft - bar.paddingRight
            val thumbX = bar.paddingLeft + trackWidth * bar.progress.toFloat() / bar.max
            showTrickplay(positionMs, bar, thumbX)
        }
        return positionMs
    }

    /**
     * Shows the trickplay thumbnail for [positionMs]: above [anchor] centred on
     * [anchorX] (seek bar), or above the screen centre (long-press scrub).
     */
    private fun showTrickplay(positionMs: Long, anchor: View? = null, anchorX: Float = 0f) {
        val thumbs = trickplay
        if (thumbs == null && !isTv) return // on television the time alone is worth showing
        trickplayTime.text = formatTime(positionMs)
        // The long-press scrub already shows the time in large type below.
        trickplayTime.visibility = if (anchor != null) View.VISIBLE else View.GONE
        trickplayImage.visibility = if (thumbs != null) View.VISIBLE else View.GONE
        if (thumbs != null && trickplayImage.drawable == null) {
            // Reserve the image's space before the first sheet arrives.
            trickplayImage.minimumHeight = (trickplayImage.layoutParams.width * thumbs.aspectRatio).toInt()
        }
        thumbs?.load(positionMs) { trickplayImage.setImageBitmap(it) }
        trickplayPreview.visibility = View.VISIBLE
        trickplayPreview.post {
            val root = trickplayPreview.parent as View
            val margin = 8 * resources.displayMetrics.density
            val w = trickplayPreview.width
            val h = trickplayPreview.height
            if (anchor != null) {
                val rootLoc = IntArray(2).also { root.getLocationInWindow(it) }
                val barLoc = IntArray(2).also { anchor.getLocationInWindow(it) }
                val centerX = barLoc[0] - rootLoc[0] + anchorX
                trickplayPreview.translationX = (centerX - w / 2f).coerceIn(margin, root.width - w - margin)
                trickplayPreview.translationY = barLoc[1] - rootLoc[1] - h - margin
            } else {
                trickplayPreview.translationX = (root.width - w) / 2f
                trickplayPreview.translationY = root.height / 2f - tvScrubOverlay.height / 2f - h - margin
            }
        }
    }

    private fun hideTrickplay() {
        trickplay?.cancel()
        trickplayPreview.visibility = View.GONE
    }

    private fun updateSeekPreviewAt(bar: SeekBar, touchX: Float): Long {
        val trackWidth = (bar.width - bar.paddingLeft - bar.paddingRight).coerceAtLeast(1)
        val fraction = ((touchX - bar.paddingLeft) / trackWidth).coerceIn(0f, 1f)
        return showSeekPreview(bar, (fraction * bar.max).toInt())
    }

    private fun updateRelativeSeekPreview(bar: SeekBar, deltaX: Float): Long {
        val trackWidth = (bar.width - bar.paddingLeft - bar.paddingRight).coerceAtLeast(1)
        val deltaProgress = (deltaX / trackWidth * bar.max).toInt()
        return showSeekPreview(bar, seekTouchStartProgress + deltaProgress)
    }

    private fun scheduleHideControls() {
        handler.removeCallbacks(hideControlsRunnable)
        if (isTv && (tvOpenPanel != null || player?.playWhenReady != true)) return // paused: the controls stay
        handler.postDelayed(hideControlsRunnable, controlsHideDelayMs())
    }

    /**
     * 3 s by default (5 s on television), longer when the user set Android's accessibility
     * "Time to take action" (also used by the E2E suite to keep controls reachable).
     */
    private fun controlsHideDelayMs(): Long {
        val default = if (isTv) 5000 else 3000
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return default.toLong()
        val am = getSystemService(AccessibilityManager::class.java) ?: return default.toLong()
        return am.getRecommendedTimeoutMillis(
            default,
            AccessibilityManager.FLAG_CONTENT_ICONS or AccessibilityManager.FLAG_CONTENT_CONTROLS,
        ).toLong()
    }

    private fun updateTimeUI(posMs: Long, durMs: Long) {
        if (isLive) return
        tvTotalTime.text = formatTime(durMs)
        if (!isUserSeeking) {
            tvCurrentTime.text = formatTime(posMs)
            if (durMs > 0) {
                seekBar.progress = ((posMs.toDouble() / durMs) * seekBar.max).toInt()
            }
        }
    }

    private fun addChapterMarkers(durationMs: Long) {
        chapterMarkersContainer.removeAllViews()
        val thumbPaddingPx = seekBar.paddingLeft
        for (ch in chapters) {
            if (ch.startMs <= 0 || ch.startMs >= durationMs) continue
            val fraction = ch.startMs.toFloat() / durationMs
            val marker = View(this).apply {
                setBackgroundColor(0xCCFFFFFF.toInt()) // white with slight transparency
                layoutParams = FrameLayout.LayoutParams(
                    (2 * resources.displayMetrics.density).toInt(), // 2dp wide
                    (10 * resources.displayMetrics.density).toInt() // 10dp tall
                ).apply {
                    gravity = android.view.Gravity.CENTER_VERTICAL
                }
            }
            chapterMarkersContainer.addView(marker)
            // Position marker after layout
            marker.post {
                val trackWidth = seekBar.width - seekBar.paddingLeft - seekBar.paddingRight
                val x = thumbPaddingPx + (fraction * trackWidth).toInt() - marker.width / 2
                marker.translationX = x.toFloat()
            }
        }
    }

    // ── SRT subtitle rendering ──────────────────────────────────────────────────

    private fun setupSrtSubtitle(srtPath: String) {
        // Create the subtitle overlay TextView programmatically
        val root = findViewById<FrameLayout>(android.R.id.content)
            .getChildAt(0) as? android.view.ViewGroup ?: return
        tvSrtSubtitle = OutlineTextView(this).apply {
            setTextColor(android.graphics.Color.WHITE)
            outlineColor = android.graphics.Color.BLACK
            outlineWidth = 4f
            textSize = 22f * currentSubtitleScale
            gravity = android.view.Gravity.CENTER_HORIZONTAL
            setPadding(32, 8, 32, 8)
            setBackgroundColor(android.graphics.Color.TRANSPARENT)
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                android.view.Gravity.BOTTOM or android.view.Gravity.CENTER_HORIZONTAL
            ).apply {
                bottomMargin = (80 * resources.displayMetrics.density).toInt()
            }
        }
        root.addView(tvSrtSubtitle)

        if (srtPath.isBlank()) return

        // Parse the SRT file
        try {
            srtCues = parseSrt(readSubtitleText(srtPath))
            android.util.Log.d("NativePlayer", "[SRT] Parsed ${srtCues.size} cues from $srtPath")
            // Show subtitle button so user can toggle
            if (srtCues.isNotEmpty()) btnSubtitle.visibility = View.VISIBLE
        } catch (e: Exception) {
            android.util.Log.w("NativePlayer", "[SRT] Failed to parse: $e")
        }
    }

    private fun readSubtitleText(srtPath: String): String {
        val uri = android.net.Uri.parse(srtPath)
        if (uri.scheme == "content") {
            return contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                ?: throw java.io.IOException("Unable to open subtitle URI")
        }
        val filePath = if (uri.scheme == "file") uri.path else srtPath
        val file = java.io.File(filePath ?: throw java.io.IOException("Invalid subtitle path"))
        if (!file.exists()) throw java.io.IOException("Subtitle file not found")
        return file.readText()
    }

    private fun parseSrt(content: String): List<SrtCue> {
        val cues = mutableListOf<SrtCue>()
        // Split by blank lines (double newline), handling \r\n
        val blocks = content.replace("\r\n", "\n").trim().split(Regex("\n\\s*\n"))
        for (block in blocks) {
            val lines = block.trim().split("\n")
            if (lines.size < 3) continue
            // Line 1: index (skip), Line 2: timestamps, Line 3+: text
            val timeLine = lines[1]
            val match = Regex("(\\d{2}):(\\d{2}):(\\d{2})[,.]?(\\d{3})?\\s*-->\\s*(\\d{2}):(\\d{2}):(\\d{2})[,.]?(\\d{3})?")
                .find(timeLine) ?: continue
            val (h1, m1, s1, ms1, h2, m2, s2, ms2) = match.destructured
            val startMs = h1.toLong() * 3600000 + m1.toLong() * 60000 + s1.toLong() * 1000 + (ms1.toLongOrNull() ?: 0)
            val endMs = h2.toLong() * 3600000 + m2.toLong() * 60000 + s2.toLong() * 1000 + (ms2.toLongOrNull() ?: 0)
            val text = lines.drop(2).joinToString("\n")
                .replace(Regex("<[^>]+>"), "") // strip HTML tags
                .replace(Regex("\\{[^}]+\\}"), "") // strip ASS tags
                .trim()
            if (text.isNotEmpty()) cues.add(SrtCue(startMs, endMs, text))
        }
        return cues.sortedBy { it.startMs }
    }

    private fun updateSrtSubtitle(posMs: Long) {
        val tv = tvSrtSubtitle ?: return
        if (!srtEnabled || srtCues.isEmpty()) {
            tv.visibility = View.GONE
            return
        }
        val cue = srtCues.firstOrNull { posMs >= it.startMs && posMs <= it.endMs }
        if (cue != null) {
            tv.text = cue.text
            tv.visibility = View.VISIBLE
        } else {
            tv.visibility = View.GONE
        }
    }

    private fun formatTime(ms: Long): String {
        val totalSec = (ms / 1000).coerceAtLeast(0L)
        val hours = totalSec / 3600
        val minutes = (totalSec % 3600) / 60
        val seconds = totalSec % 60
        return if (hours > 0) {
            "%d:%02d:%02d".format(hours, minutes, seconds)
        } else {
            "%d:%02d".format(minutes, seconds)
        }
    }

    // ── Broadcast helpers ──────────────────────────────────────────────────────

    /** `isPaused`: the user paused (buffering while asked to play still counts as playing). */
    private fun sendProgressBroadcast(posMs: Long, durMs: Long, isPaused: Boolean = player?.playWhenReady == false) {
        android.util.Log.d("NativePlayer", "progress: posMs=$posMs durMs=$durMs paused=$isPaused")
        val intent = Intent(ACTION_PROGRESS)
        intent.putExtra("positionMs", posMs)
        intent.putExtra("durationMs", durMs)
        intent.putExtra("isPaused", isPaused)
        intent.setPackage(packageName)
        sendBroadcast(intent)
    }

    private fun sendEndedBroadcast() {
        sendBroadcast(Intent(ACTION_ENDED).also { it.setPackage(packageName) })
    }

    private fun sendAudioErrorBroadcast(groupIndex: Int, language: String) {
        val intent = Intent(ACTION_AUDIO_ERROR)
        intent.putExtra("groupIndex", groupIndex)
        intent.putExtra("language", language)
        intent.setPackage(packageName)
        sendBroadcast(intent)
    }

    /** Log to both logcat and Vue (via broadcast) for in-app log viewer. */
    private fun debugLog(msg: String) {
        android.util.Log.d("NativePlayer", msg)
        val intent = Intent(ACTION_DEBUG_LOG)
        intent.putExtra("message", msg)
        intent.setPackage(packageName)
        sendBroadcast(intent)
    }

    /** Returns true when the error is a Dolby Vision video decode failure (e.g. DV Profile 8
     *  on a device without DV support — the HEVC base layer can still be decoded). */
    private fun isDolbyVisionVideoError(error: androidx.media3.common.PlaybackException): Boolean {
        val msg = buildString {
            append(error.message ?: "")
            var c: Throwable? = error.cause
            while (c != null) { append(' ').append(c.message ?: ""); c = c.cause }
        }
        return (msg.contains("VideoRenderer", ignoreCase = true) ||
                msg.contains("VideoDecoder", ignoreCase = true) ||
                msg.contains("MediaCodecVideoRenderer", ignoreCase = true) ||
                msg.contains("MediaCodecVideoDecoder", ignoreCase = true)) &&
               (msg.contains("dolby-vision", ignoreCase = true) ||
                msg.contains("dolby_vision", ignoreCase = true) ||
                msg.contains("dvhe", ignoreCase = true))
    }

    /** Returns true when the hardware video decoder rejects the stream because the
     *  codec profile/level exceeds its capabilities (NO_EXCEEDS_CAPABILITIES). */
    private fun isVideoCapabilityExceededError(error: androidx.media3.common.PlaybackException): Boolean {
        val msg = buildString {
            append(error.message ?: "")
            var c: Throwable? = error.cause
            while (c != null) { append(' ').append(c.message ?: ""); c = c.cause }
        }
        return (msg.contains("VideoRenderer", ignoreCase = true) ||
                msg.contains("VideoDecoder", ignoreCase = true) ||
                msg.contains("MediaCodecVideoRenderer", ignoreCase = true)) &&
               msg.contains("NO_EXCEEDS_CAPABILITIES", ignoreCase = true)
    }

    /** Returns true when the error is identifiable as an audio renderer/sink failure. */
    private fun isAudioPlaybackError(error: androidx.media3.common.PlaybackException): Boolean {
        // Definitive audio-track error codes
        if (error.errorCode == androidx.media3.common.PlaybackException.ERROR_CODE_AUDIO_TRACK_INIT_FAILED ||
            error.errorCode == androidx.media3.common.PlaybackException.ERROR_CODE_AUDIO_TRACK_WRITE_FAILED ||
            error.errorCode == androidx.media3.common.PlaybackException.ERROR_CODE_AUDIO_TRACK_OFFLOAD_INIT_FAILED) {
            return true
        }
        // Walk the cause chain looking for audio renderer class/message fingerprints
        val msg = buildString {
            append(error.message ?: "")
            var c: Throwable? = error.cause
            while (c != null) { append(' ').append(c.message ?: ""); c = c.cause }
        }
        return msg.contains("AudioRenderer", ignoreCase = true) ||
               msg.contains("AudioSink", ignoreCase = true) ||
               msg.contains("AudioTrack", ignoreCase = true)
    }

    fun sendStoppedBroadcast() {
        if (stoppedSent) return
        stoppedSent = true
        val p = player
        val intent = Intent(ACTION_STOPPED)
        if (p != null) {
            intent.putExtra("positionMs", p.currentPosition)
            intent.putExtra("durationMs", effectiveDuration())
        }
        intent.setPackage(packageName)
        sendBroadcast(intent)
    }

    private fun sendNextEpisodeBroadcast() {
        val intent = Intent(ACTION_NEXT_EPISODE)
        intent.putExtra("nextEpisodeId", nextEpisodeId)
        intent.setPackage(packageName)
        sendBroadcast(intent)
    }

    private fun sendErrorBroadcast(message: String) {
        val intent = Intent(ACTION_ERROR)
        intent.putExtra("message", message)
        intent.setPackage(packageName)
        sendBroadcast(intent)
    }

    // ── Television ─────────────────────────────────────────────────────────────
    // The remote is read here, before Android moves the focus: hidden controls have no
    // focus to move, and the rows of the controls are simpler to walk than to search.

    private val isTv by lazy { isTelevision() }
    private var autoplayNext = true
    private val tvCountdown by lazy { NextEpisodeCountdown(creditsStartMs) }
    private val tvButtons: LinearLayout by lazy { findViewById(R.id.tv_buttons) }
    private val tvStateIcon: ImageView by lazy { findViewById(R.id.tv_state_icon) }
    private var tvSeekTargetMs = -1L // -1: no arrow is down
    private var tvArrowHeld = false
    private var tvOpenPanel: Dialog? = null
    private val hideTvSeekPreview = Runnable { hideTrickplay() }
    private val hideTvStateIcon = Runnable { tvStateIcon.visibility = View.GONE }

    private fun setupTvControls() {
        controlsVisible = false // the video starts alone, the remote brings the controls
        if (cancelledNextId == nextEpisodeId) tvCountdown.cancel()
        btnPlayPause.setOnClickListener { toggleTvPlayback() }
        findViewById<View>(R.id.btn_next_in_row).apply {
            visibility = if (nextEpisodeId.isNotEmpty()) View.VISIBLE else View.GONE
            setOnClickListener { startNextEpisode(finished = false) }
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val step = if (canChangeChannel) channelStep(event.keyCode, arrows = isTv && !controlsVisible) else 0
        if (step == 0) return (isTv && handleTvKey(event)) || super.dispatchKeyEvent(event)
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) changeChannel(step)
        return true
    }

    /** True when the key is used here. Back goes through the back dispatcher. */
    private fun handleTvKey(event: KeyEvent): Boolean {
        val down = event.action == KeyEvent.ACTION_DOWN
        val inButtons = controlsVisible && tvButtons.hasFocus()
        val dpad = event.keyCode == KeyEvent.KEYCODE_DPAD_LEFT || event.keyCode == KeyEvent.KEYCODE_DPAD_RIGHT
        val forward = event.keyCode == KeyEvent.KEYCODE_DPAD_RIGHT || event.keyCode == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD
        when (event.keyCode) {
            KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT,
            KeyEvent.KEYCODE_MEDIA_REWIND, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> when {
                !down -> endTvSeek()
                inButtons && dpad -> moveInTvButtons(if (forward) 1 else -1)
                else -> tvSeek(forward, event.repeatCount)
            }
            KeyEvent.KEYCODE_DPAD_UP -> if (down && event.repeatCount == 0) when {
                !controlsVisible -> showTvControls()
                inButtons && !isLive -> seekBar.requestFocus()
                seekBar.isFocused -> tvPrompt()?.requestFocus() ?: hideTvControls()
                else -> hideTvControls()
            }
            KeyEvent.KEYCODE_DPAD_DOWN -> if (down && event.repeatCount == 0) when {
                !controlsVisible -> showTvControls()
                seekBar.isFocused -> btnPlayPause.requestFocus()
                !inButtons -> tvFirstControl.requestFocus()
            }
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> {
                if (inButtons || tvPrompt()?.isFocused == true) return false // a normal click
                if (down && event.repeatCount == 0) toggleTvPlayback()
            }
            else -> return false
        }
        if (controlsVisible) scheduleHideControls()
        return true
    }

    private fun moveInTvButtons(step: Int) {
        val buttons = (0 until tvButtons.childCount).map(tvButtons::getChildAt).filter { it.isShown }
        buttons.getOrNull(buttons.indexOfFirst { it.isFocused } + step)?.requestFocus()
    }

    private val tvFirstControl: View get() = if (isLive) btnPlayPause else seekBar

    private fun showTvControls() {
        controlsOverlay.visibility = View.VISIBLE
        controlsOverlay.animate().alpha(1f).setDuration(150).start()
        controlsVisible = true
        tvFirstControl.requestFocus()
    }

    private fun hideTvControls() {
        handler.removeCallbacks(hideControlsRunnable)
        hideControlsRunnable.run()
    }

    /** Skip intro or next episode, whichever is on screen. */
    private fun tvPrompt(): View? = listOf(btnSkipIntro, btnNextEpisode).firstOrNull { it.isShown }

    /** Back closes the next episode card, then the controls; false: leave the player. */
    private fun closeTvLayer(): Boolean {
        if (btnNextEpisode.isShown) {
            tvCountdown.cancel()
            cancelledNextId = nextEpisodeId
            btnNextEpisode.visibility = View.GONE
        } else if (controlsVisible) hideTvControls()
        else return false
        return true
    }

    private fun toggleTvPlayback() {
        val p = player ?: return
        p.playWhenReady = !p.playWhenReady
        if (controlsVisible) return
        tvStateIcon.setImageResource(if (p.playWhenReady) R.drawable.ic_play else R.drawable.ic_pause)
        tvStateIcon.visibility = View.VISIBLE
        handler.removeCallbacks(hideTvStateIcon)
        handler.postDelayed(hideTvStateIcon, 800)
    }

    /** 10 s at once; held, the target runs ahead and playback joins it when the arrow is released. */
    private fun tvSeek(forward: Boolean, repeat: Int) {
        val dur = effectiveDuration()
        val p = player ?: return
        if (dur <= 0L) return
        val from = if (tvSeekTargetMs >= 0) tvSeekTargetMs else p.currentPosition
        val step = if (repeat == 0) 10_000L else heldSeekStepMs(repeat, dur)
        // Never past the last 5 seconds: holding the arrow must not end the video.
        tvSeekTargetMs = (from + if (forward) step else -step).coerceIn(0L, maxOf(from, dur - 5_000L))
        tvArrowHeld = repeat > 0
        if (!tvArrowHeld) jumpTo(tvSeekTargetMs)
        isUserSeeking = true
        handler.removeCallbacks(hideTvSeekPreview)
        showSeekPreview(seekBar, (tvSeekTargetMs.toDouble() / dur * seekBar.max).toInt())
    }

    private fun endTvSeek() {
        if (tvSeekTargetMs < 0) return
        if (tvArrowHeld || player?.playbackState == Player.STATE_ENDED) jumpTo(tvSeekTargetMs)
        tvSeekTargetMs = -1L
        isUserSeeking = false
        handler.postDelayed(hideTvSeekPreview, 900)
    }

    private fun jumpTo(positionMs: Long) {
        safeSeekTo(positionMs)
        tvCountdown.restart()
    }

    /** True when the next episode has started. */
    private fun updateTvCountdown(positionMs: Long): Boolean {
        if (isUserSeeking || tvOpenPanel != null) return false
        val left = tvCountdown.secondsLeft(positionMs, effectiveDuration())
        btnNextEpisode.visibility = if (left != null) View.VISIBLE else View.GONE
        if (left == null) return false
        if (!autoplayNext) return false
        btnNextEpisode.text = getString(R.string.player_next_episode_in, left)
        if (left > 0) return false
        startNextEpisode(finished = true)
        return true
    }

    private fun startNextEpisode(finished: Boolean) {
        if (isFinishing) return
        if (isTv) effectiveDuration().let { sendProgressBroadcast(if (finished) it else player?.currentPosition ?: 0L, it) }
        sendNextEpisodeBroadcast()
        finish()
    }

    /** A sheet of the touch player as the content of a right-hand panel. */
    private fun tvPanel(sheet: View, closeButton: Int): View {
        sheet.background = null
        sheet.findViewById<View>(R.id.sheet_handle).visibility = View.GONE
        sheet.findViewById<View>(closeButton).visibility = View.GONE
        val d = resources.displayMetrics.density
        return ScrollView(this).apply {
            setBackgroundColor(0xF2111318.toInt())
            setPadding((12 * d).toInt(), (32 * d).toInt(), (28 * d).toInt(), (27 * d).toInt())
            clipToPadding = false
            addView(sheet)
        }
    }

    private fun showTvPanel(dialog: Dialog) {
        dialog.window?.apply {
            setLayout((360 * resources.displayMetrics.density).toInt(), ViewGroup.LayoutParams.MATCH_PARENT)
            setGravity(Gravity.END)
            setWindowAnimations(0)
            clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
        }
        val options = dialog.findViewById<ViewGroup>(R.id.sheet_options_container)
        // Left closes, except between the - and + of the subtitle size.
        dialog.setOnKeyListener { _, key, event ->
            val leaves = key == KeyEvent.KEYCODE_DPAD_LEFT && (options == null || options.hasFocus())
            if (leaves && event.action == KeyEvent.ACTION_DOWN) dialog.dismiss()
            leaves
        }
        handler.removeCallbacks(hideControlsRunnable)
        // The panel hides the next episode card: the countdown waits, then starts again.
        tvOpenPanel = dialog
        dialog.setOnDismissListener {
            tvOpenPanel = null
            tvCountdown.restart()
            scheduleHideControls()
        }
        dialog.show()
        options?.let { rows -> (0 until rows.childCount).map(rows::getChildAt).firstOrNull { it.isSelected }?.requestFocus() }
    }

    /** The touch player tints the button of a track in use; on television the panel shows it. */
    private fun markInUse(button: View, inUse: Boolean) {
        if (isTv) return
        button.setBackgroundResource(if (inUse) R.drawable.bg_player_button_selected else R.drawable.bg_player_button)
    }

    private fun setPlayPauseIcon(playing: Boolean) {
        val icon = if (playing) R.drawable.ic_pause else R.drawable.ic_play
        val button = btnPlayPause
        if (button is Button) {
            button.setCompoundDrawablesRelativeWithIntrinsicBounds(icon, 0, 0, 0)
            button.setText(if (playing) R.string.player_pause else R.string.player_play)
        } else (button as ImageButton).setImageResource(icon)
    }

    // ── Lifecycle ──────────────────────────────────────────────────────────────

    override fun onPause() {
        super.onPause()
        player?.pause()
    }

    /** Out of sight, a channel would keep one of the server's few tuners busy: it closes. */
    override fun onStop() {
        super.onStop()
        if (isLive && !isChangingConfigurations) finish()
    }

    override fun onResume() {
        super.onResume()
        if (!startPaused) {
            player?.play()
            return
        }
        // Paused only now, while it still loads: Android sends the headset's play key to the session that
        // last asked to play. Opened on pause, this one would leave the key to the music player.
        startPaused = false
        player?.pause()
        setPlayPauseIcon(false)
    }

    override fun onDestroy() {
        super.onDestroy()
        openCount--
        trickplay?.release()
        tvOpenPanel?.dismiss()
        sendStoppedBroadcast()
        handler.removeCallbacksAndMessages(null)
        audioSwitchPendingGroupIndex = -1
        unregisterReceiver(commandReceiver)
        playerNotificationManager?.setPlayer(null)
        playerNotificationManager = null
        mediaSession?.release()
        mediaSession = null
        player?.release()
        player = null
    }
}

/**
 * TextView that draws white text with a black outline, matching ExoPlayer's
 * CaptionStyleCompat.EDGE_TYPE_OUTLINE appearance for consistent subtitles.
 */
private class OutlineTextView(context: android.content.Context) : android.widget.TextView(context) {
    var outlineColor: Int = android.graphics.Color.BLACK
    var outlineWidth: Float = 4f

    override fun onDraw(canvas: android.graphics.Canvas) {
        val textColor = currentTextColor
        // Draw outline (stroke)
        paint.style = android.graphics.Paint.Style.STROKE
        paint.strokeWidth = outlineWidth
        paint.strokeJoin = android.graphics.Paint.Join.ROUND
        setTextColor(outlineColor)
        super.onDraw(canvas)
        // Draw fill
        paint.style = android.graphics.Paint.Style.FILL
        paint.strokeWidth = 0f
        setTextColor(textColor)
        super.onDraw(canvas)
    }
}
