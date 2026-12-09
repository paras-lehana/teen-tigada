/**
 * The Devil's Advocate's tested rules and its verdict.
 *
 * Responsibility: run every rule (budget, schedule, checklist) over a plan and return the hard
 * mistakes as review issues with stable ids, then decide the verdict: a plan goes back to the
 * Workhorse only when the Workhorse itself can fix something that matters (high or medium).
 * Problems only the user can fix (budget, date, guests) are shown, never sent back.
 * Boundary: pure; the model never judges arithmetic, it only adds soft risks (risks.ts).
 */
import {
  BUDGET_CATEGORIES,
  type BudgetCategory,
  type EventDetails,
  type EventPlan,
  type ReviewIssue,
  type ReviewVerdict,
} from '../schemas/planner.js';
import { clipText } from '../text.js';
import { BUDGET_RULES } from './checks-budget.js';
import { SCHEDULE_RULES } from './checks-schedule.js';
import { CATEGORY_LABELS } from './event-types.js';
import { type Rule, type RuleContext, ruleContext, ruleIssue } from './rule-issue.js';

/** A quoted task in a message is cut short so the whole message fits the contract's limit. */
const QUOTED_TASK_CHARS = 50;

const tooLateRule: Rule = ({ plan, daysLeft }) => {
  const late = plan.checklist.filter((item) => item.daysBefore > daysLeft);
  const [first] = late;
  if (first === undefined) return undefined;
  return ruleIssue({
    id: 'checklist-too-late',
    area: 'checklist',
    severity: 'high',
    fixBy: 'workhorse',
    message: `${late.length} task(s) were due before today, e.g. "${clipText(first.task, QUOTED_TASK_CHARS)}" ${first.daysBefore} days ahead; ${daysLeft} days are left.`,
    fix: `Compress them into the ${daysLeft} days left, most urgent first.`,
  });
};

/**
 * Budget lines that have money but no checklist task: money nobody is asked to spend.
 * @example
 * uncoveredCategories(context); // e.g. ['decor']
 */
export function uncoveredCategories(
  context: Pick<RuleContext, 'plan' | 'amounts'>,
): BudgetCategory[] {
  const covered = new Set(context.plan.checklist.map((item) => item.category));
  return BUDGET_CATEGORIES.filter(
    (category) => context.amounts[category] > 0 && !covered.has(category),
  );
}

const uncoveredRule: Rule = (context) => {
  const missing = uncoveredCategories(context);
  if (missing.length === 0) return undefined;
  const names = missing.map((category) => CATEGORY_LABELS[category]);
  return ruleIssue({
    id: 'checklist-uncovered',
    area: 'checklist',
    severity: 'medium',
    fixBy: 'workhorse',
    message: `Money is set aside for ${names.join(', ')} but no task spends it.`,
    fix: 'Add a task with an owner for each of these budget lines.',
  });
};

/** Every rule, in the order the review shows them: money first, then the day, then the tasks. */
const ALL_RULES: readonly Rule[] = [...BUDGET_RULES, ...SCHEDULE_RULES, tooLateRule, uncoveredRule];

/**
 * Every hard mistake in a plan, found by tested rules (source 'rule'), in a fixed order.
 * @example
 * reviewPlan(event, workhorseOffline(event, today), today); // [] for a feasible event
 */
export function reviewPlan(event: EventDetails, plan: EventPlan, today: string): ReviewIssue[] {
  const derived = ruleContext({ event, plan, today });
  return ALL_RULES.flatMap((rule) => rule(derived) ?? []);
}

/**
 * True when an issue is the Workhorse's to fix and matters enough to send the plan back.
 * @example
 * sendsBack({ fixBy: 'workhorse', severity: 'medium' }); // true
 */
export function sendsBack(issue: Pick<ReviewIssue, 'fixBy' | 'severity'>): boolean {
  return issue.fixBy === 'workhorse' && issue.severity !== 'low';
}

/**
 * 'send_back' iff some issue is the Workhorse's to fix at high or medium severity.
 * @example
 * verdictFor([]); // 'approved'
 */
export function verdictFor(issues: readonly ReviewIssue[]): ReviewVerdict {
  return issues.some(sendsBack) ? 'send_back' : 'approved';
}
