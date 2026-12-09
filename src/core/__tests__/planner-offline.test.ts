/**
 * Tests for the offline Mastermind and Workhorse and the plan builders.
 *
 * Responsibility: the offline steps cover every area with unique ids and add the weather and
 * catch-up steps only when they apply; the offline draft adds up to the budget exactly, keeps the
 * food floor and contingency, and folds already-late tasks into one "do today" task; the builders
 * keep their promises (balanced split for any weights, cover every funded line, cap the list).
 * Boundary: pure; expected values come from the tables.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../dates.js';
import { formatInr } from '../format.js';
import { BUDGET_CATEGORIES, MAX_CHECKLIST_ITEMS, PLAN_AREAS } from '../schemas/planner.js';
import { balanceBudget, budgetLines, coverFunded, fitChecklist } from '../planner/builders.js';
import { EVENT_PROFILES } from '../planner/event-types.js';
import { mastermindOffline, workhorseOffline } from '../planner/offline.js';
import {
  amountsByCategory,
  foodFloorTotal,
  minContingency,
  zeroAmounts,
} from '../planner/plan-math.js';
import { EVERY_TYPE, TODAY, eventOf, totalOf } from './planner-fixtures.js';

describe('mastermindOffline', () => {
  it.each(EVERY_TYPE)('covers every area with unique ids for $eventType', (event) => {
    const { steps, goal } = mastermindOffline(event, TODAY);
    expect(new Set(steps.map((s) => s.area))).toEqual(new Set(PLAN_AREAS));
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    expect(goal).toContain(EVENT_PROFILES[event.eventType].label.toLowerCase());
  });

  it('adds a weather step outdoors and a catch-up step at short notice', () => {
    const plain = mastermindOffline(eventOf(), TODAY).steps.map((s) => s.title);
    const busy = eventOf({ venue: 'outdoor', date: addDaysIso(TODAY, 1) });
    const extra = mastermindOffline(busy, TODAY).steps.map((s) => s.title);
    expect(extra.length).toBe(plain.length + 2);
    expect(extra).toContain('Plan for the weather');
    expect(extra).toContain('Catch up on late bookings');
  });
});

describe('workhorseOffline', () => {
  it.each(EVERY_TYPE)('splits the budget exactly with the minimums kept ($eventType)', (event) => {
    for (const budget of [1_000, 33_333, 250_001, 9_999_999]) {
      const sized = { ...event, budget };
      const plan = workhorseOffline(sized, TODAY);
      const amounts = amountsByCategory(plan.budget);
      expect(totalOf(plan)).toBe(budget);
      expect(amounts.contingency).toBeGreaterThanOrEqual(minContingency(budget));
      const feasible = foodFloorTotal(sized) + minContingency(budget) <= budget;
      if (feasible) expect(amounts.food).toBeGreaterThanOrEqual(foodFloorTotal(sized));
    }
  });

  it('starts at the given time and uses the template blocks', () => {
    const event = eventOf({ eventType: 'meetup', startTime: '09:00' });
    const plan = workhorseOffline(event, TODAY);
    expect(plan.schedule[0]?.start).toBe('09:00');
    expect(plan.schedule.map((s) => s.title)).toEqual(
      EVENT_PROFILES.meetup.blocks.map((b) => b.title),
    );
  });

  it('folds tasks that are already late into one task due today', () => {
    const event = eventOf({ eventType: 'college_fest', date: addDaysIso(TODAY, 5) });
    const plan = workhorseOffline(event, TODAY);
    const late = EVENT_PROFILES.college_fest.tasks.filter((t) => t.daysBefore > 5);
    const today = plan.checklist.find((t) => t.task.startsWith('Do today'));
    expect(today?.daysBefore).toBe(5);
    expect(today?.task).toContain(late[0]?.task.slice(0, 20));
    for (const task of plan.checklist) expect(task.daysBefore).toBeLessThanOrEqual(5);
  });
});

describe('builders', () => {
  const event = eventOf({ eventType: 'office_party', guests: 100, budget: 100_000 });

  it('raises food to its floor and keeps 5% contingency when the weights would not', () => {
    const lean = { ...zeroAmounts(), venue: 0.9, decor: 0.1 };
    const amounts = balanceBudget(event, lean);
    expect(amounts.food).toBe(foodFloorTotal(event));
    expect(amounts.contingency).toBe(minContingency(event.budget));
    expect(BUDGET_CATEGORIES.reduce((s, c) => s + amounts[c], 0)).toBe(event.budget);
  });

  it('gives the rest to contingency when only food and contingency have weight', () => {
    const amounts = balanceBudget(event, { ...zeroAmounts(), food: 0.99, contingency: 0.01 });
    expect(amounts.food + amounts.contingency).toBe(event.budget);
  });

  it('writes a note per line, keeping a note the plan had', () => {
    const lines = budgetLines({ ...zeroAmounts(), food: 4_000, venue: 1_000 }, 10, {
      venue: 'Rooftop hire',
    });
    expect(lines.map((l) => l.category)).toEqual(['venue', 'food']);
    expect(lines[0]?.note).toBe('Rooftop hire');
    expect(lines[1]?.note).toContain(`${formatInr(4_000 / 10)} a guest`);
  });

  it('adds one task per funded line without one, due within the days left', () => {
    const tasks = coverFunded([], { ...zeroAmounts(), decor: 500, food: 100 }, 1);
    expect(tasks.map((t) => t.category)).toEqual(['food', 'decor']);
    for (const t of tasks) expect(t.daysBefore).toBe(1);
  });

  it('caps a long checklist without dropping any line’s only task', () => {
    const many = Array.from({ length: MAX_CHECKLIST_ITEMS + 5 }, (_, i) => ({
      task: `Venue task ${i}`,
      category: 'venue' as const,
      daysBefore: i,
      owner: 'Host',
    }));
    const lone = {
      task: 'Only food task',
      category: 'food' as const,
      daysBefore: 1,
      owner: 'Host',
    };
    const fitted = fitChecklist([...many, lone]);
    expect(fitted).toHaveLength(MAX_CHECKLIST_ITEMS);
    expect(fitted).toContainEqual(lone);
    expect(fitted[0]?.daysBefore).toBeGreaterThanOrEqual(fitted.at(-1)?.daysBefore ?? 0);
  });
});
