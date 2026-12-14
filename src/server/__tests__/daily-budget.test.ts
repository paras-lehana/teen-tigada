/**
 * The daily budget guard: counts per model, early exhaustion, and the reset at midnight Pacific
 * (Google's quota day), not midnight UTC or India.
 */
import { describe, expect, it } from 'vitest';
import { createDailyBudget } from '../genai/daily-budget.js';
import { HOUR_MS, fakeClock } from './helpers.js';

describe('createDailyBudget', () => {
  it('allows exactly the daily limit per model, counted separately', () => {
    const budget = createDailyBudget({ dailyLimit: 2, now: fakeClock().now });
    budget.spend('a');
    expect(budget.available('a')).toBe(true);
    budget.spend('a');
    expect([budget.available('a'), budget.available('b')]).toEqual([false, true]);
  });

  it('marks a model spent at once when its daily quota is gone', () => {
    const budget = createDailyBudget({ dailyLimit: 100, now: fakeClock().now });
    budget.exhaust('a');
    expect(budget.available('a')).toBe(false);
  });

  it('never caps a paid model by count, but still honours its quota answer', () => {
    const budget = createDailyBudget({
      dailyLimit: 1,
      now: fakeClock().now,
      uncapped: new Set(['paid']),
    });
    budget.spend('paid');
    budget.spend('paid');
    expect(budget.available('paid')).toBe(true);
    budget.exhaust('paid');
    expect(budget.available('paid')).toBe(false);
  });

  it('resets at midnight Pacific, not at midnight UTC', () => {
    // Starts at 20:00 on 8 Dec in California (04:00 UTC on 9 Dec, already past midnight UTC).
    const clock = fakeClock();
    const budget = createDailyBudget({ dailyLimit: 1, now: clock.now });
    budget.spend('a');
    clock.advance(3 * HOUR_MS);
    expect(budget.available('a')).toBe(false);
    clock.advance(2 * HOUR_MS);
    expect(budget.available('a')).toBe(true);
  });
});
