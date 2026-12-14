/**
 * Budget risk: how likely the real bill stays inside the budget, by a seeded Monte Carlo run.
 *
 * Responsibility: one cost assumption per funded budget line (low, likely and high rupees, with a
 * tag for how sure we are and why), a run of triangular draws over them with the mulberry32
 * generator, and the report: the share of runs within budget, the median and 90th percentile,
 * a 12-bin histogram, the three lines that move the total most (by share of variance) and one
 * plain sentence. Contingency is the buffer that absorbs overruns, so it is never drawn as a cost.
 * Boundary: pure and deterministic; the seed is passed in, so the same input gives the same
 * numbers. The formulas live in budget-risk-math.ts.
 */
import { formatInr } from '../format.js';
import { CATEGORY_LABELS, EVENT_PROFILES } from '../planner/event-types.js';
import { amountsByCategory, foodFloorTotal } from '../planner/plan-math.js';
import {
  BUDGET_CATEGORIES,
  type BudgetCategory,
  type EventDetails,
  type EventPlan,
} from '../schemas/planner.js';
import {
  type HistogramBin,
  type Triangle,
  histogramOf,
  mulberry32,
  quantile,
  triangularSample,
  triangularVariance,
} from './budget-risk-math.js';

export {
  HISTOGRAM_BINS,
  type HistogramBin,
  mulberry32,
  triangularSample,
  triangularVariance,
} from './budget-risk-math.js';

/** How sure a cost is: from a figure the plan rests on, a vendor-style estimate, or a rough guess. */
export const ASSUMPTION_TAGS = ['grounded', 'estimated', 'guess'] as const;
export type AssumptionTag = (typeof ASSUMPTION_TAGS)[number];

/** One budget line's cost in whole rupees: the cheapest, most likely and dearest it could land. */
export interface Assumption extends Triangle {
  readonly id: string;
  readonly category: BudgetCategory;
  readonly label: string;
  readonly tag: AssumptionTag;
  readonly why: string;
}

export interface RiskDriver {
  readonly category: BudgetCategory;
  readonly label: string;
  /** This line's share (0–1) of the total's variance. */
  readonly share: number;
}

export interface RiskReport {
  readonly runs: number;
  readonly seed: number;
  readonly budget: number;
  /** Share of runs (0–1) whose total is at or under the budget. */
  readonly withinBudget: number;
  readonly p50: number;
  readonly p90: number;
  readonly mean: number;
  readonly histogram: HistogramBin[];
  readonly drivers: RiskDriver[];
  readonly verdict: string;
}

interface Spread {
  readonly down: number;
  readonly up: number;
}

/** How far a cost may land below and above its likely figure, by how sure we are of it. */
export const TAG_SPREADS: Readonly<Record<AssumptionTag, Spread>> = {
  grounded: { down: 0.08, up: 0.08 },
  estimated: { down: 0.15, up: 0.25 },
  guess: { down: 0.25, up: 0.45 },
};

/** Every drawn line's tag and why (food's reason is built from the per-guest floor). */
const LINE_BASIS = {
  venue: ['estimated', 'Hall hire is quoted per slot, but overtime, power and cleaning move it.'],
  decor: ['estimated', 'Decor is an estimate until booked; flowers and lights vary by season.'],
  entertainment: [
    'estimated',
    'Performer and DJ fees are estimates until booked; extra hours cost more.',
  ],
  logistics: [
    'guess',
    'Transport, sound, security and cleaning are a rough guess; small items add up.',
  ],
  printing_gifts: [
    'guess',
    'Printing and gifts are a rough guess; reprints and extra guests add cost.',
  ],
} as const satisfies Record<
  Exclude<BudgetCategory, 'contingency' | 'food'>,
  readonly [AssumptionTag, string]
>;

export const DEFAULT_RUNS = 1_000;
export const DEFAULT_SEED = 2026;
export const MAX_RUNS = 20_000;
const TOP_DRIVERS = 3;
const MEDIAN = 0.5;
const P90 = 0.9;
const PERCENT = 100;
const TENTHS = 10;
const VERDICT_ROUNDING = 100;
const SHARE_DECIMALS = 1_000;

function spreadWords({ down, up }: Spread): string {
  const [under, over] = [Math.round(down * PERCENT), Math.round(up * PERCENT)];
  return under === over
    ? `It may land within ${under}% either way.`
    : `It may land ${under}% under to ${over}% over.`;
}

