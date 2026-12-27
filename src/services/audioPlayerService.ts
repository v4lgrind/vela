import { i18n } from '@/i18n';
import { Capacitor } from '@capacitor/core';
import { watch } from 'vue';
import {
  registerAudioController,
  useAudioPlayerStore,
  type AudioController,
  type AudioTrack,
  type RepeatMode,
} from '../store/audio-player-store';
import { useSessionStore } from '../store/session-store';
import { useOfflineStore } from '../store/offline-store';
import { usePreferencesStore } from '../store/preferences-store';
import { downloadService } from './downloadService';
import type { DownloadedMedia } from './offlineDatabase';
import { NativeAudioEngine } from './audio/nativeAudioEngine';
import { positionLeftAt } from './audio/position';
import { CastAudioEngine } from './audio/castAudioEngine';
import { CastAudio } from '@/plugins/CastAudioPlugin';
import { NativeAudio } from '@/plugins/NativeAudioPlugin';
import { AirPlay } from '@/plugins/AirPlayPlugin';
import { useToast } from '@/composables/useToast';
import { WebAudioEngine } from './audio/webAudioEngine';
import type { AudioEngine, EngineState, QueueItem } from './audio/types';
import { autoLibraryConfig } from '@/utils/autoLibraryConfig';
import { playableAudioContainers, playsHlsNatively } from '@/utils/browserSupport';
import { debugLog } from '@/utils/debugLog';
import { logger } from '@/utils/logger';
import { isServerBlocked } from '@/domain';
import type { MediaBackend, PlaybackReporter, Track } from '@/domain';
import { needsServerDetails, trackToAudioTrack, withServerDetails } from '@/utils/audioTrack';
import { freshTracks, LIBRARY_SHUFFLE_REFILL_AT } from '@/utils/audioQueue';
import type { MusicTarget } from '@/utils/musicActions';
import { loadRadio, RADIO_BATCH } from '@/utils/radio';
import { sleepShouldPause } from '@/utils/sleepTimer';
import type { SleepTimerRequest } from '@/utils/sleepTimer';

const isNative = Capacitor.isNativePlatform();
const REPORT_INTERVAL_MS = 10_000;
const DEFAULT_MUSIC_BITRATE = 140_000_000;
const LIBRARY_SHUFFLE_BATCH = 300;
const ARTWORK_SIZE = { width: 512, height: 512 };
/** Containers (and container|codec pairs) each output plays without a transcode. */
const ALL_CONTAINERS = ['opus', 'webm|opus', 'mp3', 'aac', 'm4a|aac', 'm4a|alac', 'm4b|aac', 'flac', 'webma', 'webm|webma', 'wav', 'ogg'];
const DEVICE_CONTAINERS = isNative ? ALL_CONTAINERS : playableAudioContainers(ALL_CONTAINERS);
const CAST_CONTAINERS = ['opus', 'webm|opus', 'mp3', 'aac', 'm4a|aac', 'm4b|aac', 'flac', 'webma', 'webm|webma', 'wav', 'ogg'];

/** Failed tracks in a row before the player stops skipping. */
const MAX_SKIPPED_ERRORS = 3;

/**
 * Bridges the audio store and the playback engine: resolves stream / local
 * URLs, mirrors engine state into the store and reports playback to the server.
 */
class AudioPlayerService implements AudioController {
  private engine!: AudioEngine;
  /** Engine for the device itself (native, or <audio> on the web preview) */
  private localEngine!: AudioEngine;
  private castEngine: CastAudioEngine | null = null;
  private audioStore!: ReturnType<typeof useAudioPlayerStore>;
  private session!: ReturnType<typeof useSessionStore>;
  private offlineStore!: ReturnType<typeof useOfflineStore>;
  private preferencesStore!: ReturnType<typeof usePreferencesStore>;
  private initialized = false;
  private reporter: PlaybackReporter | null = null;
  private reportedTrackId = '';
  private reportedToServer = false;
  /** The local copy being played, if any: its progress is saved on the device. */
  private reportedDownload: DownloadedMedia | undefined;
  /** Favorite set on the reported track during its playback (see `noteFavorite`). */
  private favoriteSet: boolean | null = null;
  private lastPosition = 0;
  /** Tracks that failed in a row: past MAX_SKIPPED_ERRORS the queue stops instead of racing through. */
  private failedInARow = 0;
  private lastDuration = 0;
  private reportInterval: ReturnType<typeof setInterval> | null = null;
  private ops: Promise<unknown> = Promise.resolve();
  private refilling = false;

