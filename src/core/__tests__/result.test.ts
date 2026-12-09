/**
 * Tests for result.ts: the ok/err constructors, mapResult and unwrapOr.
 *
 * Responsibility: ok and err tag the outcome, mapResult transforms only a success, unwrapOr falls
 * back only on a failure. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { appError } from '../errors.js';
import { err, mapResult, ok, unwrapOr } from '../result.js';

const failed = err(appError('NOT_FOUND'));
const double = (n: number): number => n * 2;

describe('result helpers', () => {
  it('tag the outcome', () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err('x')).toEqual({ ok: false, error: 'x' });
  });

  it.each([
    ['maps a success', mapResult(ok(2), double), ok(4)],
    ['passes a failure through untouched', mapResult(failed, double), failed],
  ])('mapResult %s', (_name, actual, expected) => expect(actual).toEqual(expected));

  it.each([
    ['the value of a success', unwrapOr(ok(3), 0), 3],
    ['the fallback for a failure', unwrapOr(failed, 0), 0],
  ])('unwrapOr returns %s', (_name, actual, expected) => expect(actual).toBe(expected));
});
