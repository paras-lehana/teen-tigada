/**
 * Tests for the schedule and checklist rules.
 *
 * Responsibility: each schedule rule (end before start, order, overlap, 14 hours, the outdoor
 * quiet hours) and each checklist rule (already late, funded line without a task) fires on a plan
 * that breaks it and stays silent otherwise. Boundary: pure; plans are the offline draft with one
 * part changed.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../dates.js';
import type { EventPlan, ReviewIssue, ScheduleItem } from '../schemas/planner.js';
import { reviewPlan, uncoveredCategories } from '../planner/checks.js';
import { CATEGORY_LABELS } from '../planner/event-types.js';
import { amountsByCategory } from '../planner/plan-math.js';
import { TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

const event = eventOf({ eventType: 'workshop' });
const plan = goodPlan(event);

function withSchedule(schedule: ScheduleItem[]): EventPlan {
  return { ...plan, schedule };
}

function item(start: string, end: string, title = `Block ${start}`): ScheduleItem {
  return { start, end, title, owner: 'Host' };
}

function issue(issues: readonly ReviewIssue[], id: string): ReviewIssue | undefined {
  return issues.find((found) => found.id === id);
}

describe('schedule rules', () => {
  it.each([
    ['a block that ends when it starts', [item('10:00', '10:00')], 'schedule-end-before-start'],
    ['a block that crosses midnight', [item('23:00', '01:00')], 'schedule-end-before-start'],
    ['blocks out of order', [item('11:00', '12:00'), item('10:00', '11:00')], 'schedule-order'],
    ['overlapping blocks', [item('10:00', '11:00'), item('10:59', '12:00')], 'schedule-overlap'],
  ])('flags %s as high', (_label, schedule, id) => {
    const found = issue(reviewPlan(event, withSchedule(schedule), TODAY), id);
    expect(found).toMatchObject({ area: 'schedule', severity: 'high', fixBy: 'workhorse' });
  });

  it('accepts back-to-back blocks in order', () => {
    const schedule = [item('10:00', '11:00'), item('11:00', '12:00')];
    expect(idsOf(reviewPlan(event, withSchedule(schedule), TODAY))).toEqual([]);
  });

  it('flags a day longer than 14 hours as medium', () => {
    const long = withSchedule([item('06:00', '13:00'), item('13:00', '20:30')]);
    expect(issue(reviewPlan(event, long, TODAY), 'schedule-too-long')).toMatchObject({
      severity: 'medium',
      fixBy: 'workhorse',
    });
    const fine = withSchedule([item('06:00', '13:00'), item('13:00', '20:00')]);
    expect(idsOf(reviewPlan(event, fine, TODAY))).not.toContain('schedule-too-long');
  });

  it('flags an outdoor block in the quiet hours, and leaves the same block alone indoors', () => {
    const outdoor = eventOf({ eventType: 'workshop', venue: 'outdoor' });
    const late = withSchedule([item('20:00', '22:30', 'Band')]);
    const found = issue(reviewPlan(outdoor, late, TODAY), 'schedule-quiet-hours');
    expect(found).toMatchObject({ severity: 'high', fixBy: 'workhorse' });
    expect(found?.message).toContain('"Band"');
    const early = withSchedule([item('05:30', '07:00', 'Yoga')]);
    expect(idsOf(reviewPlan(outdoor, early, TODAY))).toContain('schedule-quiet-hours');
    const edge = withSchedule([item('06:00', '22:00', 'All day')]);
    expect(idsOf(reviewPlan(outdoor, edge, TODAY))).not.toContain('schedule-quiet-hours');
    expect(idsOf(reviewPlan(event, late, TODAY))).not.toContain('schedule-quiet-hours');
  });
});

describe('checklist rules', () => {
  it('flags tasks due before today as high, naming how many days are left', () => {
    const soon = eventOf({ eventType: 'workshop', date: addDaysIso(TODAY, 2) });
    const lateTask = {
      task: 'Book the room',
      category: 'venue',
      daysBefore: 9,
      owner: 'Host',
    } as const;
    const draft = goodPlan(soon);
    const issues = reviewPlan(soon, { ...draft, checklist: [...draft.checklist, lateTask] }, TODAY);
    const found = issue(issues, 'checklist-too-late');
    expect(found).toMatchObject({ severity: 'high', fixBy: 'workhorse', area: 'checklist' });
    expect(found?.message).toContain('2 days are left');
    expect(idsOf(reviewPlan(soon, draft, TODAY))).not.toContain('checklist-too-late');
  });

  it('flags funded budget lines that no task spends', () => {
    const noDecor = { ...plan, checklist: plan.checklist.filter((t) => t.category !== 'decor') };
    const found = issue(reviewPlan(event, noDecor, TODAY), 'checklist-uncovered');
    expect(found).toMatchObject({ severity: 'medium', fixBy: 'workhorse' });
    expect(found?.message).toContain(CATEGORY_LABELS.decor);
    expect(uncoveredCategories({ plan: noDecor, amounts: amountsByCategory(plan.budget) })).toEqual(
      ['decor'],
    );
  });

  it('does not ask for a task for a line with no money', () => {
    const budget = plan.budget.filter((line) => line.category !== 'decor');
    const checklist = plan.checklist.filter((t) => t.category !== 'decor');
    expect(
      uncoveredCategories({ plan: { ...plan, checklist }, amounts: amountsByCategory(budget) }),
    ).toEqual([]);
  });
});
