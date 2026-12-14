/**
 * Tests for the budget-risk simulation.
 *
 * Responsibility: assumptions follow the plan (one per funded line, food on the per-guest floor,
 * spreads by tag), the simulation is deterministic for a seed, its statistics agree with the
 * formulas (mean near the triangular means, 12 contiguous bins, drivers by variance) and the
 * verdict reads plainly. Boundary: pure; every expected figure is derived from the engine's own
 * tables and the fixtures.
 */
import { describe, expect, it } from 'vitest';
import { formatInr } from '../format.js';
import { foodFloorTotal } from '../planner/plan-math.js';
import type { BudgetCategory, EventPlan } from '../schemas/planner.js';
import {
  type AssumptionTag,
  DEFAULT_RUNS,
  DEFAULT_SEED,
  HISTOGRAM_BINS,
  MAX_RUNS,
  TAG_SPREADS,
  defaultAssumptions,
  mulberry32,
  simulateBudget,
  triangularSample,
  triangularVariance,
} from '../tools/budget-risk.js';
import { quantile } from '../tools/budget-risk-math.js';
import { eventOf, goodPlan } from './planner-fixtures.js';

const event = eventOf({ eventType: 'college_fest', guests: 300, budget: 150_000 });
const plan = goodPlan(event);
const assumptions = defaultAssumptions(event, plan);

const EXPECTED_TAGS: Record<BudgetCategory, AssumptionTag | undefined> = {
  food: 'grounded',
  venue: 'estimated',
  decor: 'estimated',
  entertainment: 'estimated',
  logistics: 'guess',
  printing_gifts: 'guess',
  contingency: undefined,
};

describe('defaultAssumptions', () => {
  it('draws every funded line but contingency, tagged and spread by the table', () => {
    const funded = plan.budget.filter((l) => l.amount > 0 && l.category !== 'contingency');
    expect(assumptions.map((a) => a.category).sort()).toEqual(funded.map((l) => l.category).sort());
    for (const a of assumptions) {
      const { down, up } = TAG_SPREADS[a.tag];
      expect(a.tag).toBe(EXPECTED_TAGS[a.category]);
      expect(a.low).toBe(Math.round(a.likely * (1 - down)));
      expect(a.high).toBe(Math.round(a.likely * (1 + up)));
      expect(a.id).toBe(`cost-${a.category}`);
      expect(a.why.length).toBeGreaterThan(20);
    }
  });

  it('grounds food on the per-guest floor, and draws an underfunded food line at the floor', () => {
    const food = assumptions.find((a) => a.category === 'food');
    expect(food?.why).toContain(formatInr(foodFloorTotal(event)));
    const thin: EventPlan = {
      ...plan,
      budget: plan.budget.map((l) => (l.category === 'food' ? { ...l, amount: 1_000 } : l)),
    };
    const thinFood = defaultAssumptions(event, thin).find((a) => a.category === 'food');
    expect(thinFood?.likely).toBe(foodFloorTotal(event));
    expect(thinFood?.why).toContain('below the per-guest floor');
  });

  it('explains each spread in words', () => {
    const words = assumptions.map((a) => a.why).join(' ');
    expect(words).toContain('within 8% either way');
    expect(words).toContain('15% under to 25% over');
    expect(words).toContain('25% under to 45% over');
  });
});

