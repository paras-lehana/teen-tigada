/**
 * Single flight: concurrent requests for one key share one in-flight load.
 *
 * Responsibility: when several people submit the same text at once (a demo, a shared sample), make
 * one model call and hand every caller its result. Boundary: a key is free again as soon as its
 * load settles; caching the result is the caller's job.
 */

/** Runs `load` for `key` unless a load for it is already running, whose promise is shared. */
export type SingleFlight<V> = (key: string, load: () => Promise<V>) => Promise<V>;

/**
 * A single-flight runner.
 * @example
 * const once = createSingleFlight<number>();
 * await Promise.all([once('a', load), once('a', load)]); // `load` ran once
 */
export function createSingleFlight<V>(): SingleFlight<V> {
  const running = new Map<string, Promise<V>>();
  return (key, load) => {
    const inFlight = running.get(key);
    if (inFlight !== undefined) return inFlight;
    const shared = load().finally(() => running.delete(key));
    running.set(key, shared);
    return shared;
  };
}
