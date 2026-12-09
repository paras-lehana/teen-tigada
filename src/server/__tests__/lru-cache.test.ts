/**
 * The LRU cache: hit, expiry by the injected clock, and eviction of the least recently used.
 */
import { describe, expect, it } from 'vitest';
import { createLruCache } from '../genai/lru-cache.js';
import { fakeClock } from './helpers.js';

describe('createLruCache', () => {
  it('returns a value until its time-to-live passes', () => {
    const clock = fakeClock();
    const cache = createLruCache<number>({ maxEntries: 2, ttlMs: 100, now: clock.now });
    cache.set('a', 1);
    expect(cache.get('a')).toBe(1);
    clock.advance(100);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('evicts the least recently used entry when full', () => {
    const cache = createLruCache<number>({ maxEntries: 2, ttlMs: 1_000, now: fakeClock().now });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a');
    cache.set('c', 3);
    expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([1, undefined, 3]);
  });
});
