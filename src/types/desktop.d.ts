export {};

declare global {
  interface DesktopMediaDownloadRequest {
    readonly estimatedSize?: number;
    readonly headers?: Record<string, string>;
    readonly operationId: string;
    readonly relativePath: string;
    readonly url: string;
  }

  interface DesktopMediaProgress {
    readonly loaded: number;
    readonly operationId: string;
    readonly percentage: number;
    readonly total: number;
  }

  type DesktopUpdateErrorCode = "check_failed" | "download_failed" | "install_failed" | "cancelled" | "unsupported";

  type DesktopUpdateResult<T> = { ok: true; value: T } | { ok: false; code: DesktopUpdateErrorCode };

  /** In-app updates, see electron/update.cjs. */
  interface DesktopUpdateRuntime {
    info(): Promise<{ enabled: boolean; version: string; canAutoUpdate: boolean }>;
    check(): Promise<DesktopUpdateResult<{ version: string; size: number } | null>>;
    download(): Promise<DesktopUpdateResult<null>>;
    cancel(): Promise<void>;
    install(): Promise<DesktopUpdateResult<null>>;
    openRelease(): Promise<void>;
    /** Returns the unsubscribe function. */
    onProgress(callback: (progress: { transferred: number; total: number }) => void): () => void;
  }

  interface DesktopRuntime {
    cancelMediaDownload(operationId: string): Promise<boolean>;
    deleteMedia(relativePath: string): Promise<void>;
    downloadMedia(request: DesktopMediaDownloadRequest): Promise<{ size: number }>;
    getMediaUrl(relativePath: string): string;
    readonly isDesktop: true;
    readonly platform: "linux" | "win32";
    statMedia(relativePath: string): Promise<{ exists: boolean; size: number }>;
    subscribeMediaDownloadProgress(
      operationId: string,
      callback: (progress: DesktopMediaProgress) => void,
    ): number;
    unsubscribeMediaDownloadProgress(subscriptionId: number): void;
    readonly update: DesktopUpdateRuntime;
    readonly version: string;
  }

  interface Window {
    readonly desktopRuntime?: DesktopRuntime;
  }
}