  init() {
    if (this.initialized) return;
    this.initialized = true;

    this.audioStore = useAudioPlayerStore();
    this.session = useSessionStore();
    this.offlineStore = useOfflineStore();
    this.preferencesStore = usePreferencesStore();

    const nativeEngine = isNative ? new NativeAudioEngine() : null;
    nativeEngine?.onSleepTimerFired(() => { this.audioStore.sleepTimer = null; });
    this.localEngine = nativeEngine ?? new WebAudioEngine();
    this.engine = this.localEngine;
    this.bindEngine(this.localEngine);
    if (isNative) {
      this.setupCasting();
      this.setupAirPlay();
      this.setupAndroidAuto();
      this.setupLoudnessLeveling();
    }
    registerAudioController(this);
    this.restoreFromEngine();
    void this.backfillQueueDetails();
    this.setupLibraryShuffleRefill();
  }

  /** Queues saved before tracks carried their cover / artists get them from the server once. */
  private async backfillQueueDetails() {
    const store = this.audioStore;
    const missing = [...new Set([...store.queue, ...store.unshuffledQueue].filter(needsServerDetails).map((t) => t.id))];
    const backend = this.backend();
    if (!missing.length || !backend || !this.offlineStore.isFullyOnline) return;
    try {
      const items = new Map((await backend.catalog.items(missing)).map((item) => [item.id, item]));
      const complete = (track: AudioTrack) => withServerDetails(track, items.get(track.id));
      store.queue = store.queue.map(complete);
      store.unshuffledQueue = store.unshuffledQueue.map(complete);
    } catch (e) {
      logger.warn('[AudioPlayer] Could not complete the saved queue', e);
    }
  }

  // --- Library shuffle: more random picks before the queue runs out ---

  private setupLibraryShuffleRefill() {
    watch(
      () => [this.audioStore.libraryShuffle, this.audioStore.radioSeed, this.audioStore.currentIndex, this.audioStore.queue.length] as const,
      ([libraryShuffle, radioSeed, index, length]) => {
        if (index < 0 || length - 1 - index > LIBRARY_SHUFFLE_REFILL_AT) return;
        if (libraryShuffle) this.refillLibraryShuffle(libraryShuffle);
        else if (radioSeed) this.refillRadio(radioSeed);
      },
    );
  }

  /** Replaces the queue with a radio from a track, album or artist. */
  async startRadio(target: MusicTarget) {
    const backend = this.backend();
    if (!backend) return;
    try {
      const seed = target.kind === 'track' ? await backend.catalog.item(target.id) : undefined;
      const tracks = await loadRadio(backend.music, target, seed?.kind === 'track' ? seed as Track : undefined);
      this.audioStore.playRadio(target.id, tracks);
    } catch (e) {
      logger.warn('[AudioPlayer] Radio failed', e);
      useToast().showError(i18n.global.t('audio.radioFailed'));
    }
  }

  /** More of the radio, mixed from the playing track. */
  private async refillRadio(seedId: string) {
    const current = this.audioStore.currentTrack;
    if (this.refilling || !current) return;
    this.refilling = true;
    try {
      const mix = await this.backend()?.music.radio(current.id, RADIO_BATCH) ?? [];
      const picks = mix.map((track) => trackToAudioTrack(track));
      if (this.audioStore.radioSeed === seedId && picks.length) this.audioStore.addToQueue(freshTracks(this.audioStore.queue, picks));
    } catch (e) {
      logger.error('[AudioPlayer] Radio refill failed', e);
    } finally {
      this.refilling = false;
    }
  }

