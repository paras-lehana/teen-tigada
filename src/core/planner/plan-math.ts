/**
 * Planner arithmetic: days left, the exact rupee split and the schedule layout.
 *
 * Responsibility: the figures every planner rule and offline agent shares (days until the event,
 * the 5% contingency minimum, the food floor, the outdoor quiet hours) and the two exact
 * algorithms: a largest-remainder split that always adds up to the budget to the rupee, and a
 * back-to-back schedule layout that stays inside the allowed hours. Boundary: pure; today's date
 * is passed in, and nothing here decides whether a plan is good (checks.ts does).
 */
import {
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
  clockOf,
  daysBetween,
  minutesOfDay,
  twelveHourClock,
} from '../dates.js';
import {
  BUDGET_CATEGORIES,
  type BudgetCategory,
  type BudgetLine,
  type EventDetails,
  type ScheduleItem,
  type VenueKind,
} from '../schemas/planner.js';
import { type BudgetWeights, EVENT_PROFILES, type ScheduleBlock } from './event-types.js';

/** One figure per budget line: whole rupees in a plan's amounts, shares in a weights row. */
export type BudgetAmounts = Record<BudgetCategory, number>;

/** The usual planning buffer for surprises (extra guests, price rises): at least 5% of the budget. */
export const MIN_CONTINGENCY_SHARE = 0.05;
/**
 * Noise Pollution (Regulation and Control) Rules, 2000: no loudspeaker in the open from 10 PM to
 * 6 AM, so an outdoor programme must sit between these two clock times.
 */
export const QUIET_HOURS_START = 22 * MINUTES_PER_HOUR;
export const QUIET_HOURS_END = 6 * MINUTES_PER_HOUR;
/** The quiet hours as the 24-hour clock times the prompts and rule messages quote. */
export const QUIET_FROM_CLOCK = clockOf(QUIET_HOURS_START);
export const QUIET_UNTIL_CLOCK = clockOf(QUIET_HOURS_END);
/** The same two times in 12-hour words, as the law and the rule messages state them. */
export const QUIET_FROM_12H = twelveHourClock(QUIET_HOURS_START);
export const QUIET_UNTIL_12H = twelveHourClock(QUIET_HOURS_END);
/** Longer than 14 hours, volunteers, vendors and guests run out: the day should be split. */
export const MAX_EVENT_MINUTES = 14 * MINUTES_PER_HOUR;
/** Each block keeps at least this long before scaling, so no block shrinks to nothing. */
export const MIN_BLOCK_MINUTES = 10;
/** No single block is planned longer than four hours; longer ones are clipped first. */
const MAX_BLOCK_MINUTES = 4 * MINUTES_PER_HOUR;
/** A block with no usable times (end not after start) is given half an hour. */
export const DEFAULT_BLOCK_MINUTES = 30;

/**
 * Whole days from `today` to `date` (both YYYY-MM-DD), never below zero.
 * @example
 * daysLeft('2026-12-09', '2026-12-25'); // 16
 */
export function daysLeft(today: string, date: string): number {
  return Math.max(0, daysBetween(today, date));
}

/**
 * The least contingency a budget needs, in whole rupees (rounded up so 5% is really kept).
 * @example
 * minContingency(25_010); // 1251
 */
export function minContingency(budget: number): number {
  return Math.ceil(budget * MIN_CONTINGENCY_SHARE);
}

/**
 * The least the food line may get: the event type's floor per guest times the guests.
 * @example
 * foodFloorTotal({ eventType: 'birthday_party', guests: 40 } as const); // 40 × the birthday floor
 */
export function foodFloorTotal(event: Pick<EventDetails, 'eventType' | 'guests'>): number {
  return EVENT_PROFILES[event.eventType].foodFloorPerGuest * event.guests;
}

/**
 * Zero rupees on every line: the start of every split.
 * @example
 * zeroAmounts().food; // 0
 */
export function zeroAmounts(): BudgetAmounts {
  return {
    venue: 0,
    food: 0,
    decor: 0,
    entertainment: 0,
    logistics: 0,
    printing_gifts: 0,
    contingency: 0,
  };
}

