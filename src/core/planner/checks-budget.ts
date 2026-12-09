/**
 * Budget and feasibility rules: the calculator half of the Devil's Advocate.
 *
 * Responsibility: catch every money mistake a plan can make (lines that do not add up to the
 * user's budget, too little contingency, food below the event type's floor per guest) and the
 * two problems only the user can solve (a budget too small for the guest count, a date too soon
 * for the event type). Boundary: pure rules over a `RuleContext`; they report, never repair.
 */
import { formatInr, formatPercent } from '../format.js';
import { MIN_CONTINGENCY_SHARE, foodFloorTotal, minContingency } from './plan-math.js';
import { type Rule, type RuleContext, ruleIssue } from './rule-issue.js';

/** Suggested budgets are rounded up to the next ₹100, a figure a person can act on. */
const SUGGESTION_STEP_INR = 100;

/**
 * True when the budget cannot pay the food floor and keep 5% contingency, whatever the split.
 * @example
 * budgetTooSmall({ eventType: 'office_party', guests: 100, budget: 1_000 }); // true
 */
export function budgetTooSmall(context: Pick<RuleContext, 'event'>): boolean {
  const { event } = context;
  return foodFloorTotal(event) + minContingency(event.budget) > event.budget;
}

const totalRule: Rule = ({ event, total }) => {
  const gap = total - event.budget;
  if (gap > 0) {
    return ruleIssue({
      id: 'budget-over',
      area: 'budget',
      severity: 'high',
      fixBy: 'workhorse',
      message: `The budget lines add up to ${formatInr(total)}, ${formatInr(gap)} more than your ${formatInr(event.budget)}.`,
      fix: `Cut ${formatInr(gap)} so the lines add up to exactly ${formatInr(event.budget)}.`,
    });
  }
  if (gap === 0) return undefined;
  return ruleIssue({
    id: 'budget-unallocated',
    area: 'budget',
    severity: 'low',
    fixBy: 'workhorse',
    message: `${formatInr(-gap)} of your ${formatInr(event.budget)} is not given to any line.`,
    fix: `Give the ${formatInr(-gap)} to a line, contingency if unsure, so the total is exact.`,
  });
};

const contingencyRule: Rule = ({ event, amounts }) => {
  const least = minContingency(event.budget);
  if (amounts.contingency >= least) return undefined;
  return ruleIssue({
    id: 'budget-contingency',
    area: 'budget',
    severity: 'medium',
    fixBy: 'workhorse',
    message:
      amounts.contingency === 0
        ? 'There is no contingency line for surprises.'
        : `The contingency line is ${formatInr(amounts.contingency)}, under ${formatPercent(MIN_CONTINGENCY_SHARE)} of the budget.`,
    fix: `Keep at least ${formatInr(least)} (${formatPercent(MIN_CONTINGENCY_SHARE)} of the budget) aside for surprises.`,
  });
};

const tooSmallRule: Rule = (context) => {
  if (!budgetTooSmall(context)) return undefined;
  const { event, profile } = context;
  const needed = foodFloorTotal(event) / (1 - MIN_CONTINGENCY_SHARE);
  const suggestion = Math.ceil(needed / SUGGESTION_STEP_INR) * SUGGESTION_STEP_INR;
  return ruleIssue({
    id: 'budget-too-small',
    area: 'budget',
    severity: 'high',
    fixBy: 'you',
    message: `${formatInr(event.budget)} for ${event.guests} guests cannot pay ${formatInr(profile.foodFloorPerGuest)} a head for food and keep a buffer.`,
    fix: `Raise the budget to about ${formatInr(suggestion)} or invite fewer guests.`,
  });
};

const foodRule: Rule = (context) => {
  const { event, amounts, profile } = context;
  const floor = foodFloorTotal(event);
  // When even the whole budget cannot reach the floor, the user's issue above says so instead.
  if (amounts.food >= floor || budgetTooSmall(context)) return undefined;
  return ruleIssue({
    id: 'budget-food',
    area: 'budget',
    severity: 'medium',
    fixBy: 'workhorse',
    message: `Food gets ${formatInr(amounts.food)}, about ${formatInr(amounts.food / event.guests)} a guest; a ${profile.label.toLowerCase()} needs ${formatInr(profile.foodFloorPerGuest)}.`,
    fix: `Move money into food so it is at least ${formatInr(floor)} for ${event.guests} guests.`,
  });
};

const shortNoticeRule: Rule = ({ daysLeft, profile }) => {
  if (daysLeft >= profile.minLeadDays) return undefined;
  return ruleIssue({
    id: 'date-short-notice',
    area: 'checklist',
    severity: 'medium',
    fixBy: 'you',
    message: `Only ${daysLeft} days are left; a ${profile.label.toLowerCase()} usually needs ${profile.minLeadDays} days of planning.`,
    fix: 'Move the date later if you can, or book the venue and food today.',
  });
};

/** The budget and feasibility rules, in the order their issues are shown. */
export const BUDGET_RULES: readonly Rule[] = [
  tooSmallRule,
  totalRule,
  contingencyRule,
  foodRule,
  shortNoticeRule,
];
