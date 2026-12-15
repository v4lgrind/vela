export interface LatestOnly {
  /** Resolves with the value, or `undefined` when a newer call (or `cancel`) came in meanwhile. */
  <T>(promise: Promise<T>): Promise<T | undefined>;
  cancel(): void;
}

/** Keeps only the newest of overlapping requests (fast tab switching: a late answer must not win). */
export function latestOnly(): LatestOnly {
  let current = 0;
  const run = async <T>(promise: Promise<T>): Promise<T | undefined> => {
    const id = ++current;
    const value = await promise;
    return id === current ? value : undefined;
  };
  return Object.assign(run, { cancel: () => { current++; } });
}
