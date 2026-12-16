/**
 * What if: change one thing about the event and see what it does to the plan.
 *
 * Responsibility: apply one `PlanChange` (guests, budget, date, start, one block's start or end, indoors
 * or out, one budget line) to an event and its plan, check the changed event against the form's
 * own schema, let the offline Workhorse repair what the rules now catch, and compare the review
 * before and after. Locked budget lines never move: a line edit is absorbed by the unlocked lines,
 * and any other change keeps the locked lines and refits the rest. A refused change (out of
 * range, a past date, no such block, a locked line, or a venue, date or start the event already
 * has) moves nothing and says why.
 * Boundary: pure; the sentence reader is what-if-parse.ts, the impact words what-if-lines.ts and
 * the rules core/planner's.
 */
import { PAST_DATE_MESSAGE, isPastDate } from '../../dates.js';
import { formatInr } from '../../format.js';
import { reviewPlan } from '../../planner/checks.js';
import { repairPlan } from '../../planner/repair.js';
import { type Result, err, ok } from '../../result.js';
import {
  type EventDetails,
  type EventPlan,
  MAX_BUDGET_INR,
  MAX_GUESTS,
  MIN_BUDGET_INR,
  MIN_GUESTS,
  type ReviewIssue,
  eventDetailsSchema,
} from '../../schemas/planner.js';
import { type BudgetLocks, setLine } from '../edits/budget-edit.js';
import { keepLocks } from '../edits/plan-edit.js';
import { shiftDay } from '../schedule-ops.js';
import { alreadyLine, impactLines } from './what-if-lines.js';
import type { PlanChange, SingleChange } from './what-if-parse.js';
import { blockChange } from './what-if-schedule.js';

export { type PlanChange, type SingleChange, parseChange } from './what-if-parse.js';
export { parseClock, parseDay } from './what-if-when.js';

/** What one change did: the changed event, the repaired plan, and the review before and after. */
export interface ChangeImpact {
  readonly change: PlanChange;
  /** False when the change was refused; then nothing moved and `lines` says why. */
  readonly applied: boolean;
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly before: ReviewIssue[];
  readonly after: ReviewIssue[];
  /** Issues the change made go away, and issues it brought in (matched by rule id). */
  readonly resolved: ReviewIssue[];
  readonly added: ReviewIssue[];
  /** Plain-English impact, most important first; fits one tool card. */
  readonly lines: string[];
}

/** Why a change was refused, by its kind; each names the range the form itself accepts. */
const REFUSALS: Readonly<Record<SingleChange['kind'], string>> = {
  guests: `Guests must be a whole number from ${MIN_GUESTS} to ${MAX_GUESTS}.`,
  budget: `The budget must be from ${formatInr(MIN_BUDGET_INR)} to ${formatInr(MAX_BUDGET_INR)}.`,
  date: 'That date does not exist.',
  start: 'Use a start time like 6 PM or 18:30.',
  move_block: 'Use a time like 1 PM or 13:00.',
  end_block: 'Use a time like 8 PM or 20:00.',
  venue: 'Choose indoors or outdoors.',
  line: 'Use an amount like ₹4,000 or 2 lakh.',
};

function eventFields(change: SingleChange): Partial<EventDetails> {
  switch (change.kind) {
    case 'guests':
      return { guests: change.guests };
    case 'budget':
      return { budget: change.budget };
    case 'date':
      return { date: change.date };
    case 'start':
      return { startTime: change.startTime };
    case 'venue':
      return { venue: change.venue };
    case 'move_block':
    case 'end_block':
    case 'line':
      return {};
  }
}

function changedEvent(
  event: EventDetails,
  change: SingleChange,
  today: string,
): Result<EventDetails, string> {
  const parsed = eventDetailsSchema.safeParse({ ...event, ...eventFields(change) });
  if (!parsed.success) return err(REFUSALS[change.kind]);
  if (change.kind === 'date' && isPastDate(parsed.data.date, today)) return err(PAST_DATE_MESSAGE);
  return ok(parsed.data);
}

function notIn(issues: readonly ReviewIssue[], others: readonly ReviewIssue[]): ReviewIssue[] {
  const ids = new Set(others.map((issue) => issue.id));
  return issues.filter((issue) => !ids.has(issue.id));
}

