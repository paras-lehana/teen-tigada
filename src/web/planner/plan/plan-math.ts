/**
 * The numbers and orderings the plan view shows.
 *
 * Responsibility: the schedule in time order and its first start and last end, the budget lines
 * with their share of the total (and the total per guest), and the review's issues split into
 * "needs your decision" and "still open for the Workhorse". Boundary: pure arithmetic over core's
 * plan types; words and markup live elsewhere, rounding for display is core's format.ts.
 */
import { minutesOfDay } from '../../../core/schemas/index.js';
import type {
  BudgetLine,
  EventPlan,
  Review,
  ReviewIssue,
  ScheduleItem,
} from '../../../core/schemas/index.js';

export interface BudgetShare {
  readonly line: BudgetLine;
  /** 0 to 1 of the planned total. */
  readonly share: number;
}

export interface BudgetSummary {
  readonly lines: readonly BudgetShare[];
  readonly total: number;
  readonly perGuest: number;
}

export interface ReviewBuckets {
  /** Issues only the reader can settle (budget, date or guests): the "Needs your decision" list. */
  readonly needsYou: readonly ReviewIssue[];
  /** Issues the Workhorse could still fix, left open when the rounds ran out. */
  readonly stillOpen: readonly ReviewIssue[];
  /** Advice left on an approved plan (the AI's later notes): worth a look, never blocking. */
  readonly worthChecking: readonly ReviewIssue[];
}

/**
 * The schedule in time order.
 * @example
 * sortedSchedule(plan)[0]?.start; // '09:00'
 */
export function sortedSchedule(plan: EventPlan): readonly ScheduleItem[] {
  return [...plan.schedule].sort((a, b) => minutesOfDay(a.start) - minutesOfDay(b.start));
}

/**
 * The day's first start and last end, or undefined when they do not make a same-day span.
 * @example
 * scheduleSpan(plan); // { start: '09:00', end: '22:00' }
 */
export function scheduleSpan(plan: EventPlan): { start: string; end: string } | undefined {
  const items = sortedSchedule(plan);
  const first = items[0];
  const ends = items.map((item) => item.end).sort((a, b) => minutesOfDay(a) - minutesOfDay(b));
  const last = ends.at(-1);
  if (first === undefined || last === undefined) return undefined;
  return minutesOfDay(last) > minutesOfDay(first.start)
    ? { start: first.start, end: last }
    : undefined;
}

/**
 * Each budget line's share of the planned total, the total, and the total per guest.
 * @example
 * budgetSummary(plan, 300).perGuest; // 500
 */
export function budgetSummary(plan: EventPlan, guests: number): BudgetSummary {
  const total = plan.budget.reduce((sum, line) => sum + line.amount, 0);
  return {
    lines: plan.budget.map((line) => ({ line, share: total === 0 ? 0 : line.amount / total })),
    total,
    perGuest: guests === 0 ? 0 : total / guests,
  };
}

/**
 * The issues that still matter after the last review.
 * @example
 * reviewBuckets(review).needsYou.length; // 1
 */
export function reviewBuckets(review: Review): ReviewBuckets {
  const teamIssues = review.issues.filter((issue) => issue.fixBy === 'workhorse');
  const approved = review.verdict === 'approved';
  return {
    needsYou: review.issues.filter((issue) => issue.fixBy === 'you'),
    stillOpen: approved ? [] : teamIssues,
    worthChecking: approved ? teamIssues : [],
  };
}
