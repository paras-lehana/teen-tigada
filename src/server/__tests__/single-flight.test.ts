/**
 * Single flight: one load per key while it runs, a fresh load once it settled, and keys apart.
 */
import { describe, expect, it } from 'vitest';
import { createSingleFlight } from '../genai/single-flight.js';

describe('createSingleFlight', () => {
  it('shares one running load per key and frees the key when it settles', async () => {
    const once = createSingleFlight<number>();
    let loads = 0;
    const load = (): Promise<number> => {
      loads += 1;
      return Promise.resolve(loads);
    };
    expect(await Promise.all([once('k', load), once('k', load), once('other', load)])).toEqual([
      1, 1, 2,
    ]);
    expect(await once('k', load)).toBe(3);
  });

  it('frees the key after a failed load too', async () => {
    const once = createSingleFlight<number>();
    await expect(once('k', () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(await once('k', () => Promise.resolve(7))).toBe(7);
  });
});
