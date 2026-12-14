/**
 * Editing a checked plan by hand: one budget line, the review re-run, locks kept.
 *
 * Responsibility: apply a hand edit to a plan and judge it again with the same 13 rules (no AI
 * call), keeping the AI's soft notes from the last review; put locked lines back after any
 * automatic repair (a what-if or a drill) and refit the rest to the budget. Boundary: pure; the
 * line arithmetic is budget-edit.ts's, the page's undo history the web's.
 */
import { formatInr } from '../../format.js';
import { reviewPlan, verdictFor } from '../../planner/checks.js';
import { type Result, err, ok } from '../../result.js';
import type { BudgetCategory, EventDetails, EventPlan, Review } from '../../schemas/planner.js';
import {
  type BudgetLocks,
  type LineMove,
  fitToTotal,
  lineMoves,
  moveWords,
  setLine,
} from './budget-edit.js';

/** One hand edit's outcome: the new plan, its review and the lines that moved. */
export interface PlanEdit {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly review: Review;
  readonly moves: LineMove[];
}

/**
 * The review of an edited plan: every rule run again, the model's notes kept as they were.
 * @example
 * reviewEdited(event, plan, lastReview, '2026-12-14').verdict; // 'approved'
 */
export function reviewEdited(
  event: EventDetails,
  plan: EventPlan,
  previous: Review,
  today: string,
): Review {
  const notes = previous.issues.filter((issue) => issue.source === 'model');
  const issues = [...reviewPlan(event, plan, today), ...notes];
  return { verdict: verdictFor(issues), issues };
}

/**
 * Sets one budget line by hand; the other unlocked lines absorb the difference.
 * @example
 * editLine(event, plan, review, { category: 'venue', amount: 4000 }, { locks, today });
 */
export function editLine(
  event: EventDetails,
  plan: EventPlan,
  review: Review,
  line: { readonly category: BudgetCategory; readonly amount: number },
  options: { readonly locks: BudgetLocks; readonly today: string },
): Result<PlanEdit, string> {
  const budget = setLine(plan.budget, line.category, line.amount, options.locks);
  if (!budget.ok) return budget;
  const next = { ...plan, budget: budget.value };
  return ok({
    event,
    plan: next,
    review: reviewEdited(event, next, review, options.today),
    moves: lineMoves(plan.budget, next.budget),
  });
}

/**
 * A changed plan with every locked line back at its amount in `before` and the other lines
 * refitted to `total`; err when the locks leave too little room.
 * @example
 * keepLocks(plan, repaired, 2_00_000, new Set(['venue'])); // venue unchanged, the rest fitted
 */
export function keepLocks(
  before: EventPlan,
  after: EventPlan,
  total: number,
  locks: BudgetLocks,
): Result<EventPlan, string> {
  if (locks.size === 0) return ok(after);
  const was = new Map(before.budget.map((line) => [line.category, line.amount]));
  const pinned = after.budget.map((line) =>
    locks.has(line.category) ? { ...line, amount: was.get(line.category) ?? line.amount } : line,
  );
  const fitted = fitToTotal(pinned, total, locks);
  return fitted.ok ? ok({ ...after, budget: fitted.value }) : err(fitted.error);
}

/** The event fields an edit can change, with how each reads in a diff. */
const EVENT_FIELDS: readonly (readonly [keyof EventDetails, string, (value: unknown) => string])[] =
  [
    ['guests', 'Guests', String],
    ['budget', 'Budget', (value) => formatInr(Number(value))],
    ['date', 'Date', String],
    ['startTime', 'Start', String],
    ['venue', 'Venue', String],
  ];

/**
 * What an edit changed, in plain lines: event fields, budget lines, schedule blocks.
 * @example
 * diffWords(before, after); // ['Guests: 300 → 380', 'Food: ₹45,000 → ₹57,000', '2 schedule blocks moved']
 */
export function diffWords(
  before: { readonly event: EventDetails; readonly plan: EventPlan },
  after: { readonly event: EventDetails; readonly plan: EventPlan },
): string[] {
  const fields = EVENT_FIELDS.flatMap(([key, label, show]) => {
    const was = before.event[key];
    const now = after.event[key];
    return was === now ? [] : [`${label}: ${show(was ?? '—')} → ${show(now ?? '—')}`];
  });
  const money = lineMoves(before.plan.budget, after.plan.budget).map(moveWords);
  const was = new Map(before.plan.schedule.map((item) => [item.title, item.start]));
  const moved = after.plan.schedule.filter((item) => was.get(item.title) !== item.start).length;
  const blocks =
    moved === 0 ? [] : [`${String(moved)} schedule block${moved === 1 ? '' : 's'} moved`];
  return [...fields, ...money, ...blocks];
}
