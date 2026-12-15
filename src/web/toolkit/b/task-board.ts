/**
 * The task board's state: each task's status and approval, the approval rule, the due-week
 * groups, and a copy kept in this browser tab.
 *
 * Responsibility: start from core's tasksFromPlan, apply the reader's status changes and
 * approvals, refuse "Done" for a booking or payment the host has not approved (a person stays in
 * the loop), move a done task back to "Doing" when its approval is taken back, group tasks by the
 * Monday of their due week, and keep the board in sessionStorage under a key made from the plan,
 * so a reload of the same plan keeps it. Boundary: no markup; the tasks, alerts and reminders
 * are core's (tools/tasks.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { addDaysIso, utcMidnight } from '../../../core/dates.js';
import { STORAGE_PREFIX } from '../../../core/product.js';
import {
  type EventTask,
  TASK_STATUSES,
  type TaskStatus,
  tasksFromPlan,
} from '../../../core/tools/tasks.js';
import type { TrioResult } from '../../planner/orchestrate.js';

export const TASK_STATUS_WORDS: Readonly<Record<TaskStatus, string>> = {
  todo: 'To do',
  doing: 'Doing',
  done: 'Done',
  blocked: 'Blocked',
};

/** Why a booking or payment cannot be marked done before the host approves it. */
export const APPROVE_FIRST_WORDS =
  'Approve it first: it books or pays for something, so the host says yes before it counts as done.';

const boardSchema = z.object({
  statuses: z.record(z.string(), z.enum(TASK_STATUSES)),
  approved: z.array(z.string()),
});
type BoardState = z.infer<typeof boardSchema>;
const EMPTY_BOARD: BoardState = { statuses: {}, approved: [] };

const DAYS_IN_WEEK = 7;
/** getUTCDay() is 0 on Sunday; a week here starts on Monday, as Indian wall calendars print it. */
const SUNDAY_TO_MONDAY = 6;

/**
 * The storage key of a plan's board: the event and checklist themselves, so the same plan finds
 * its board again and a changed plan starts a fresh one (a few KB in this tab's storage).
 * @example
 * boardKey(result); // 'teen-tigada-tasks:[{"eventType":"birthday",…},[…]]'
 */
export function boardKey(result: TrioResult): string {
  return `${STORAGE_PREFIX}-tasks:${JSON.stringify([result.event, result.plan.checklist])}`;
}

function loadBoard(key: string): BoardState {
  try {
    const saved = window.sessionStorage.getItem(key);
    const parsed = boardSchema.safeParse(saved === null ? undefined : JSON.parse(saved));
    return parsed.success ? parsed.data : EMPTY_BOARD;
  } catch {
    // Blocked storage or a damaged copy: start the board afresh.
    return EMPTY_BOARD;
  }
}

function saveBoard(key: string, state: BoardState): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Blocked or full storage: the board still works for this visit.
  }
}

/**
 * A select's value as a status, or undefined for anything else.
 * @example
 * statusFrom('doing'); // 'doing'
 */
export function statusFrom(value: string): TaskStatus | undefined {
  return TASK_STATUSES.find((status) => status === value);
}

/** The outcome of a status change: done, or refused with the reason. */
export interface StatusChange {
  readonly ok: boolean;
  readonly words: string;
}

export interface TaskBoard {
  /** Core's tasks with the reader's statuses. */
  readonly tasks: readonly EventTask[];
  readonly isApproved: (task: EventTask) => boolean;
  readonly setStatus: (task: EventTask, status: TaskStatus) => StatusChange;
  /** Approves or takes the approval back; returns the words to announce. */
  readonly toggleApproval: (task: EventTask) => string;
}

function withApproval(state: BoardState, id: string, on: boolean): BoardState {
  if (on) return { ...state, approved: [...state.approved, id] };
  const approved = state.approved.filter((other) => other !== id);
  const done = state.statuses[id] === 'done';
  return { approved, statuses: done ? { ...state.statuses, [id]: 'doing' } : state.statuses };
}

/**
 * The board for one plan; `key` is boardKey(result).
 * @example
 * const board = useTaskBoard(result, boardKey(result));
 */
export function useTaskBoard(result: TrioResult, key: string): TaskBoard {
  const base = useMemo(() => tasksFromPlan(result.event, result.plan, result.today), [result]);
  const [state, setState] = useState<BoardState>(() => loadBoard(key));
  useEffect(() => {
    saveBoard(key, state);
  }, [key, state]);
  const approved = new Set(state.approved);
  const tasks = base.map((task) => ({ ...task, status: state.statuses[task.id] ?? task.status }));

  function setStatus(task: EventTask, status: TaskStatus): StatusChange {
    if (status === 'done' && task.needsApproval && !approved.has(task.id)) {
      return { ok: false, words: APPROVE_FIRST_WORDS };
    }
    setState((now) => ({ ...now, statuses: { ...now.statuses, [task.id]: status } }));
    return { ok: true, words: `“${task.title}” is now ${TASK_STATUS_WORDS[status]}.` };
  }

  function toggleApproval(task: EventTask): string {
    const was = approved.has(task.id);
    setState((now) => withApproval(now, task.id, !was));
    if (!was) return `Approved “${task.title}”.`;
    return task.status === 'done'
      ? `Approval taken back, so “${task.title}” is back to Doing.`
      : `Approval taken back for “${task.title}”.`;
  }

  return { tasks, isApproved: (task) => approved.has(task.id), setStatus, toggleApproval };
}

/** One due week of the board, named by its Monday. */
export interface WeekGroup {
  readonly monday: string;
  readonly tasks: readonly EventTask[];
}

/**
 * The Monday of a date's week.
 * @example
 * weekOf('2026-12-17'); // '2026-12-14'
 */
export function weekOf(isoDate: string): string {
  const weekday = new Date(utcMidnight(isoDate)).getUTCDay();
  return addDaysIso(isoDate, -((weekday + SUNDAY_TO_MONDAY) % DAYS_IN_WEEK));
}

/**
 * Tasks by due week, earliest first; inside a week by due date, then by id.
 * @example
 * groupByWeek(tasks)[0].monday; // '2026-12-14'
 */
export function groupByWeek(tasks: readonly EventTask[]): WeekGroup[] {
  const sorted = [...tasks].sort(
    (a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id, 'en', { numeric: true }),
  );
  const weeks = new Map<string, EventTask[]>();
  for (const task of sorted) {
    const monday = weekOf(task.due);
    weeks.set(monday, [...(weeks.get(monday) ?? []), task]);
  }
  return [...weeks].map(([monday, list]) => ({ monday, tasks: list }));
}