/** Food rests on the event type's per-guest floor; an underfunded food line is drawn at the floor. */
function foodBasis(event: EventDetails, planned: number): readonly [number, string] {
  const floor = foodFloorTotal(event);
  const perGuest = formatInr(EVENT_PROFILES[event.eventType].foodFloorPerGuest);
  const sum = `${perGuest} × ${event.guests} guests = ${formatInr(floor)}`;
  return planned >= floor
    ? [planned, `Per-guest food floor from the plan (${sum}), so this cost is well known.`]
    : [
        floor,
        `The plan gives food ${formatInr(planned)}, below the per-guest floor (${sum}), so the likely cost is the floor.`,
      ];
}

/**
 * One cost assumption per funded budget line (food always, as guests eat); contingency is the
 * buffer, not a cost. Spreads come from the tag: grounded ±8%, estimated −15/+25%, guess −25/+45%.
 * @example
 * defaultAssumptions(event, plan).find((a) => a.category === 'food')?.tag; // 'grounded'
 */
export function defaultAssumptions(event: EventDetails, plan: EventPlan): Assumption[] {
  const amounts = amountsByCategory(plan.budget);
  return BUDGET_CATEGORIES.flatMap((category): Assumption[] => {
    if (category === 'contingency') return [];
    if (category !== 'food' && amounts[category] <= 0) return [];
    const [tag, reason]: readonly [AssumptionTag, string] =
      category === 'food' ? ['grounded', ''] : LINE_BASIS[category];
    const [likely, why]: readonly [number, string] =
      category === 'food' ? foodBasis(event, amounts.food) : [amounts[category], reason];
    const spread = TAG_SPREADS[tag];
    const label = CATEGORY_LABELS[category];
    return [
      {
        id: `cost-${category}`,
        category,
        label: `${label.charAt(0).toUpperCase()}${label.slice(1)}`,
        low: Math.round(likely * (1 - spread.down)),
        likely,
        high: Math.round(likely * (1 + spread.up)),
        tag,
        why: `${why} ${spreadWords(spread)}`,
      },
    ];
  });
}

function driversOf(assumptions: readonly Assumption[]): RiskDriver[] {
  const byCategory = new Map<BudgetCategory, number>();
  for (const a of assumptions) {
    byCategory.set(a.category, (byCategory.get(a.category) ?? 0) + triangularVariance(a));
  }
  const total = [...byCategory.values()].reduce((sum, v) => sum + v, 0);
  if (total <= 0) return [];
  return [...byCategory.entries()]
    .map(([category, variance]) => ({
      category,
      label: CATEGORY_LABELS[category],
      share: Math.round((variance / total) * SHARE_DECIMALS) / SHARE_DECIMALS,
    }))
    .sort((x, y) => y.share - x.share)
    .slice(0, TOP_DRIVERS);
}

function shareWords(share: number): string {
  if (share >= 1) return 'Every run stays';
  if (share <= 0) return 'No run stays';
  const tenths = Math.round(share * TENTHS);
  if (tenths >= TENTHS) return 'More than 9 in 10 runs stay';
  if (tenths <= 0) return 'Fewer than 1 in 10 runs stay';
  return `${tenths} in 10 runs stay`;
}

function verdictOf(report: Omit<RiskReport, 'verdict'>): string {
  const likely = formatInr(Math.round(report.p50 / VERDICT_ROUNDING) * VERDICT_ROUNDING);
  const mover = report.drivers[0];
  const moves =
    mover === undefined ? 'no line moves it' : `the ${mover.label} line moves the total most`;
  return `${shareWords(report.withinBudget)} within ${formatInr(report.budget)}; the likely total is about ${likely}; ${moves}.`;
}

/**
 * Runs the plan's costs `runs` times with seeded triangular draws and reports how often the total
 * stays within `budget`. Same budget, assumptions, runs and seed → the same report.
 * @example
 * simulateBudget(50_000, defaultAssumptions(event, plan)).verdict;
 * // '8 in 10 runs stay within ₹50,000; the likely total is about ₹46,200; the food line moves the total most.'
 */
export function simulateBudget(
  budget: number,
  assumptions: readonly Assumption[],
  runs = DEFAULT_RUNS,
  seed = DEFAULT_SEED,
): RiskReport {
  const count = Math.min(MAX_RUNS, Math.max(1, Math.floor(runs)));
  const next = mulberry32(seed);
  const totals = Array.from({ length: count }, () =>
    assumptions.reduce((sum, a) => sum + triangularSample(next(), a), 0),
  );
  const sorted = [...totals].sort((x, y) => x - y);
  const report = {
    runs: count,
    seed,
    budget,
    withinBudget: totals.filter((total) => total <= budget).length / count,
    p50: Math.round(quantile(sorted, MEDIAN)),
    p90: Math.round(quantile(sorted, P90)),
    mean: Math.round(totals.reduce((sum, total) => sum + total, 0) / count),
    histogram: histogramOf(sorted),
    drivers: driversOf(assumptions),
  };
  return { ...report, verdict: verdictOf(report) };
}