  private async refillLibraryShuffle(libraryId: string) {
    if (this.refilling) return;
    this.refilling = true;
    try {
      const random = await this.backend()?.music.randomTracks(libraryId, LIBRARY_SHUFFLE_BATCH) ?? [];
      const picks = random.map((track) => trackToAudioTrack(track));
      // The user may have started something else meanwhile.
      if (this.audioStore.libraryShuffle === libraryId) this.audioStore.addToQueue(freshTracks(this.audioStore.queue, picks));
    } catch (e) {
      logger.error('[AudioPlayer] Library shuffle refill failed', e);
    } finally {
      this.refilling = false;
    }
  }

  /** Only the active engine's events reach the store. */
  private bindEngine(engine: AudioEngine) {
    engine.onState((s) => { if (this.engine === engine) this.onEngineState(s); });
    engine.onError((message, network) => { if (this.engine === engine) this.onEngineError(message, network); });
  }

  // --- Casting: while a Cast session is up, the queue plays on the device ---

  openCastDialog() {
    CastAudio.showDialog().catch((e) => logger.error('[AudioPlayer] Cast dialog failed', e));
  }

  private setupCasting() {
    const castEngine = new CastAudioEngine();
    this.castEngine = castEngine;
    this.bindEngine(castEngine);
    CastAudio.getAvailability()
      .then(({ available }) => { this.audioStore.castAvailable = available; })
      .catch(() => {});
    CastAudio.addListener('availabilityChange', ({ available }) => { this.audioStore.castAvailable = available; });
    CastAudio.addListener('sessionStarted', ({ deviceName }) => this.startCasting(castEngine, deviceName));
    CastAudio.addListener('sessionEnded', () => this.stopCasting());
  }

  private startCasting(castEngine: CastAudioEngine, deviceName: string) {
    const store = this.audioStore;
    store.castDevice = deviceName || 'Cast device';
    this.enqueue(async () => {
      this.localEngine.pause();
      this.engine = castEngine;
      castEngine.setRepeatMode(store.repeatMode);
      if (!store.currentTrack) return;
      await this.loadQueue(store.queue, store.currentIndex, { position: store.currentTime, autoplay: store.isPlaying });
    });
  }

  // --- Android Auto: the car browses the library natively and may start a queue ---

  /** MusicService applies each track's gain; it only needs to know whether to. */
  private setupLoudnessLeveling() {
    watch(
      () => this.preferencesStore.loudnessLeveling,
      (enabled) => NativeAudio.setLoudnessLeveling({ enabled }).catch((e) => logger.error('[AudioPlayer] setLoudnessLeveling failed', e)),
      { immediate: true },
    );
  }

  private setupAndroidAuto() {
    // The car can start the music service without the app: it needs its own credentials
    // (Jellyfin or Plex), cleared when signed out.
    watch(
      () => JSON.stringify(autoLibraryConfig({
        active: this.session.active,
        token: this.session.token,
        androidAuto: this.session.backend?.capabilities.androidAuto ?? false,
        maxBitrate: this.preferencesStore.musicMaxBitrate,
      })),
      (config) => {
        NativeAudio.setLibraryConfig(JSON.parse(config)).catch((e) => logger.error('[AudioPlayer] setLibraryConfig failed', e));
      },
      { immediate: true },
    );
    NativeAudio.addListener('externalQueue', () => {
      if (this.engine !== this.localEngine) return;
      this.audioStore.shuffle = false;
      // The car's library shuffle is topped up by MusicService itself.
      this.audioStore.libraryShuffle = null;
      this.audioStore.radioSeed = null;
      this.restoreFromEngine().then(() => {
        this.audioStore.unshuffledQueue = this.audioStore.queue;
      });
    });
  }

  // --- AirPlay: the native player keeps playing, its output goes to the receiver ---

