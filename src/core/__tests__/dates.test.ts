/**
 * Tests for dates.ts: calendar arithmetic and zoned clock reads without a clock.
 *
 * Responsibility: date arithmetic across month, year and leap-day ends, the past-date rule,
 * two-digit padding, and the date and clock an instant shows in India and elsewhere. Instants are
 * pinned with Date.UTC, never read from a clock. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import {
  INDIA_TIME_ZONE,
  PAST_DATE_MESSAGE,
  addDaysIso,
  isPastDate,
  localDate,
  twoDigits,
  zonedParts,
} from '../dates.js';

describe('addDaysIso', () => {
  it.each([
    ['2026-11-19', 1, '2026-11-20'],
    ['2026-11-30', 1, '2026-12-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2026-11-19', 0, '2026-11-19'],
  ])('%s plus %d day(s) is %s', (date, days, expected) =>
    expect(addDaysIso(date, days)).toBe(expected),
  );

  it('throws for a string that is not a date', () => {
    expect(() => addDaysIso('not-a-date', 1)).toThrow(RangeError);
  });
});

describe('isPastDate', () => {
  it.each([
    ['2026-12-08', '2026-12-09', true],
    ['2025-12-31', '2026-01-01', true],
    ['2026-12-09', '2026-12-09', false],
    ['2026-12-10', '2026-12-09', false],
    ['2027-01-01', '2026-12-31', false],
  ])('%s before %s is %s', (date, today, expected) =>
    expect(isPastDate(date, today)).toBe(expected),
  );

  it('has one plain message for a past date', () => {
    expect(PAST_DATE_MESSAGE).toBe('Pick today or a later date.');
  });
});

describe('twoDigits', () => {
  it.each([
    [0, '00'],
    [7, '07'],
    [12, '12'],
    [123, '123'],
  ])('pads %i as %s', (n, expected) => expect(twoDigits(n)).toBe(expected));
});

describe('zoned dates and clock times', () => {
  // 18 Nov 2026, 18:42 UTC: already the 19th in India, still the 18th in Los Angeles.
  const at = Date.UTC(2026, 10, 18, 18, 42);

  it.each([
    [INDIA_TIME_ZONE, '2026-11-19', '00:12'],
    ['America/Los_Angeles', '2026-11-18', '10:42'],
    ['UTC', '2026-11-18', '18:42'],
  ])('%s shows %s at %s (the second read reuses the formatter)', (zone, date, clock) => {
    expect(zonedParts(at, zone)).toEqual({ date, clock });
    expect(localDate(at, zone)).toBe(date);
  });

  it('writes midnight as 00:00, never 24:00, and refuses an unknown zone', () => {
    expect(zonedParts(Date.UTC(2026, 10, 18, 18, 30), INDIA_TIME_ZONE).clock).toBe('00:00');
    expect(() => localDate(at, 'Mars/Olympus')).toThrow(RangeError);
  });
});
