/**
 * Tests for the offline repair: the property that fixing always converges.
 *
 * Responsibility: for every event type across budgets, guest counts, dates, venues and start
 * times, and for plans broken in every way the rules know (overspent, no contingency or food,
 * reversed and overnight schedules, long-overdue tasks, a funded line with no task, a near-empty
 * model draft), `repairPlan` returns a plan that fits the contract and that no rule sends back.
 * Also: a plan that was fine keeps its schedule and budget, and model risks become tasks.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../dates.js';
import {
  EVENT_TYPES,
  type EventDetails,
  type EventPlan,
  type ReviewIssue,
  VENUE_KINDS,
  eventPlanSchema,
} from '../schemas/planner.js';
import { reviewPlan, sendsBack } from '../planner/checks.js';
import { guardWorkhorseFix } from '../planner/guards.js';
import { repairPlan } from '../planner/repair.js';
import { TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

const BUDGETS = [1_000, 60_000, 400_000, 5_000_000] as const;
const GUESTS = [1, 40, 260] as const;
const DAYS_AHEAD = [0, 3, 45] as const;
const STARTS = [undefined, '04:00', '21:30'] as const;
/** About 7,800 repairs; the coverage run instruments every line, so allow well past the default. */
const PROPERTY_TIMEOUT_MS = 60_000;

/** Every way the rules know a plan can be wrong, applied to a good draft. */
const BREAKERS: readonly ((plan: EventPlan) => EventPlan)[] = [
  (plan) => plan,
  (plan) => ({ ...plan, budget: plan.budget.map((l) => ({ ...l, amount: l.amount * 2 })) }),
  (plan) => ({
    ...plan,
    budget: plan.budget
      .filter((l) => l.category !== 'contingency')
      .map((l) => (l.category === 'food' ? { ...l, amount: 0 } : l)),
  }),
  (plan) => ({
    ...plan,
    schedule: [...plan.schedule]
      .reverse()
      .map((s, i) => ({ ...s, start: `2${i % 4}:00`, end: '01:00' })),
  }),
  (plan) => ({
    ...plan,
    checklist: plan.checklist
      .filter((t) => t.category !== 'decor')
      .map((t) => ({ ...t, daysBefore: 365 })),
  }),
  () => ({
    schedule: [
      { start: '23:00', end: '23:30', title: 'Late show', owner: 'DJ' },
      { start: '05:00', end: '04:00', title: 'Dawn', owner: 'Host' },
    ],
    budget: [{ category: 'food', amount: 1, note: 'Snacks' }],
    checklist: [{ task: 'Call everyone', category: 'logistics', daysBefore: 200, owner: 'Host' }],
  }),
];

/** Every combination of the pinned inputs, built one dimension at a time. */
function events(): EventDetails[] {
  const typed = EVENT_TYPES.map((eventType) => ({ eventType }));
  const budgeted = typed.flatMap((e) => BUDGETS.map((budget) => ({ ...e, budget })));
  const sized = budgeted.flatMap((e) => GUESTS.map((guests) => ({ ...e, guests })));
  const dated = sized.flatMap((e) => DAYS_AHEAD.map((d) => ({ ...e, date: addDaysIso(TODAY, d) })));
  const placed = dated.flatMap((e) => VENUE_KINDS.map((venue) => ({ ...e, venue })));
  return placed.flatMap((e) =>
    STARTS.map((startTime) => eventOf(startTime === undefined ? e : { ...e, startTime })),
  );
}

describe('repairPlan converges', () => {
  it(
    'leaves no Workhorse-fixable high or medium issue, and fits the contract',
    () => {
      const failures: string[] = [];
      let checked = 0;
      for (const event of events()) {
        for (const breaker of BREAKERS) {
          const broken = breaker(goodPlan(event));
          const repaired = repairPlan(event, broken, reviewPlan(event, broken, TODAY), TODAY);
          const left = idsOf(reviewPlan(event, repaired, TODAY).filter(sendsBack));
          const fits = eventPlanSchema.safeParse(repaired).success;
          const accepted = guardWorkhorseFix(repaired, event, TODAY).ok;
          if (left.length > 0 || !fits || !accepted) {
            failures.push(JSON.stringify({ event, left, fits, accepted }));
          }
          checked += 1;
        }
      }
      expect(failures).toEqual([]);
      expect(checked).toBe(events().length * BREAKERS.length);
    },
    PROPERTY_TIMEOUT_MS,
  );

  it('works from its own review even when handed no issues', () => {
    const event = eventOf({ venue: 'outdoor' });
    const broken = BREAKERS[3]?.(goodPlan(event)) ?? goodPlan(event);
    const repaired = repairPlan(event, broken, [], TODAY);
    expect(reviewPlan(event, repaired, TODAY).filter(sendsBack)).toEqual([]);
  });
});

describe('repairPlan keeps what was right', () => {
  const event = eventOf();
  const plan = goodPlan(event);

  it('keeps a good schedule and budget as they were', () => {
    const repaired = repairPlan(event, plan, [], TODAY);
    expect(repaired.schedule).toEqual(plan.schedule);
    expect(repaired.budget).toEqual(plan.budget);
  });

  it('turns each model risk for the Workhorse into one task, once', () => {
    const risk: ReviewIssue = {
      id: 'risk-1',
      area: 'schedule',
      severity: 'medium',
      source: 'model',
      fixBy: 'workhorse',
      message: 'No rain plan.',
      fix: 'Book a covered backup space.',
    };
    const userRisk: ReviewIssue = { ...risk, id: 'risk-2', fixBy: 'you', fix: 'Get a permit.' };
    const once = repairPlan(event, plan, [risk, userRisk], TODAY);
    const added = once.checklist.filter((t) => t.task === risk.fix);
    expect(added).toHaveLength(1);
    expect(added[0]?.category).toBe('logistics');
    expect(once.checklist.some((t) => t.task === userRisk.fix)).toBe(false);
    const twice = repairPlan(event, once, [risk], TODAY);
    expect(twice.checklist.filter((t) => t.task === risk.fix)).toHaveLength(1);
  });

  it('re-splits an empty budget with the usual weights', () => {
    const empty = { ...plan, budget: plan.budget.map((l) => ({ ...l, amount: 0 })) };
    const repaired = repairPlan(event, empty, [], TODAY);
    expect(repaired.budget.reduce((s, l) => s + l.amount, 0)).toBe(event.budget);
  });
});