  private setupAirPlay() {
    const store = this.audioStore;
    AirPlay.isSupported()
      .then(({ supported }) => { store.airplaySupported = supported; })
      .catch(() => {});
    AirPlay.getState()
      .then(({ connected, deviceName }) => { store.airplayDevice = connected ? deviceName ?? 'AirPlay' : null; })
      .catch(() => {});
    AirPlay.addListener('log', ({ message }) => debugLog(`[AirPlay] ${message}`, 'kotlin'));
    AirPlay.addListener('stateChange', ({ state, deviceName, error }) => {
      store.airplayDevice = state === 'connecting' || state === 'connected' ? deviceName ?? 'AirPlay' : null;
      if (state === 'error') {
        logger.error('[AudioPlayer] AirPlay error:', error);
        useToast().showError(`AirPlay: ${error ?? i18n.global.t('airplay.connectionLost')}`);
      }
    });
  }

  /** Back on the device, paused where the cast left off. */
  private stopCasting() {
    const store = this.audioStore;
    store.castDevice = null;
    this.enqueue(async () => {
      this.engine = this.localEngine;
      store.isPlaying = false;
      if (!store.currentTrack) return;
      await this.loadQueue(store.queue, store.currentIndex, { position: store.currentTime, autoplay: false });
    });
  }

  // --- AudioController (store intents) ---
  // Engine calls run one after another: inserts resolve URLs asynchronously
  // and must land before a following move/remove addresses their indexes.

  setQueue(tracks: AudioTrack[], startIndex: number) {
    this.enqueue(() => this.loadQueue(tracks, startIndex, { autoplay: true }));
  }

  insert(index: number, tracks: AudioTrack[]) {
    this.enqueue(async () => this.engine.insert(index, await this.toQueueItems(tracks)));
  }

  replaceAroundCurrent(before: AudioTrack[], after: AudioTrack[]) {
    this.enqueue(async () => {
      const [b, a] = await Promise.all([this.toQueueItems(before), this.toQueueItems(after)]);
      await this.engine.replaceAroundCurrent(b, a);
    });
  }

  remove(index: number) { this.enqueue(() => this.engine.remove(index)); }
  move(from: number, to: number) { this.enqueue(() => this.engine.move(from, to)); }
  setRepeatMode(mode: RepeatMode) { this.enqueue(() => this.engine.setRepeatMode(mode)); }
  play() { this.enqueue(() => this.engine.play()); }
  pause() { this.enqueue(() => this.engine.pause()); }
  seek(seconds: number) { this.enqueue(() => this.engine.seek(seconds)); }
  skipTo(index: number) { this.enqueue(() => this.engine.skipTo(index)); }
  next() { this.enqueue(() => this.engine.next()); }
  previous() { this.enqueue(() => this.engine.previous()); }
  setVolume(volume: number) { this.enqueue(() => this.engine.setVolume(volume)); }
  setSleepTimer(request: SleepTimerRequest | null) { this.enqueue(() => this.engine.setSleepTimer(request)); }

  stop() {
    this.enqueue(() => this.engine.stop());
    this.endReporting();
  }

  private enqueue(op: () => unknown) {
    this.ops = this.ops
      .then(op)
      .catch((e) => logger.error('[AudioPlayer] Engine command failed', e));
  }

  // --- Engine → store ---

  private onEngineState(s: EngineState) {
    // Ignore events from a queue the store has already replaced.
    if (this.audioStore.queue[s.index]?.id !== s.trackId) return;
    if (s.ended) {
      this.audioStore.stop();
      return;
    }
    if (s.isPlaying && s.position > 0) this.failedInARow = 0;
    this.audioStore.applySnapshot({
      index: s.index,
      isPlaying: s.isPlaying,
      currentTime: s.position,
      duration: s.duration,
    });
    this.checkSleepTimer();
    if (s.trackId !== this.reportedTrackId) {
      this.lastPosition = positionLeftAt(this.reportedTrackId, this.lastPosition, s);
      this.onTrackChanged(s.trackId);
    }
    this.lastPosition = s.position;
    this.audioStore.resumePosition = s.position;
    this.lastDuration = s.duration;
  }

  /** Cast / web: the engine can't pause on its own, so the timer runs here on its state reports. */
  private checkSleepTimer() {
    const store = this.audioStore;
    if (!store.sleepTimer || this.engine.ownsSleepTimer) return;
    if (!sleepShouldPause(store.sleepTimer, { now: Date.now(), queue: store.queue, currentIndex: store.currentIndex })) return;
    store.sleepTimer = null;
    if (store.isPlaying) store.togglePlayPause();
  }

