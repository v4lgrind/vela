import { ref, type Ref } from 'vue';
import { isServerBlocked, onServerReachability } from '@/domain';
import { logger } from '@/utils/logger';

/** A slow server that still answers within this time stays online. */
const PROBE_TIMEOUT_MS = 10_000;
const RETRY_MS = 30_000;

/**
 * Offline Detection Service
 *
 * Follows the device's network connectivity (airplane mode, no connection),
 * and the server's: the app goes offline too when the server does not answer
 * at all. The server is never pinged while it answers: only a request that got
 * no answer starts a check, and only a second request that also gets none (in
 * PROBE_TIMEOUT_MS) marks it unreachable. Slow or flaky answers used to flip
 * the app into offline mode while the network was fine.
 */
class OfflineDetectionService {
  private static instance: OfflineDetectionService;

  public isOnline: Ref<boolean> = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);

  /** False once the server stopped answering; checked again every RETRY_MS. */
  public isServerReachable: Ref<boolean> = ref(true);

  private eventListenersSetup = false;
  private checking: Promise<void> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastBaseUrl = '';
  /** Answers counted so far: a check that fails after a new answer is stale. */
  private answers = 0;

  private constructor() {
    try {
      this.setupEventListeners();
      onServerReachability({ noAnswer: (baseUrl) => void this.serverNoAnswer(baseUrl), answered: () => this.serverAnswered() });
    } catch (error) {
      logger.error('[OfflineDetection] Failed to setup event listeners:', error);
    }
  }

  public static getInstance(): OfflineDetectionService {
    if (!OfflineDetectionService.instance) {
      OfflineDetectionService.instance = new OfflineDetectionService();
    }
    return OfflineDetectionService.instance;
  }

  /**
   * Stop the service
   */
  public destroy(): void {
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
  }

  /**
   * Setup browser online/offline event listeners
   */
  private setupEventListeners(): void {
    if (typeof window === 'undefined' || this.eventListenersSetup) return;
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
    this.eventListenersSetup = true;
  }

  /**
   * Handle browser online event
   */
  private handleOnline = (): void => {
    logger.log('[OfflineDetection] Browser is online');
    this.isOnline.value = true;
    if (!this.isServerReachable.value && this.lastBaseUrl) void this.serverNoAnswer(this.lastBaseUrl);
  };

  /**
   * Handle browser offline event
   */
  private handleOffline = (): void => {
    logger.log('[OfflineDetection] Browser is offline');
    this.isOnline.value = false;
  };

  /**
   * Re-read the device connectivity right now
   */
  public async checkNow(): Promise<boolean> {
    this.isOnline.value = navigator.onLine;
    return this.isOnline.value;
  }

  /** A server request got no answer: check the server once more before going offline. */
  public serverNoAnswer(baseUrl: string): Promise<void> {
    this.lastBaseUrl = baseUrl;
    if (!this.isOnline.value) return Promise.resolve();
    this.checking ??= this.checkServer(baseUrl).finally(() => { this.checking = null; });
    return this.checking;
  }

  /** The server answered a request. */
  public serverAnswered(): void {
    this.answers += 1;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (!this.isServerReachable.value) logger.log('[OfflineDetection] Server answers again');
    this.isServerReachable.value = true;
  }

  private async checkServer(baseUrl: string): Promise<void> {
    // Forced offline mode: the server is not even pinged; the check waits for its end.
    if (isServerBlocked()) {
      this.checkLater(baseUrl);
      return;
    }
    const answersBefore = this.answers;
    try {
      await fetch(baseUrl, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
      this.serverAnswered();
    } catch {
      // An answer to another request meanwhile settles it: the server is there.
      if (!this.isOnline.value || this.answers !== answersBefore) return;
      if (this.isServerReachable.value) logger.log('[OfflineDetection] Server does not answer');
      this.isServerReachable.value = false;
      this.checkLater(baseUrl);
    }
  }

  private checkLater(baseUrl: string): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => void this.serverNoAnswer(baseUrl), RETRY_MS);
  }

  /**
   * Whether the device has a network connection and the server answers
   */
  public get isFullyOnline(): boolean {
    return this.isOnline.value && this.isServerReachable.value;
  }
}

// Export singleton instance
export const offlineDetection = OfflineDetectionService.getInstance();
