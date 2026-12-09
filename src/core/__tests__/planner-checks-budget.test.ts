/**
 * Tests for the budget and feasibility rules and the verdict.
 *
 * Responsibility: each rule fires on a plan that breaks it (with the severity and fixer the
 * contract promises) and stays silent on the offline draft, which meets every rule; the verdict
 * sends back only what the Workhorse can fix at high or medium. Boundary: pure; plans are the
 * offline draft with one line changed, and figures come from the tables.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../dates.js';
import { formatInr } from '../format.js';
import type { BudgetCategory, EventPlan, ReviewIssue } from '../schemas/planner.js';
import { budgetTooSmall } from '../planner/checks-budget.js';
import { reviewPlan, sendsBack, verdictFor } from '../planner/checks.js';
import { EVENT_PROFILES } from '../planner/event-types.js';
import { amountsByCategory, foodFloorTotal, minContingency } from '../planner/plan-math.js';
import { EVERY_TYPE, TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

/** The plan with some of its lines set to new amounts. */
function withAmounts(plan: EventPlan, changes: Partial<Record<BudgetCategory, number>>): EventPlan {
  return {
    ...plan,
    budget: plan.budget.map((line) => ({ ...line, amount: changes[line.category] ?? line.amount })),
  };
}

function find(issues: readonly ReviewIssue[], id: string): ReviewIssue | undefined {
  return issues.find((issue) => issue.id === id);
}

describe.each(EVERY_TYPE)('the offline draft for $eventType', (event) => {
  it('meets every rule', () => {
    expect(reviewPlan(event, goodPlan(event), TODAY)).toEqual([]);
  });
});

describe('budget rules', () => {
  const event = eventOf();
  const plan = goodPlan(event);
  const amounts = amountsByCategory(plan.budget);

  it('flags lines that add up to more than the budget as high', () => {
    const issues = reviewPlan(event, withAmounts(plan, { venue: amounts.venue + 1_000 }), TODAY);
    const over = find(issues, 'budget-over');
    expect(over).toMatchObject({ severity: 'high', fixBy: 'workhorse', source: 'rule' });
    expect(over?.message).toContain(formatInr(1_000));
  });

  it('flags unallocated money as low', () => {
    const issues = reviewPlan(event, withAmounts(plan, { venue: amounts.venue - 700 }), TODAY);
    expect(find(issues, 'budget-unallocated')).toMatchObject({ severity: 'low', area: 'budget' });
    expect(find(issues, 'budget-unallocated')?.message).toContain(formatInr(700));
  });

  it('flags a missing or thin contingency as medium', () => {
    const none = withAmounts(plan, { contingency: 0, venue: amounts.venue + amounts.contingency });
    const missing = find(reviewPlan(event, none, TODAY), 'budget-contingency');
    expect(missing).toMatchObject({ severity: 'medium', fixBy: 'workhorse' });
    expect(missing?.message).toContain('no contingency');
    const least = minContingency(event.budget);
    const shift = amounts.contingency - (least - 1);
    const thin = withAmounts(plan, { contingency: least - 1, venue: amounts.venue + shift });
    expect(find(reviewPlan(event, thin, TODAY), 'budget-contingency')?.message).toContain(
      formatInr(least - 1),
    );
  });

  it('flags food below the floor as medium', () => {
    const floor = foodFloorTotal(event);
    const shift = amounts.food - (floor - 1);
    const thin = withAmounts(plan, { food: floor - 1, venue: amounts.venue + shift });
    const food = find(reviewPlan(event, thin, TODAY), 'budget-food');
    expect(food).toMatchObject({ severity: 'medium', fixBy: 'workhorse' });
    expect(food?.message).toContain(formatInr(EVENT_PROFILES[event.eventType].foodFloorPerGuest));
  });

  it('tells the user, not the Workhorse, when the budget cannot feed the guests', () => {
    const tiny = eventOf({ eventType: 'office_party', budget: 10_000, guests: 100 });
    expect(budgetTooSmall({ event: tiny })).toBe(true);
    const issues = reviewPlan(tiny, goodPlan(tiny), TODAY);
    expect(find(issues, 'budget-too-small')).toMatchObject({ severity: 'high', fixBy: 'you' });
    expect(find(issues, 'budget-food')).toBeUndefined();
    expect(verdictFor(issues)).toBe('approved');
    expect(budgetTooSmall({ event })).toBe(false);
  });

  it('tells the user when the date is sooner than the usual lead time', () => {
    const lead = EVENT_PROFILES.college_fest.minLeadDays;
    const soon = eventOf({ eventType: 'college_fest', date: addDaysIso(TODAY, lead - 1) });
    const issue = find(reviewPlan(soon, goodPlan(soon), TODAY), 'date-short-notice');
    expect(issue).toMatchObject({ severity: 'medium', fixBy: 'you', area: 'checklist' });
    const onTime = eventOf({ eventType: 'college_fest', date: addDaysIso(TODAY, lead) });
    expect(idsOf(reviewPlan(onTime, goodPlan(onTime), TODAY))).not.toContain('date-short-notice');
  });
});

describe('verdictFor', () => {
  const base: ReviewIssue = {
    id: 'sample',
    area: 'budget',
    severity: 'low',
    source: 'rule',
    fixBy: 'you',
    message: 'A sample issue.',
    fix: 'A sample fix.',
  };

  it.each([
    ['nothing', [], 'approved'],
    ['a low Workhorse issue', [{ fixBy: 'workhorse', severity: 'low' }], 'approved'],
    ['a medium issue for the user', [{ fixBy: 'you', severity: 'medium' }], 'approved'],
    ['a high issue for the user', [{ fixBy: 'you', severity: 'high' }], 'approved'],
    ['a medium Workhorse issue', [{ fixBy: 'workhorse', severity: 'medium' }], 'send_back'],
    ['a high Workhorse issue', [{ fixBy: 'workhorse', severity: 'high' }], 'send_back'],
  ] as const)('gives %s → %s', (_label, parts, expected) => {
    const issues = parts.map((part): ReviewIssue => ({ ...base, ...part }));
    expect(verdictFor(issues)).toBe(expected);
    expect(issues.some(sendsBack)).toBe(expected === 'send_back');
  });
});
