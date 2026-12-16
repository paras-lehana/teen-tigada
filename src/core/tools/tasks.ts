/**
 * Tasks: the plan's checklist as dated, owned, linked tasks, with alerts and reminders.
 *
 * Responsibility: turn each checklist item into a task (id t1…, a due date counted back from the
 * event and never before today, its owner, whether it needs approval because it books, pays,
 * signs or orders from a vendor, and what it waits on: decor, printing and entertainment after
 * the venue, food after the invitations); then, for any set of tasks and today, say what is
 * overdue, blocked or due soon with the Devil's Advocate's impact and the Workhorse's recovery
 * (the host's own tasks say "Remind yourself"), and write a WhatsApp reminder.
 * Boundary: pure; statuses are changed by the caller.
 */
import { addDaysIso, daysBetween } from '../dates.js';
import { countOf } from '../format.js';
import { EVENT_TYPE_LABELS } from '../planner/event-type-labels.js';
import type { BudgetCategory, EventDetails, EventPlan } from '../schemas/planner.js';
import { indianDate } from './plan-words.js';

export const TASK_STATUSES = ['todo', 'doing', 'done', 'blocked'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** One task from the plan's checklist. */
export interface EventTask {
  readonly id: string;
  readonly title: string;
  readonly owner: string;
  /** YYYY-MM-DD, never before the day the tasks were made. */
  readonly due: string;
  readonly category: BudgetCategory;
  /** Ids of the tasks that must be done first. */
  readonly dependsOn: string[];
  readonly status: TaskStatus;
  /** Booking, paying, signing or ordering from a vendor: the host approves first. */
  readonly needsApproval: boolean;
}

/** What needs attention today. */
export interface TaskAlerts {
  readonly overdue: EventTask[];
  readonly blocked: EventTask[];
  /** Due today or within the next three days. */
  readonly dueSoon: EventTask[];
  /** The Devil's Advocate: what slipping costs. */
  readonly impact: string[];
  /** The Workhorse: what to do next. */
  readonly recovery: string[];
}

/** A task due within this many days is "due soon". */
const DUE_SOON_DAYS = 3;
const MAX_ALERT_LINES = 5;
const MAX_NAMED = 3;
/** The person using the app owns these tasks: "Remind yourself", not "Send a reminder to Host". */
const HOST_OWNER = /^(?:the )?host$|^you$/i;

/** Words that commit money or a vendor. */
const APPROVAL_PATTERN =
  /\b(?:book(?:s|ed|ing)?|pay(?:s|ing|ment)?|paid|contracts?|advance|deposits?|orders?|ordering|hire|hiring|buy|purchase|sign(?:ed)?\s+(?:the\s+)?(?:contract|agreement))\b|\bsend\b.{0,40}\b(?:vendor|caterer|decorator|printer|supplier)s?\b/i;
/** Tasks that settle the guest count, which the food order waits on. */
const INVITE_PATTERN =
  /invit|rsvp|sign-?ups?|registration|guest count|joining details|confirm(?:ed)? (?:the )?count/i;
/** Lines that cannot be booked before the venue is fixed. */
const AFTER_VENUE: ReadonlySet<BudgetCategory> = new Set([
  'decor',
  'printing_gifts',
  'entertainment',
]);

type Draft = Omit<EventTask, 'dependsOn' | 'status' | 'needsApproval'>;

function dependencies(task: Draft, all: readonly Draft[]): string[] {
  const before = (other: Draft): boolean => other.id !== task.id && other.due <= task.due;
  if (AFTER_VENUE.has(task.category)) {
    const venue = all.find((other) => other.category === 'venue' && before(other));
    return venue === undefined ? [] : [venue.id];
  }
  if (task.category !== 'food') return [];
  return all
    .filter(
      (other) => other.category !== 'food' && INVITE_PATTERN.test(other.title) && before(other),
    )
    .map((other) => other.id);
}

/**
 * The checklist as tasks: due dates counted back from the event (never before today), the
 * approval flag and the simple dependencies; every task starts not yet begun.
 * @example
 * tasksFromPlan(event, plan, '2026-12-14')[0].id; // 't1'
 */
export function tasksFromPlan(event: EventDetails, plan: EventPlan, today: string): EventTask[] {
  const drafts: Draft[] = plan.checklist.map((item, index) => {
    const due = addDaysIso(event.date, -item.daysBefore);
    return {
      id: `t${index + 1}`,
      title: item.task,
      owner: item.owner,
      due: due < today ? today : due,
      category: item.category,
    };
  });
  return drafts.map((draft): EventTask => ({
    ...draft,
    dependsOn: dependencies(draft, drafts),
    status: 'todo',
    needsApproval: APPROVAL_PATTERN.test(draft.title),
  }));
}

function isOpen(task: EventTask | undefined): task is EventTask {
  return task !== undefined && task.status !== 'done';
}

/** Open tasks a task waits on. */
function waitingOn(task: EventTask, byId: ReadonlyMap<string, EventTask>): EventTask[] {
  return task.dependsOn.map((id) => byId.get(id)).filter(isOpen);
}

function quoted(tasks: readonly EventTask[]): string {
  return tasks
    .slice(0, MAX_NAMED)
    .map((task) => `"${task.title}"`)
    .join(', ');
}

interface AlertParts {
  readonly tasks: readonly EventTask[];
  readonly overdue: readonly EventTask[];
  readonly blocked: readonly EventTask[];
  readonly dueSoon: readonly EventTask[];
  readonly byId: ReadonlyMap<string, EventTask>;
  readonly today: string;
}

function dependents(task: EventTask, tasks: readonly EventTask[]): EventTask[] {
  return tasks.filter((other) => isOpen(other) && other.dependsOn.includes(task.id));
}

function lateLine(task: EventTask, parts: AlertParts): string {
  const days = countOf(daysBetween(task.due, parts.today), 'day');
  const waiting = dependents(task, parts.tasks).length;
  const knock =
    waiting > 0 ? `; ${countOf(waiting, 'task')} ${waiting === 1 ? 'waits' : 'wait'} on it` : '';
  return `"${task.title}" is ${days} late${knock}.`;
}

function blockedLine(task: EventTask, parts: AlertParts): string {
  const [first] = waitingOn(task, parts.byId);
  return first === undefined
    ? `"${task.title}" is marked blocked; ask ${task.owner} what it is waiting for.`
    : `"${task.title}" cannot move until "${first.title}" is done.`;
}

function impactLines(parts: AlertParts): string[] {
  const { overdue, blocked, dueSoon } = parts;
  const urgent = [...overdue, ...dueSoon].filter((task) => task.needsApproval).length;
  const lines = [
    ...overdue.slice(0, MAX_NAMED).map((task) => lateLine(task, parts)),
    ...blocked.slice(0, 2).map((task) => blockedLine(task, parts)),
    ...(dueSoon.length > 0
      ? [
          `${countOf(dueSoon.length, 'task')} ${dueSoon.length === 1 ? 'is' : 'are'} due in the next ${DUE_SOON_DAYS} days.`,
        ]
      : []),
    ...(urgent > 0
      ? [
          `${countOf(urgent, 'urgent task')} ${urgent === 1 ? 'needs' : 'need'} your approval before anyone books or pays.`,
        ]
      : []),
  ];
  return lines.length > 0 ? lines.slice(0, MAX_ALERT_LINES) : ['Nothing is late or blocked.'];
}

function unblockLine(parts: AlertParts): string[] {
  const holder = parts.blocked.flatMap((task) => waitingOn(task, parts.byId))[0];
  if (holder === undefined) return [];
  const count = dependents(holder, parts.tasks).length;
  return [`Finish "${holder.title}" first; it unblocks ${countOf(count, 'task')}.`];
}

function nextLine(parts: AlertParts): string {
  const next = [...parts.tasks].filter(isOpen).sort((a, b) => a.due.localeCompare(b.due))[0];
  return next === undefined
    ? 'Every task is done.'
    : `On track: the next task is "${next.title}", due ${indianDate(next.due)}.`;
}

function recoveryLines(parts: AlertParts): string[] {
  const { overdue, dueSoon } = parts;
  const late = [...overdue].sort((a, b) => a.due.localeCompare(b.due));
  const approvals = [...late, ...dueSoon].filter((task) => task.needsApproval);
  const yours = dueSoon.filter((task) => HOST_OWNER.test(task.owner));
  const owners = [...new Set(dueSoon.map((task) => task.owner))].filter(
    (owner) => !HOST_OWNER.test(owner),
  );
  const lines = [
    ...(late.length > 0 ? [`Do ${quoted(late)} today, in that order.`] : []),
    ...unblockLine(parts),
    ...(approvals.length > 0
      ? [`Approve ${quoted(approvals)} so the owners can book and pay.`]
      : []),
    ...(owners.length > 0 ? [`Send a reminder to ${owners.slice(0, MAX_NAMED).join(', ')}.`] : []),
    ...(yours.length > 0 ? [`Remind yourself to do ${quoted(yours)}.`] : []),
  ];
  return lines.length > 0 ? lines.slice(0, MAX_ALERT_LINES) : [nextLine(parts)];
}

/**
 * What needs attention today: overdue, blocked and due-soon tasks, with impact and recovery.
 * @example
 * taskAlerts(tasks, '2026-12-14').impact; // ['Nothing is late or blocked.'] on a fresh plan
 */
export function taskAlerts(tasks: readonly EventTask[], today: string): TaskAlerts {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const open = tasks.filter(isOpen);
  const overdue = open.filter((task) => task.due < today);
  // A task the host marked blocked comes first: someone already said it is stuck.
  const blocked = open
    .filter((task) => {
      const waiting = waitingOn(task, byId);
      return (
        task.status === 'blocked' ||
        waiting.some((other) => other.due < today) ||
        (task.due < today && waiting.length > 0)
      );
    })
    .sort((a, b) => Number(b.status === 'blocked') - Number(a.status === 'blocked'));
  const dueSoon = open.filter(
    (task) => task.due >= today && daysBetween(today, task.due) <= DUE_SOON_DAYS,
  );
  const parts = { tasks, overdue, blocked, dueSoon, byId, today };
  return { overdue, blocked, dueSoon, impact: impactLines(parts), recovery: recoveryLines(parts) };
}

/**
 * A WhatsApp-ready reminder for one task.
 * @example
 * reminderText(task, event); // 'Reminder: "Book the hall" is due Wed, 13 Jan 2027.\n…'
 */
export function reminderText(task: EventTask, event: EventDetails): string {
  const label = EVENT_TYPE_LABELS[event.eventType].toLowerCase();
  return [
    `Reminder: "${task.title}" is due ${indianDate(task.due)}.`,
    `Owner: ${task.owner}. It is for the ${label} on ${indianDate(event.date)}.`,
    ...(task.needsApproval ? ['Please get approval before booking or paying.'] : []),
    ...(task.dependsOn.length > 0 ? [`Do it after task ${task.dependsOn.join(', ')}.`] : []),
    'Reply DONE when it is finished.',
  ].join('\n');
}
