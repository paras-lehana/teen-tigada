/**
 * Budget risk, as the tab needs it: the reader's own likely costs and the one-line standing.
 *
 * Responsibility: read a typed likely cost (₹ and commas allowed), lay it over core's assumption
 * with the low and high moved by the same spread core uses for its tag, and say where the plan
 * stands: even a bad day fits, a bad day goes over, or the likely total is already over.
 * Boundary: pure; the simulation and the default assumptions are core's budget-risk.ts.
 */
import { formatInr } from '../../../core/format.js';
import {
  type Assumption,
  type AssumptionTag,
  type RiskReport,
  TAG_SPREADS,
} from '../../../core/tools/budget-risk.js';

/** A likely cost the reader may type: whole rupees, up to ₹99,99,99,999. */
const RUPEES = /^\d{1,9}$/;
const TYPED_EXTRAS = /[₹,\s]/g;

export const LIKELY_COST_ERROR = 'Use a whole rupee amount, such as 25000.';

/** How each tag reads in the ledger. */
export const TAG_WORDS: Readonly<Record<AssumptionTag, string>> = {
  grounded: 'Grounded in the plan',
  estimated: 'Estimated',
  guess: 'Rough guess',
};

/**
 * The rupees in a typed likely cost, or undefined when it is not a whole amount.
 * @example
 * likelyDraft('₹25,000'); // 25000
 * likelyDraft('lots'); // undefined
 */
export function likelyDraft(typed: string): number | undefined {
  const plain = typed.replace(TYPED_EXTRAS, '');
  return RUPEES.test(plain) ? Number(plain) : undefined;
}

/**
 * The assumption with a new likely cost; low and high keep the tag's spread around it.
 * @example
 * withLikely(decor, 40_000).high; // 50000 for an 'estimated' line (+25%)
 */
export function withLikely(assumption: Assumption, likely: number | undefined): Assumption {
  if (likely === undefined || likely === assumption.likely) return assumption;
  const spread = TAG_SPREADS[assumption.tag];
  return {
    ...assumption,
    likely,
    low: Math.round(likely * (1 - spread.down)),
    high: Math.round(likely * (1 + spread.up)),
  };
}

export interface RiskStanding {
  readonly tone: 'ok' | 'warn' | 'risk';
  readonly words: string;
}

/**
 * Where the plan stands against its budget, from the median and the 90th percentile.
 * @example
 * riskStanding(report).tone; // 'ok' when even the 90th percentile fits
 */
export function riskStanding(report: RiskReport): RiskStanding {
  if (report.p90 <= report.budget) {
    return { tone: 'ok', words: 'Even a bad day fits your budget.' };
  }
  if (report.p50 <= report.budget) {
    return {
      tone: 'warn',
      words: `A bad day could go over by ${formatInr(report.p90 - report.budget)}. Keep the contingency for it.`,
    };
  }
  return {
    tone: 'risk',
    words: `The likely total is already over your budget by ${formatInr(report.p50 - report.budget)}.`,
  };
}