  private onEngineError(message: string, network = false) {
    logger.error('[AudioPlayer] Playback error:', message);
    if (!network && this.offlineStore.isFullyOnline) {
      // A bad file is skipped; when every track fails (signed out, server gone) stop
      // instead of trying the whole queue, which also froze the app.
      this.failedInARow += 1;
      if (this.failedInARow >= MAX_SKIPPED_ERRORS) {
        this.failedInARow = 0;
        if (this.audioStore.isPlaying) this.audioStore.togglePlayPause();
        useToast().showError(i18n.global.t('audio.tracksFailing'));
        return;
      }
      if (this.audioStore.hasNext) this.audioStore.next();
      return;
    }
    // Offline, every streamed track would fail in turn: only a downloaded one can play.
    const { queue, currentIndex } = this.audioStore;
    const nextLocal = queue.findIndex((track, i) => i > currentIndex && this.offlineStore.isItemDownloaded(track.id));
    if (nextLocal >= 0) {
      this.audioStore.jumpTo(nextLocal);
      return;
    }
    if (this.audioStore.isPlaying) this.audioStore.togglePlayPause();
    useToast().showError(i18n.global.t('audio.offlineNoNext'));
  }

  /**
   * Resync with a queue the native service kept playing while the WebView was
   * gone; otherwise reload the persisted queue, paused where it was left.
   */
  private async restoreFromEngine() {
    try {
      const restored = await this.engine.restore();
      if (!restored) {
        this.resumePersistedQueue();
        return;
      }
      const { tracks, state } = restored;
      this.audioStore.restoreQueue(tracks, {
        index: state.index,
        isPlaying: state.isPlaying,
        currentTime: state.position,
        duration: state.duration,
      });
    } catch (e) {
      logger.error('[AudioPlayer] Restore failed', e);
    }
  }

  private resumePersistedQueue() {
    const store = this.audioStore;
    if (!store.currentTrack) return;
    store.isMiniPlayerVisible = true;
    store.isPlaying = false;
    store.currentTime = store.resumePosition;
    store.duration = store.currentTrack.duration;
    this.enqueue(async () => {
      await this.loadQueue(store.queue, store.currentIndex, { position: store.resumePosition, autoplay: false });
      this.engine.setVolume(store.volume / 100);
      this.engine.setRepeatMode(store.repeatMode);
    });
  }

  // --- URLs ---

  private async loadQueue(tracks: AudioTrack[], startIndex: number, opts: { position?: number; autoplay: boolean }) {
    await this.engine.setQueue(await this.toQueueItems(tracks), startIndex, opts);
  }

  private toQueueItems(tracks: AudioTrack[]): Promise<QueueItem[]> {
    return Promise.all(tracks.map((t) => this.toQueueItem(t)));
  }

  private async toQueueItem(track: AudioTrack): Promise<QueueItem> {
    return {
      track,
      url: await this.resolveUrl(track.id, track.streamRef),
      artworkUrl: track.artwork ? this.backend()?.imageUrl(track.artwork, ARTWORK_SIZE) ?? '' : '',
    };
  }

  private async resolveUrl(itemId: string, streamRef?: string): Promise<string> {
    // A Cast device fetches from the server itself; local files are out of reach.
    const download = this.offlineStore.getDownload(itemId);
    if (download && this.engine !== this.castEngine) {
      const local = isNative
        ? await downloadService.getNativeFileUri(download)
        : await downloadService.getLocalFile(download);
      if (local) return local;
      logger.error('[AudioPlayer] Fichier local introuvable', itemId);
    }
    return this.buildStreamUrl(itemId, streamRef);
  }

  private backend(): MediaBackend | null {
    return this.session.backend;
  }

