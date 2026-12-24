/**
 * Whether the session's media server answers at all, as seen by its requests
 * (not sign-in attempts, nor the other addresses a client tries).
 * The offline detection subscribes: a request that gets no answer (refused,
 * unreachable, DNS failure, dropped) starts its check; any HTTP answer, errors
 * included, means the server is there.
 */
export interface ReachabilityListener {
  noAnswer(baseUrl: string): void;
  answered(): void;
}

let listener: ReachabilityListener | null = null;

export function onServerReachability(next: ReachabilityListener): void {
  listener = next;
}

let isBlocked: () => boolean = () => false;

/** `when` says whether requests to the session's server are cut (the « force offline mode » setting). */
export function blockServerRequests(when: () => boolean): void {
  isBlocked = when;
}

export function isServerBlocked(): boolean {
  return isBlocked();
}

/** Every request to the session's server goes through this first. */
export function assertServerAllowed(): void {
  if (isBlocked()) throw new Error('Offline mode is forced: no request is sent to the server');
}

/** The session's server answered (any HTTP status). */
export function reportAnswered(): void {
  listener?.answered();
}

/** The session's server, at baseUrl, gave no answer at all. */
export function reportNoAnswer(baseUrl: string): void {
  listener?.noAnswer(baseUrl);
}

/**
 * fetch() that tells the listener whether the server answered. `cancel` is the
 * caller's own signal when init.signal also carries a timeout (a timeout is
 * no answer).
 */
export async function watchedFetch(
  baseUrl: string, input: string, init: RequestInit = {}, cancel: AbortSignal | undefined = init.signal ?? undefined,
): Promise<Response> {
  assertServerAllowed();
  try {
    const response = await fetch(input, init);
    listener?.answered();
    return response;
  } catch (error) {
    // The caller's own cancel is not the server's silence.
    if (!cancel?.aborted) listener?.noAnswer(baseUrl);
    throw error;
  }
}
