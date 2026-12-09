/**
 * Tests for result.ts: the ok/err constructors.
 *
 * Responsibility: ok and err tag the outcome. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { err, ok } from '../result.js';

describe('result helpers', () => {
  it('tag the outcome', () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err('x')).toEqual({ ok: false, error: 'x' });
  });
});
