/**
 * The volunteer crew for an event kit: how many, in which roles, on which shift, doing what.
 *
 * Responsibility: one volunteer per about 25 guests (at least two), split across four roles
 * (registration desk, stage and programme, food and water, safety and guest help) by fixed
 * shares with the largest-remainder method, so the counts add up exactly; a role left with no one
 * is folded into its partner (food into registration, safety into stage). Each role's shift and
 * tasks come from the schedule blocks it covers. Boundary: pure; event-kit.ts assembles the kit.
 */
import { clockOf, minutesOfDay } from '../dates.js';
import { QUIET_FROM_12H } from '../planner/plan-math.js';
import type { EventDetails, EventPlan, ScheduleItem } from '../schemas/planner.js';
import { MEAL_PATTERN, clockWords } from './plan-words.js';

/** One volunteer role in the kit. */
export interface VolunteerRole {
  readonly role: string;
  readonly count: number;
  /** "5:30 PM to 9:30 PM" */
  readonly shift: string;
  readonly tasks: string[];
}

/** One volunteer per this many guests, and never fewer than two. */
export const GUESTS_PER_VOLUNTEER = 25;
export const MIN_VOLUNTEERS = 2;
const MAX_ROLE_TASKS = 6;
const MAX_BLOCK_TASKS = 4;

interface RoleSpec {
  readonly role: string;
  /** Tenths of the crew; the four add up to ten. */
  readonly tenths: number;
  /** True when the role covers the whole day rather than certain blocks. */
  readonly wholeDay: boolean;
  /** Minutes before its first block the role arrives (and, for a whole-day role, stays after). */
  readonly early: number;
  readonly fixed: readonly string[];
  /** The role this one folds into when it gets no volunteer. */
  readonly partner: number;
}

const REGISTRATION = /registration|check-in|arriv|welcome|gates/i;
const ROLES: readonly RoleSpec[] = [
  {
    role: 'Registration desk',
    tenths: 3,
    wholeDay: false,
    early: 30,
    fixed: ['Greet guests and check names against the list.'],
    partner: 0,
  },
  { role: 'Stage and programme', tenths: 3, wholeDay: false, early: 15, fixed: [], partner: 1 },
  {
    role: 'Food and water',
    tenths: 2,
    wholeDay: false,
    early: 15,
    fixed: ['Keep drinking water filled through the event.'],
    partner: 0,
  },
  {
    role: 'Safety and guest help',
    tenths: 2,
    wholeDay: true,
    early: 30,
    fixed: [
      'Keep exits and the first-aid kit clear.',
      'Help elders, children and anyone who needs a hand.',
    ],
    partner: 1,
  },
];

/** A role before its shift is written: the minutes it covers. */
interface Draft {
  readonly role: string;
  readonly count: number;
  readonly from: number;
  readonly to: number;
  readonly tasks: string[];
}

/**
 * How many volunteers an event needs.
 * @example
 * volunteerCount(60); // 3
 */
export function volunteerCount(guests: number): number {
  return Math.max(MIN_VOLUNTEERS, Math.ceil(guests / GUESTS_PER_VOLUNTEER));
}

/** Whole volunteers per role by the largest-remainder method (earlier role on a tie). */
function splitCount(total: number): number[] {
  const counts = ROLES.map((spec) => Math.floor((total * spec.tenths) / 10));
  const left = total - counts.reduce((sum, count) => sum + count, 0);
  const order = ROLES.map((spec, index) => ({ index, rest: (total * spec.tenths) % 10 })).sort(
    (a, b) => b.rest - a.rest || a.index - b.index,
  );
  for (const { index } of order.slice(0, left)) counts[index] = (counts[index] ?? 0) + 1;
  return counts;
}

/** Which role runs each block: registration or food when the block says so, else the stage. */
function ownerRole(item: ScheduleItem): number {
  const text = `${item.title} ${item.owner}`;
  if (REGISTRATION.test(text)) return 0;
  return MEAL_PATTERN.test(text) ? 2 : 1;
}

function blockTask(item: ScheduleItem): string {
  return `Run "${item.title}" (${clockWords(item.start)} to ${clockWords(item.end)}).`;
}

function draftFor(spec: RoleSpec, index: number, event: EventDetails, plan: EventPlan): Draft {
  const own = plan.schedule.filter((item) => ownerRole(item) === index);
  const blocks = spec.wholeDay || own.length === 0 ? plan.schedule : own;
  const outdoor =
    spec.wholeDay && event.venue === 'outdoor'
      ? [`Watch the weather, and make sure the sound stops by ${QUIET_FROM_12H}.`]
      : [];
  const from = Math.min(...blocks.map((item) => minutesOfDay(item.start))) - spec.early;
  const to = Math.max(...blocks.map((item) => minutesOfDay(item.end)));
  return {
    role: spec.role,
    count: 0,
    from: Math.max(0, from),
    to: spec.wholeDay ? to + spec.early : to,
    tasks: [
      ...(spec.wholeDay ? [] : own.slice(0, MAX_BLOCK_TASKS).map(blockTask)),
      ...spec.fixed,
      ...outdoor,
    ],
  };
}

function fold(role: Draft, folded: readonly Draft[]): Draft {
  if (folded.length === 0) return role;
  return {
    role: [role.role, ...folded.map((other) => other.role.toLowerCase())].join(', '),
    count: role.count,
    from: Math.min(role.from, ...folded.map((other) => other.from)),
    to: Math.max(role.to, ...folded.map((other) => other.to)),
    tasks: [...role.tasks, ...folded.flatMap((other) => other.tasks)].slice(0, MAX_ROLE_TASKS),
  };
}

/**
 * The crew: roles with counts that add up to `volunteerCount(guests)`, shifts and tasks.
 * @example
 * volunteerRoles(event, plan).reduce((sum, role) => sum + role.count, 0); // volunteerCount(event.guests)
 */
export function volunteerRoles(event: EventDetails, plan: EventPlan): VolunteerRole[] {
  const counts = splitCount(volunteerCount(event.guests));
  const drafts = ROLES.map((spec, index) => ({
    ...draftFor(spec, index, event, plan),
    count: counts[index] ?? 0,
  }));
  return drafts.flatMap((draft, index) => {
    if (draft.count === 0) return [];
    const role = fold(
      draft,
      drafts.filter((other, at) => other.count === 0 && ROLES[at]?.partner === index),
    );
    const shift = `${clockWords(clockOf(role.from))} to ${clockWords(clockOf(role.to))}`;
    return [{ role: role.role, count: role.count, shift, tasks: role.tasks }];
  });
}
