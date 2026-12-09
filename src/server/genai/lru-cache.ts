/**
 * A small in-memory LRU cache with a time-to-live per entry.
 *
 * Responsibility: keep the most recently used answers up to a fixed count and drop expired ones
 * on read. Boundary: per process, values kept as given; the clock is injected so expiry is
 * testable.
 */

export interface LruCache<V> {
  get(key: string): V | undefined;
  set(key: string, value: V): void;
  readonly size: number;
}

/**
 * An LRU cache. A `Map` iterates in insertion order, so re-inserting on read keeps the least
 * recently used entry first, which is the one evicted when the cache is full.
 * @example
 * const cache = createLruCache<string>({ maxEntries: 200, ttlMs: 1_800_000, now: Date.now });
 */
export function createLruCache<V>(options: {
  readonly maxEntries: number;
  readonly ttlMs: number;
  readonly now: () => number;
}): LruCache<V> {
  const { maxEntries, ttlMs, now } = options;
  const entries = new Map<string, { readonly value: V; readonly expiresAt: number }>();
  return {
    get(key) {
      const entry = entries.get(key);
      entries.delete(key);
      if (entry === undefined || entry.expiresAt <= now()) return undefined;
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: now() + ttlMs });
      for (const oldest of entries.keys()) {
        if (entries.size <= maxEntries) break;
        entries.delete(oldest);
      }
    },
    get size() {
      return entries.size;
    },
  };
}
