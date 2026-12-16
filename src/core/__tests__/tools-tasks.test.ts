/**
 * Tests for the task board.
 *
 * Responsibility: one task per checklist item (ids t1…, due counted back from the event and
 * clamped to today, owner kept, not yet started); approval for booking, paying, contracts and sending
 * to vendors; decor, printing and entertainment wait on the venue and food on the invitations;
 * alerts for overdue, blocked and due-soon tasks with impact and recovery lines; and a WhatsApp
 * reminder. Expected dates come from the date helpers. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso, daysBetween } from '../dates.js';
import { countOf } from '../format.js';
import type { ChecklistItem, EventPlan } from '../schemas/planner.js';
import { type EventTask, reminderText, taskAlerts, tasksFromPlan } from '../tools/tasks.js';
import { EVERY_TYPE, TODAY, eventOf, goodPlan } from './planner-fixtures.js';
import { indianDate } from '../tools/plan-words.js';

const EVENT = eventOf();

function item(
  task: string,
  category: ChecklistItem['category'],
  daysBefore: number,
): ChecklistItem {
  return { task, category, daysBefore, owner: 'Host' };
}

const CHECKLIST: ChecklistItem[] = [
  item('Book the banquet hall', 'venue', 30),
  item('Send invitations and track RSVPs', 'logistics', 25),
  item('Pay the caterer an advance', 'food', 20),
  item('Put up balloons and lights', 'decor', 2),
  item('Send the final headcount to the caterer', 'food', 3),
  item('Sign the contract with the DJ', 'entertainment', 15),
  item('Keep cash aside for surprises', 'contingency', 1),
];
const PLAN: EventPlan = { ...goodPlan(EVENT), checklist: CHECKLIST };
const TASKS = tasksFromPlan(EVENT, PLAN, TODAY);

function byTitle(tasks: readonly EventTask[], start: string): EventTask {
  const found = tasks.find((task) => task.title.startsWith(start));
  if (found === undefined) throw new Error(`no task "${start}"`);
  return found;
}

describe('tasksFromPlan', () => {
  it.each(EVERY_TYPE)('makes one dated task per checklist item ($eventType)', (event) => {
    const plan = goodPlan(event);
    const tasks = tasksFromPlan(event, plan, TODAY);
    expect(tasks.map((task) => task.id)).toEqual(plan.checklist.map((_, index) => `t${index + 1}`));
    plan.checklist.forEach((entry, index) => {
      const due = addDaysIso(event.date, -entry.daysBefore);
      expect(tasks[index]).toMatchObject({
        title: entry.task,
        owner: entry.owner,
        category: entry.category,
        status: 'todo',
        due: due < TODAY ? TODAY : due,
      });
    });
  });

  it('never dates a task before today', () => {
    const today = eventOf({ date: TODAY });
    const tasks = tasksFromPlan(today, goodPlan(today), TODAY);
    expect(tasks.every((task) => task.due === TODAY)).toBe(true);
  });

  it('asks for approval before booking, paying, signing or sending to a vendor', () => {
    const approvals = TASKS.filter((task) => task.needsApproval).map((task) => task.title);
    expect(approvals).toEqual([
      'Book the banquet hall',
      'Pay the caterer an advance',
      'Send the final headcount to the caterer',
      'Sign the contract with the DJ',
    ]);
  });

  it('links decor and entertainment to the venue, and food to the invitations', () => {
    const venue = byTitle(TASKS, 'Book');
    const invites = byTitle(TASKS, 'Send invitations');
    expect(byTitle(TASKS, 'Put up').dependsOn).toEqual([venue.id]);
    expect(byTitle(TASKS, 'Sign').dependsOn).toEqual([venue.id]);
    expect(byTitle(TASKS, 'Pay').dependsOn).toEqual([invites.id]);
    expect(venue.dependsOn).toEqual([]);
    expect(byTitle(TASKS, 'Keep cash').dependsOn).toEqual([]);
  });
});

describe('taskAlerts', () => {
  it('is calm on a fresh board and when everything is done', () => {
    const fresh = taskAlerts(TASKS, TODAY);
    expect(fresh.overdue).toEqual([]);
    expect(fresh.impact).toEqual(['Nothing is late or blocked.']);
    const first = [...TASKS].sort((a, b) => a.due.localeCompare(b.due))[0];
    expect(fresh.recovery).toEqual([
      `On track: the next task is "${first?.title ?? ''}", due ${indianDate(first?.due ?? TODAY)}.`,
    ]);
    const done = TASKS.map((task) => ({ ...task, status: 'done' as const }));
    expect(taskAlerts(done, EVENT.date).recovery).toEqual(['Every task is done.']);
  });

  it('flags overdue work, what it blocks, and how to recover', () => {
    const venue = byTitle(TASKS, 'Book');
    const later = addDaysIso(venue.due, 2);
    const alerts = taskAlerts(TASKS, later);
    expect(alerts.overdue.map((task) => task.id)).toContain(venue.id);
    expect(alerts.blocked.map((task) => task.id)).toEqual(
      expect.arrayContaining([byTitle(TASKS, 'Sign').id, byTitle(TASKS, 'Put up').id]),
    );
    expect(alerts.impact[0]).toBe(
      `"${venue.title}" is ${countOf(daysBetween(venue.due, later), 'day')} late; 2 tasks wait on it.`,
    );
    expect(alerts.recovery[0]).toContain(`Do "${venue.title}"`);
    expect(alerts.recovery.join(' ')).toContain(
      `Finish "${venue.title}" first; it unblocks 2 tasks.`,
    );
    expect(alerts.recovery.join(' ')).toContain('Approve');
  });

  it('lists work due within three days and a task marked blocked by hand', () => {
    const cash = byTitle(TASKS, 'Keep cash');
    const day = addDaysIso(EVENT.date, -3);
    const marked = TASKS.map((task) => {
      if (task.id === cash.id) return { ...task, status: 'blocked' as const };
      return task.due < day ? { ...task, status: 'done' as const } : task;
    });
    const alerts = taskAlerts(marked, day);
    expect(alerts.overdue).toEqual([]);
    expect(alerts.blocked.map((task) => task.id)).toEqual([cash.id]);
    expect(alerts.dueSoon.map((task) => task.title)).toEqual([
      'Put up balloons and lights',
      'Send the final headcount to the caterer',
      'Keep cash aside for surprises',
    ]);
    expect(alerts.dueSoon.every((task) => daysBetween(day, task.due) <= 3)).toBe(true);
    expect(alerts.impact[1]).toBe('3 tasks are due in the next 3 days.');
    expect(alerts.impact.join(' ')).toContain(`"${cash.title}" is marked blocked; ask Host`);
    const recovery = alerts.recovery.join(' ');
    expect(recovery).toContain(`Remind yourself to do "${alerts.dueSoon[0]?.title ?? ''}"`);
    expect(recovery).not.toContain('Send a reminder to Host');
  });

  it('sends reminders to the other owners and keeps the host’s own as "Remind yourself"', () => {
    const day = addDaysIso(EVENT.date, -3);
    const shared = TASKS.map((task) =>
      task.title.startsWith('Put up') ? { ...task, owner: 'Decorator' } : task,
    );
    const recovery = taskAlerts(shared, day).recovery;
    expect(recovery).toContain('Send a reminder to Decorator.');
    expect(recovery.join(' ')).toContain('Remind yourself to do "Send the final headcount');
  });
});

describe('reminderText', () => {
  it('writes a WhatsApp reminder with the due date, owner and approval note', () => {
    const pay = byTitle(TASKS, 'Pay');
    const text = reminderText(pay, EVENT);
    expect(text).toContain(`"${pay.title}" is due ${indianDate(pay.due)}`);
    expect(text).toContain(`Owner: ${pay.owner}.`);
    expect(text).toContain(indianDate(EVENT.date));
    expect(text).toContain('approval');
    expect(text).toContain(`after task ${pay.dependsOn.join(', ')}`);
    expect(reminderText(byTitle(TASKS, 'Keep cash'), EVENT)).not.toContain('approval');
  });
});