  private buildStreamUrl(itemId: string, streamRef?: string): string {
    const backend = this.backend();
    if (!backend || isServerBlocked()) return '';
    return backend.music.streamUrl(itemId, {
      maxBitrate: this.preferencesStore.musicMaxBitrate || DEFAULT_MUSIC_BITRATE,
      // Cast devices can't decode ALAC, so it gets transcoded for them.
      directContainers: this.engine === this.castEngine ? CAST_CONTAINERS : DEVICE_CONTAINERS,
      // ExoPlayer picks the extractor from the URL, so it can't follow a
      // redirect to an HLS playlist; ask for a progressive transcode instead.
      // Same for a browser whose <audio> cannot open a playlist (Firefox).
      transcode: isNative || !playsHlsNatively()
        ? { container: 'mp3', codec: 'mp3', protocol: 'http' }
        : { container: 'ts', codec: 'aac', protocol: 'hls' },
    }, streamRef);
  }

  // --- Playback reporting ---

  /**
   * Jellyfin (seen on 10.11.3) writes back the favorite flag it had when the
   * track started on every progress and stopped report, undoing a like made
   * meanwhile. The choice is sent again after each of those reports.
   */
  noteFavorite(trackId: string, favorite: boolean) {
    if (trackId === this.reportedTrackId && this.reportedToServer) this.favoriteSet = favorite;
  }

  private reapplyFavorite(trackId: string, favorite: boolean | null) {
    if (favorite === null) return Promise.resolve();
    return this.backend()?.userData.setFavorite?.(trackId, favorite) ?? Promise.resolve();
  }

  private onTrackChanged(trackId: string) {
    this.endReporting();
    this.favoriteSet = null;
    this.reportedTrackId = trackId;
    this.reportedDownload = this.offlineStore.getDownload(trackId);
    this.reportedToServer = !this.reportedDownload;
    if (this.reportedToServer) this.reportPlaybackStart(trackId);
    this.reportInterval = setInterval(() => this.reportProgress(), REPORT_INTERVAL_MS);
  }

  private endReporting() {
    if (this.reportInterval) {
      clearInterval(this.reportInterval);
      this.reportInterval = null;
    }
    if (this.reportedTrackId && this.reportedToServer) {
      this.reportPlaybackStopped(this.reportedTrackId, this.lastPosition);
    }
    this.reportedTrackId = '';
  }

  private reportProgress() {
    if (this.reportedToServer) this.reportPlaybackProgress();
    else this.saveOfflineProgress();
  }

  private async saveOfflineProgress() {
    if (!this.lastDuration || !this.reportedDownload) return;
    const ratio = this.lastPosition / this.lastDuration;
    await this.offlineStore.saveProgress(this.reportedDownload, {
      position: this.lastPosition,
      duration: this.lastDuration,
      percentage: ratio * 100,
      completed: ratio > 0.9,
    });
  }

  private progress(positionSeconds: number) {
    return {
      positionMs: Math.floor(positionSeconds * 1000),
      isPaused: !this.audioStore.isPlaying,
      isMuted: this.audioStore.volume === 0,
      volume: Math.round(this.audioStore.volume * 100),
    };
  }

  private report(what: string, call: (reporter: PlaybackReporter) => Promise<void>) {
    if (!this.reporter) return;
    call(this.reporter).catch((e) => logger.error(`[AudioPlayer] report ${what} error`, e));
  }

  private reportPlaybackStart(itemId: string) {
    this.reporter = this.backend()?.music.reporter(itemId) ?? null;
    this.report('start', (r) => r.start(this.progress(0)));
  }

  private reportPlaybackProgress() {
    const id = this.reportedTrackId;
    this.report('progress', async (r) => {
      await r.progress(this.progress(this.lastPosition));
      if (this.reportedTrackId === id) await this.reapplyFavorite(id, this.favoriteSet);
    });
  }

  private reportPlaybackStopped(itemId: string, positionSeconds: number) {
    const favorite = this.favoriteSet;
    this.favoriteSet = null;
    this.report('stopped', async (r) => {
      await r.stop(this.progress(positionSeconds));
      await this.reapplyFavorite(itemId, favorite);
    });
  }
}

export const audioPlayerService = new AudioPlayerService();