function refused(
  base: Pick<ChangeImpact, 'change' | 'event' | 'plan' | 'before'>,
  reason: string,
): ChangeImpact {
  return { ...base, applied: false, after: base.before, resolved: [], added: [], lines: [reason] };
}

/** The plan after `change` before the rules judge it: a set line, or the Workhorse's repair. */
function changedPlan(
  base: { readonly change: SingleChange; readonly event: EventDetails; readonly plan: EventPlan },
  next: EventDetails,
  today: string,
  locks: BudgetLocks,
): Result<{ readonly plan: EventPlan; readonly movedTitle?: string }, string> {
  const { change, plan } = base;
  if (change.kind === 'line') {
    const budget = setLine(plan.budget, change.category, change.amount, locks);
    return budget.ok ? ok({ plan: { ...plan, budget: budget.value } }) : budget;
  }
  const moved = blockChange(plan, change, next.venue);
  if (moved?.ok === false) return moved;
  const schedule =
    change.kind === 'start'
      ? shiftDay(plan.schedule, change.startTime, next.venue)
      : (moved?.value.schedule ?? plan.schedule);
  const draft = { ...plan, schedule };
  const repaired = repairPlan(next, draft, reviewPlan(next, draft, today), today);
  const kept = keepLocks(plan, repaired, next.budget, locks);
  if (!kept.ok) return kept;
  return ok({
    plan: kept.value,
    ...(moved === undefined ? {} : { movedTitle: moved.value.title }),
  });
}

/**
 * Applies one change: the event is re-validated, the schedule shifted or the block moved (or one
 * budget line set), the plan repaired for every rule the Workhorse can fix with the locked lines
 * left as they are, and the impact written out in plain words.
 * @example
 * applyChange(event, plan, { kind: 'guests', guests: 300 }, '2026-12-14').lines[0];
 * // 'Guests 50 → 300: the food floor rises from ₹12,500 to ₹75,000.'
 */
export function applyChange(
  event: EventDetails,
  plan: EventPlan,
  change: PlanChange,
  today: string,
  locks: BudgetLocks = new Set(),
): ChangeImpact {
  if (change.kind === 'several') return applySeveral(event, plan, change.changes, today, locks);
  const before = reviewPlan(event, plan, today);
  const base = { change, event, plan, before };
  const already = alreadyLine(change, event, plan);
  if (already !== undefined) return refused(base, already);
  const next = changedEvent(event, change, today);
  if (!next.ok) return refused(base, next.error);
  const changed = changedPlan(base, next.value, today, locks);
  if (!changed.ok) return refused(base, changed.error);
  const repaired = changed.value.plan;
  const movedTitle = changed.value.movedTitle;
  const after = reviewPlan(next.value, repaired, today);
  const resolved = notIn(before, after);
  const added = notIn(after, before);
  const parts = { change, event, next: next.value, plan, repaired, movedTitle, resolved, added };
  const lines = impactLines({ ...parts, today });
  return {
    ...base,
    applied: true,
    event: next.value,
    plan: repaired,
    after,
    resolved,
    added,
    lines,
  };
}

/**
 * Several changes from one message, applied in order on top of each other, judged once before and
 * once after, and undone together; a part the event already has is skipped, and one refused
 * change refuses them all, with its reason.
 */
function applySeveral(
  event: EventDetails,
  plan: EventPlan,
  changes: readonly SingleChange[],
  today: string,
  locks: BudgetLocks,
): ChangeImpact {
  const parts = changes.filter((one) => alreadyLine(one, event, plan) === undefined);
  const change: PlanChange = { kind: 'several', changes: parts };
  const before = reviewPlan(event, plan, today);
  const [first] = changes;
  if (parts.length === 0 && first !== undefined) {
    return refused({ change, event, plan, before }, alreadyLine(first, event, plan) ?? '');
  }
  let current = { event, plan };
  const lines: string[] = [];
  for (const one of parts) {
    const step = applyChange(current.event, current.plan, one, today, locks);
    if (!step.applied) return refused({ change, event, plan, before }, step.lines[0] ?? '');
    current = { event: step.event, plan: step.plan };
    lines.push(...step.lines.filter((line) => !lines.includes(line)));
  }
  const after = reviewPlan(current.event, current.plan, today);
  return {
    change,
    applied: true,
    event: current.event,
    plan: current.plan,
    before,
    after,
    resolved: notIn(before, after),
    added: notIn(after, before),
    lines,
  };
}