/**
 * Rupees per category, adding up repeated lines.
 * @example
 * amountsByCategory([{ category: 'food', amount: 500, note: 'Lunch' }]).food; // 500
 */
export function amountsByCategory(lines: readonly BudgetLine[]): BudgetAmounts {
  const amounts = zeroAmounts();
  for (const line of lines) amounts[line.category] += line.amount;
  return amounts;
}

/**
 * The plan's total spend.
 * @example
 * budgetTotal([{ category: 'food', amount: 500, note: 'Lunch' }]); // 500
 */
export function budgetTotal(lines: readonly BudgetLine[]): number {
  return lines.reduce((sum, line) => sum + line.amount, 0);
}

/**
 * Splits whole rupees by weights with the largest-remainder method, so the parts add up to
 * `total` exactly: every line takes the floor of its share, then the rupees left over go one each
 * to the lines with the largest fractions (earlier line on a tie). Weights that sum to zero put
 * everything in contingency, the safest place for unplanned money.
 * @example
 * splitByWeights(10, { ...zeroAmounts(), food: 1, venue: 1, decor: 1 }); // venue 4, food 3, decor 3
 */
export function splitByWeights(total: number, weights: BudgetWeights): BudgetAmounts {
  const amounts = zeroAmounts();
  const weightSum = BUDGET_CATEGORIES.reduce((sum, category) => sum + weights[category], 0);
  if (weightSum <= 0) return { ...amounts, contingency: total };
  const shares = BUDGET_CATEGORIES.map((category, index) => {
    const exact = (total * weights[category]) / weightSum;
    amounts[category] = Math.floor(exact);
    return { category, index, fraction: exact - Math.floor(exact) };
  });
  const leftover = total - BUDGET_CATEGORIES.reduce((sum, category) => sum + amounts[category], 0);
  const order = [...shares].sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const share of order.slice(0, leftover)) amounts[share.category] += 1;
  return amounts;
}

/**
 * The clock window a programme may use: the outdoor quiet hours, or the whole day indoors.
 * @example
 * allowedWindow('outdoor'); // { start: 360, end: 1320 }
 */
export function allowedWindow(venue: VenueKind): { readonly start: number; readonly end: number } {
  return venue === 'outdoor'
    ? { start: QUIET_HOURS_END, end: QUIET_HOURS_START }
    : { start: 0, end: MINUTES_PER_DAY - 1 };
}

/**
 * Lays blocks out back to back from `start` (HH:MM), keeping the day within 14 hours and inside
 * the venue's allowed window: blocks are scaled down together when they are too long, and the
 * start moves later or earlier only as far as needed to fit. Boundaries are rounded from running
 * totals, so the blocks still end exactly at the window's edge.
 * @example
 * layoutSchedule([{ title: 'Talk', minutes: 60, owner: 'Host' }], '21:30', 'outdoor');
 * // [{ start: '21:00', end: '22:00', title: 'Talk', owner: 'Host' }]
 */
export function layoutSchedule(
  blocks: readonly ScheduleBlock[],
  start: string,
  venue: VenueKind,
): ScheduleItem[] {
  const window = allowedWindow(venue);
  const minutes = blocks.map((b) =>
    Math.min(MAX_BLOCK_MINUTES, Math.max(MIN_BLOCK_MINUTES, b.minutes)),
  );
  const wanted = minutes.reduce((sum, m) => sum + m, 0);
  const span = Math.min(wanted, MAX_EVENT_MINUTES, window.end - window.start);
  const scale = span / wanted;
  const first = Math.min(Math.max(minutesOfDay(start), window.start), window.end - span);
  let elapsed = 0;
  return blocks.map((b, index) => {
    const from = first + Math.round(elapsed * scale);
    elapsed += minutes[index] ?? 0;
    const to = first + Math.round(elapsed * scale);
    return { start: clockOf(from), end: clockOf(to), title: b.title, owner: b.owner };
  });
}

/**
 * The event's start: the user's time, or the event type's usual start.
 * @example
 * eventStart({ eventType: 'workshop' } as const); // the workshop's usual start
 */
export function eventStart(event: Pick<EventDetails, 'eventType' | 'startTime'>): string {
  return event.startTime ?? EVENT_PROFILES[event.eventType].usualStart;
}
