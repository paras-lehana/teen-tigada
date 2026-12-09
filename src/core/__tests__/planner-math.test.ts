/**
 * Tests for the event-type tables and the planner arithmetic.
 *
 * Responsibility: every profile is well formed (weights sum to 1, contingency at least 5%, a task
 * for every funded line, a template day that fits the outdoor hours), the quiet hours read the same
 * as minutes, clock text and 12-hour words, the largest-remainder split
 * adds up to the rupee for many totals, and the schedule layout stays in its window.
 * Boundary: pure; expected values come from the tables.
 */
import { describe, expect, it } from 'vitest';
import { MINUTES_PER_HOUR, minutesOfDay } from '../schemas/common.js';
import { BUDGET_CATEGORIES, EVENT_TYPES } from '../schemas/planner.js';
import { EVENT_PROFILES } from '../planner/event-types.js';
import {
  MAX_EVENT_MINUTES,
  MIN_CONTINGENCY_SHARE,
  QUIET_FROM_12H,
  QUIET_FROM_CLOCK,
  QUIET_HOURS_END,
  QUIET_HOURS_START,
  QUIET_UNTIL_12H,
  QUIET_UNTIL_CLOCK,
  allowedWindow,
  amountsByCategory,
  budgetTotal,
  daysLeft,
  eventStart,
  foodFloorTotal,
  layoutSchedule,
  minContingency,
  splitByWeights,
  zeroAmounts,
} from '../planner/plan-math.js';

describe.each(EVENT_TYPES)('the %s profile', (eventType) => {
  const profile = EVENT_PROFILES[eventType];

  it('has weights that sum to 1 with at least 5% contingency', () => {
    const sum = BUDGET_CATEGORIES.reduce((s, c) => s + profile.weights[c], 0);
    expect(sum).toBeCloseTo(1, 9);
    expect(profile.weights.contingency).toBeGreaterThanOrEqual(MIN_CONTINGENCY_SHARE);
  });

  it('has a template task for every funded budget line', () => {
    const covered = new Set(profile.tasks.map((t) => t.category));
    for (const c of BUDGET_CATEGORIES)
      if (profile.weights[c] > 0) expect(covered.has(c)).toBe(true);
  });

  it('has a template day that ends by 22:00 from its usual start', () => {
    const end = minutesOfDay(profile.usualStart) + profile.durationMinutes;
    expect(end).toBeLessThanOrEqual(QUIET_HOURS_START);
    expect(profile.durationMinutes).toBe(profile.blocks.reduce((s, b) => s + b.minutes, 0));
  });
});

describe('the quiet hours', () => {
  it('quote the same times as clock text and as 12-hour words', () => {
    expect([QUIET_FROM_CLOCK, QUIET_UNTIL_CLOCK].map(minutesOfDay)).toEqual([
      QUIET_HOURS_START,
      QUIET_HOURS_END,
    ]);
    const hours = [QUIET_FROM_12H, QUIET_UNTIL_12H].map((words) => {
      const [hour = '', half = ''] = words.split(' ');
      return (Number(hour) % 12) + (half === 'PM' ? 12 : 0);
    });
    expect(hours.map((h) => h * MINUTES_PER_HOUR)).toEqual([QUIET_HOURS_START, QUIET_HOURS_END]);
  });
});

describe('daysLeft and minimums', () => {
  it.each([
    ['2026-12-09', '2026-12-09', 0],
    ['2026-12-09', '2026-12-25', 16],
    ['2026-12-30', '2027-01-02', 3],
    ['2026-12-10', '2026-12-09', 0],
  ])('from %s to %s is %i days', (today, date, expected) => {
    expect(daysLeft(today, date)).toBe(expected);
  });

  it('rounds the contingency minimum up and multiplies the food floor', () => {
    expect(minContingency(25_010)).toBe(Math.ceil(25_010 * MIN_CONTINGENCY_SHARE));
    const floor = EVENT_PROFILES.office_party.foodFloorPerGuest;
    expect(foodFloorTotal({ eventType: 'office_party', guests: 7 })).toBe(floor * 7);
  });

  it('uses the given start time, else the usual one', () => {
    expect(eventStart({ eventType: 'meetup', startTime: '09:15' })).toBe('09:15');
    expect(eventStart({ eventType: 'meetup' })).toBe(EVENT_PROFILES.meetup.usualStart);
  });

  it('adds repeated lines per category', () => {
    const lines = [
      { category: 'food', amount: 300, note: 'Lunch' },
      { category: 'food', amount: 200, note: 'Tea' },
      { category: 'venue', amount: 50, note: 'Hall' },
    ] as const;
    expect(amountsByCategory(lines)).toEqual({ ...zeroAmounts(), food: 500, venue: 50 });
    expect(budgetTotal(lines)).toBe(550);
  });
});

describe('splitByWeights', () => {
  it.each(EVENT_TYPES)('adds up exactly for many totals (%s weights)', (eventType) => {
    const weights = EVENT_PROFILES[eventType].weights;
    for (const total of [1_000, 1_001, 9_999, 12_345, 77_777, 1_000_003, 9_999_999]) {
      const amounts = splitByWeights(total, weights);
      const sum = BUDGET_CATEGORIES.reduce((s, c) => s + amounts[c], 0);
      expect(sum).toBe(total);
      for (const c of BUDGET_CATEGORIES) {
        expect(Number.isInteger(amounts[c])).toBe(true);
        expect(Math.abs(amounts[c] - total * weights[c])).toBeLessThan(1);
      }
    }
  });

  it('gives leftover rupees to the largest fractions, earlier line on a tie', () => {
    const amounts = splitByWeights(10, { ...zeroAmounts(), venue: 1, food: 1, decor: 1 });
    expect([amounts.venue, amounts.food, amounts.decor]).toEqual([4, 3, 3]);
  });

  it('puts everything in contingency when no line has weight', () => {
    expect(splitByWeights(5_000, zeroAmounts())).toEqual({ ...zeroAmounts(), contingency: 5_000 });
  });
});

describe('layoutSchedule', () => {
  const blocks = EVENT_PROFILES.college_fest.blocks;

  it('lays the template back to back from the start, unchanged when it fits', () => {
    const items = layoutSchedule(blocks, '10:00', 'indoor');
    expect(items[0]?.start).toBe('10:00');
    items.forEach((item, i) => {
      expect(minutesOfDay(item.end) - minutesOfDay(item.start)).toBe(blocks[i]?.minutes);
      if (i > 0) expect(item.start).toBe(items[i - 1]?.end);
    });
  });

  it('moves an outdoor day earlier so it ends by 22:00, and later so it starts at 06:00', () => {
    const late = layoutSchedule(blocks, '20:00', 'outdoor');
    expect(late.at(-1)?.end).toBe('22:00');
    const early = layoutSchedule(blocks, '03:00', 'outdoor');
    expect(minutesOfDay(early[0]?.start ?? '')).toBe(QUIET_HOURS_END);
    expect(allowedWindow('indoor')).toEqual({ start: 0, end: 1439 });
  });

  it('scales a day longer than 14 hours down, keeping every block', () => {
    const long = Array.from({ length: 16 }, (_, i) => ({
      title: `B${i}`,
      minutes: 300,
      owner: 'X',
    }));
    const items = layoutSchedule(long, '00:00', 'indoor');
    const span = minutesOfDay(items.at(-1)?.end ?? '') - minutesOfDay(items[0]?.start ?? '');
    expect(span).toBe(MAX_EVENT_MINUTES);
    for (const item of items) expect(item.end > item.start).toBe(true);
  });
});
