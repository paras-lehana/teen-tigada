/**
 * The offline Workhorse's fix: repair a plan the Devil's Advocate sent back.
 *
 * Responsibility: fix every rule issue the Workhorse owns, keeping as much of the plan as the
 * rules allow: the schedule is re-laid back to back only when a schedule rule failed, the budget
 * is re-split in the plan's own proportions only when a budget rule failed, and the checklist
 * always has late tasks pulled into the days left, a task for every funded line and one task per
 * soft risk the model raised. Boundary: pure; it re-runs the rules itself rather than trusting
 * the issue list it is handed, so the result converges even if that list is stale or incomplete.
 */
import { minutesOfDay } from '../schemas/common.js';
import {
  type BudgetCategory,
  type ChecklistItem,
  type EventDetails,
  type EventPlan,
  MAX_PLAN_TEXT_CHARS,
  type PlanArea,
  type ReviewIssue,
  type ScheduleItem,
} from '../schemas/planner.js';
import { clipText } from '../text.js';
import {
  DEFAULT_OWNER,
  balanceBudget,
  budgetLines,
  clampTasks,
  coverFunded,
  fitChecklist,
} from './builders.js';
import { reviewPlan } from './checks.js';
import { EVENT_PROFILES } from './event-types.js';
import {
  DEFAULT_BLOCK_MINUTES,
  amountsByCategory,
  budgetTotal,
  daysLeft,
  eventStart,
  layoutSchedule,
} from './plan-math.js';

/** Which budget line a task for a soft risk belongs to. */
const RISK_CATEGORY: Readonly<Record<PlanArea, BudgetCategory>> = {
  schedule: 'logistics',
  budget: 'contingency',
  checklist: 'logistics',
};

function repairSchedule(event: EventDetails, items: readonly ScheduleItem[]): ScheduleItem[] {
  const sorted = [...items].sort((a, b) => minutesOfDay(a.start) - minutesOfDay(b.start));
  const blocks = sorted.map((item) => {
    const length = minutesOfDay(item.end) - minutesOfDay(item.start);
    return {
      title: item.title,
      owner: item.owner,
      minutes: length > 0 ? length : DEFAULT_BLOCK_MINUTES,
    };
  });
  return layoutSchedule(blocks, sorted[0]?.start ?? eventStart(event), event.venue);
}

function repairBudget(event: EventDetails, plan: EventPlan): EventPlan['budget'] {
  const own = amountsByCategory(plan.budget);
  // The plan's own proportions are kept; a plan with no money at all takes the usual weights.
  const weights = budgetTotal(plan.budget) > 0 ? own : EVENT_PROFILES[event.eventType].weights;
  const notes: Partial<Record<BudgetCategory, string>> = {};
  for (const line of plan.budget) notes[line.category] ??= line.note;
  return budgetLines(balanceBudget(event, weights), event.guests, notes);
}

function riskTasks(
  issues: readonly ReviewIssue[],
  existing: readonly ChecklistItem[],
  left: number,
): ChecklistItem[] {
  const known = new Set(existing.map((item) => item.task));
  return issues
    .filter((issue) => issue.source === 'model' && issue.fixBy === 'workhorse')
    .map((issue) => ({
      task: clipText(issue.fix, MAX_PLAN_TEXT_CHARS),
      category: RISK_CATEGORY[issue.area],
      daysBefore: left,
      owner: DEFAULT_OWNER,
    }))
    .filter((item) => !known.has(item.task));
}

/**
 * A plan with every Workhorse-fixable rule issue repaired; after it, `reviewPlan` finds no high
 * or medium issue the Workhorse owns.
 * @example
 * verdictFor(reviewPlan(event, repairPlan(event, plan, issues, today), today)); // 'approved' unless only the user can fix it
 */
export function repairPlan(
  event: EventDetails,
  plan: EventPlan,
  issues: readonly ReviewIssue[],
  today: string,
): EventPlan {
  const left = daysLeft(today, event.date);
  const found = reviewPlan(event, plan, today).filter((issue) => issue.fixBy === 'workhorse');
  const areas = new Set(found.map((issue) => issue.area));
  const schedule = areas.has('schedule') ? repairSchedule(event, plan.schedule) : plan.schedule;
  const budget = areas.has('budget') ? repairBudget(event, plan) : plan.budget;
  const tasks = [...plan.checklist, ...riskTasks(issues, plan.checklist, left)];
  const covered = coverFunded(clampTasks(tasks, left), amountsByCategory(budget), left);
  return { schedule, budget, checklist: fitChecklist(covered) };
}
