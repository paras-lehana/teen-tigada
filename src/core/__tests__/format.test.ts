/**
 * Tests for format.ts: display numbers.
 *
 * Responsibility: rounding, Indian rupee grouping, and percentages with a dash for a non-number.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { formatInr, formatPercent, roundTo } from '../format.js';

describe('format', () => {
  it.each([
    [2.345, 1, 2.3],
    [2.35, 1, 2.4],
    [1234.5678, 2, 1234.57],
    [0, 3, 0],
  ])('rounds %d to %d decimals as %d', (value, decimals, expected) =>
    expect(roundTo(value, decimals)).toBe(expected),
  );

  it.each([
    [0, '₹0'],
    [1500, '₹1,500'],
    [150000, '₹1,50,000'],
    [12345678, '₹1,23,45,678'],
    [1499.6, '₹1,500'],
    [-2500, '-₹2,500'],
  ])('writes %d rupees as %s', (amount, text) => expect(formatInr(amount)).toBe(text));

  it.each([
    [0.456, undefined, '46%'],
    [0.456, 1, '45.6%'],
    [1, undefined, '100%'],
    [0, undefined, '0%'],
    [Number.NaN, undefined, '–'],
    [Number.POSITIVE_INFINITY, 2, '–'],
  ])('writes the share %d (%s decimals) as %s', (share, decimals, text) =>
    expect(formatPercent(share, decimals)).toBe(text),
  );
});
