/**
 * Schedule rules: is the event day possible, in order and within the law?
 *
 * Responsibility: catch blocks that end before they start, blocks listed out of order, blocks
 * that overlap, a day longer than 14 hours, and an outdoor block inside the quiet hours (India's
 * Noise Pollution (Regulation and Control) Rules, 2000 bar loudspeakers in the open from 10 PM
 * to 6 AM). Boundary: pure rules over a `RuleContext`; times are same-day HH:MM, so a block that
 * crosses midnight counts as ending before it starts.
 */
import { roundTo } from '../format.js';
import { MINUTES_PER_HOUR, minutesOfDay } from '../schemas/common.js';
import type { ScheduleItem } from '../schemas/planner.js';
import {
  MAX_EVENT_MINUTES,
  QUIET_FROM_12H,
  QUIET_FROM_CLOCK,
  QUIET_HOURS_END,
  QUIET_HOURS_START,
  QUIET_UNTIL_12H,
  QUIET_UNTIL_CLOCK,
} from './plan-math.js';
import { type Rule, ruleIssue } from './rule-issue.js';

interface Timed {
  readonly item: ScheduleItem;
  readonly from: number;
  readonly to: number;
}

function timed(items: readonly ScheduleItem[]): Timed[] {
  return items.map((item) => ({
    item,
    from: minutesOfDay(item.start),
    to: minutesOfDay(item.end),
  }));
}

/** The first neighbouring pair (in list order) for which `test` holds. */
function firstPair(
  list: readonly Timed[],
  test: (earlier: Timed, later: Timed) => boolean,
): readonly [Timed, Timed] | undefined {
  let previous: Timed | undefined;
  for (const next of list) {
    if (previous !== undefined && test(previous, next)) return [previous, next];
    previous = next;
  }
  return undefined;
}

const endBeforeStartRule: Rule = ({ plan }) => {
  const bad = timed(plan.schedule).find(({ from, to }) => to <= from);
  if (bad === undefined) return undefined;
  return ruleIssue({
    id: 'schedule-end-before-start',
    area: 'schedule',
    severity: 'high',
    fixBy: 'workhorse',
    message: `"${bad.item.title}" ends at ${bad.item.end}, not after it starts at ${bad.item.start}.`,
    fix: 'Give every block an end time later than its start, on the same day.',
  });
};

const orderRule: Rule = ({ plan }) => {
  const pair = firstPair(timed(plan.schedule), (earlier, later) => later.from < earlier.from);
  if (pair === undefined) return undefined;
  const [, bad] = pair;
  return ruleIssue({
    id: 'schedule-order',
    area: 'schedule',
    severity: 'high',
    fixBy: 'workhorse',
    message: `"${bad.item.title}" at ${bad.item.start} is listed after a block that starts later.`,
    fix: 'List the blocks in time order.',
  });
};

const overlapRule: Rule = ({ plan }) => {
  const sorted = timed(plan.schedule).sort((a, b) => a.from - b.from);
  const pair = firstPair(sorted, (before, after) => after.from < before.to);
  if (pair === undefined) return undefined;
  const [earlier, later] = pair;
  return ruleIssue({
    id: 'schedule-overlap',
    area: 'schedule',
    severity: 'high',
    fixBy: 'workhorse',
    message: `"${later.item.title}" starts at ${later.item.start}, before "${earlier.item.title}" ends at ${earlier.item.end}.`,
    fix: 'Move blocks so each one starts when the one before it ends.',
  });
};

const lengthRule: Rule = ({ plan }) => {
  const blocks = timed(plan.schedule);
  const span = Math.max(...blocks.map((b) => b.to)) - Math.min(...blocks.map((b) => b.from));
  if (span <= MAX_EVENT_MINUTES) return undefined;
  return ruleIssue({
    id: 'schedule-too-long',
    area: 'schedule',
    severity: 'medium',
    fixBy: 'workhorse',
    message: `The day runs ${roundTo(span / MINUTES_PER_HOUR, 1)} hours, longer than ${MAX_EVENT_MINUTES / MINUTES_PER_HOUR}.`,
    fix: `Trim or drop blocks so the day is ${MAX_EVENT_MINUTES / MINUTES_PER_HOUR} hours or less.`,
  });
};

const quietHoursRule: Rule = ({ event, plan }) => {
  if (event.venue !== 'outdoor') return undefined;
  const bad = timed(plan.schedule).find(
    ({ from, to }) => from < QUIET_HOURS_END || to > QUIET_HOURS_START,
  );
  if (bad === undefined) return undefined;
  return ruleIssue({
    id: 'schedule-quiet-hours',
    area: 'schedule',
    severity: 'high',
    fixBy: 'workhorse',
    message: `"${bad.item.title}" runs outside ${QUIET_UNTIL_CLOCK} to ${QUIET_FROM_CLOCK}; loudspeakers in the open are barred from ${QUIET_FROM_12H} to ${QUIET_UNTIL_12H}.`,
    fix: `End every outdoor block by ${QUIET_FROM_CLOCK} (Noise Pollution Rules, 2000) or move the late part indoors.`,
  });
};

/** The schedule rules, in the order their issues are shown. */
export const SCHEDULE_RULES: readonly Rule[] = [
  endBeforeStartRule,
  orderRule,
  overlapRule,
  lengthRule,
  quietHoursRule,
];