describe('simulateBudget', () => {
  const report = simulateBudget(event.budget, assumptions);

  it('is deterministic for a seed and moves with it', () => {
    expect(simulateBudget(event.budget, assumptions)).toEqual(report);
    expect(report.seed).toBe(DEFAULT_SEED);
    expect(report.runs).toBe(DEFAULT_RUNS);
    expect(simulateBudget(event.budget, assumptions, DEFAULT_RUNS, 7).p50).not.toBe(report.p50);
  });

  it('keeps its statistics in order and close to the triangular means', () => {
    const expectedMean = assumptions.reduce((s, a) => s + (a.low + a.likely + a.high) / 3, 0);
    expect(Math.abs(report.mean - expectedMean) / expectedMean).toBeLessThan(0.01);
    expect(report.p50).toBeLessThanOrEqual(report.p90);
    expect(report.withinBudget).toBeGreaterThanOrEqual(0);
    expect(report.withinBudget).toBeLessThanOrEqual(1);
  });

  it('bins every run into 12 contiguous bins', () => {
    expect(report.histogram).toHaveLength(HISTOGRAM_BINS);
    expect(report.histogram.reduce((n, bin) => n + bin.count, 0)).toBe(report.runs);
    report.histogram.slice(1).forEach((bin, i) => {
      expect(bin.from).toBe(report.histogram[i]?.to);
    });
    expect(report.histogram[0]?.from).toBeLessThanOrEqual(report.p50);
    expect(report.histogram.at(-1)?.to).toBeGreaterThanOrEqual(report.p90);
  });

  it('names the top three lines by share of variance', () => {
    const top = [...assumptions].sort((x, y) => triangularVariance(y) - triangularVariance(x));
    expect(report.drivers).toHaveLength(3);
    expect(report.drivers[0]?.category).toBe(top[0]?.category);
    const shares = report.drivers.map((d) => d.share);
    expect([...shares].sort((x, y) => y - x)).toEqual(shares);
    expect(shares.reduce((s, x) => s + x, 0)).toBeLessThanOrEqual(1);
    expect(report.verdict).toContain(`the ${report.drivers[0]?.label ?? ''} line moves the total`);
  });

  it('says how many runs stay within the budget, and the likely total', () => {
    const atMedian = simulateBudget(report.p50, assumptions);
    const tenths = Math.round(atMedian.withinBudget * 10);
    expect(
      atMedian.verdict.startsWith(`${tenths} in 10 runs stay within ${formatInr(report.p50)}`),
    ).toBe(true);
    expect(report.verdict).toContain(formatInr(event.budget));
    // The verdict rounds to ₹100, so it says "about" beside the exact figures on the card.
    expect(report.verdict).toContain(`about ${formatInr(Math.round(report.p50 / 100) * 100)}`);
    expect(simulateBudget(10_000_000, assumptions).verdict).toMatch(/^Every run stays/);
    expect(simulateBudget(1, assumptions).verdict).toMatch(/^No run stays/);
  });

  it('clamps the run count and copes with no assumptions', () => {
    expect(simulateBudget(1_000, assumptions, 0).runs).toBe(1);
    expect(simulateBudget(1_000, assumptions, 1e9).runs).toBe(MAX_RUNS);
    const empty = simulateBudget(1_000, []);
    expect(empty).toMatchObject({ withinBudget: 1, p50: 0, drivers: [] });
    expect(empty.verdict).toContain('no line moves it');
  });
});

describe('the formulas', () => {
  it('mulberry32 repeats for a seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const draws = Array.from({ length: 500 }, () => a());
    expect(draws).toEqual(Array.from({ length: 500 }, () => b()));
    expect(draws.every((u) => u >= 0 && u < 1)).toBe(true);
  });

  it('triangular draws stay in range and hit the mode at its CDF', () => {
    const t = { low: 80, likely: 100, high: 140 };
    expect(triangularSample(0, t)).toBe(80);
    expect(triangularSample((100 - 80) / (140 - 80), t)).toBeCloseTo(100);
    expect(triangularSample(0.999_999, t)).toBeLessThanOrEqual(140);
    expect(triangularSample(0.3, { low: 5, likely: 5, high: 5 })).toBe(5);
    expect(triangularVariance({ low: 0, likely: 0, high: 6 })).toBe(2);
  });

  it('quantile uses the nearest rank', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2);
    expect(quantile([1, 2, 3, 4], 0.9)).toBe(4);
    expect(quantile([], 0.5)).toBe(0);
  });
});
