/**
 * The event clock: which block of the day is on now, which comes next, and the words for both.
 *
 * Responsibility: for a schedule, the event's date, India's date and a clock time, say whether
 * the day is still ahead, today or over, which block runs now (start inclusive, end exclusive) and
 * which starts next, and write that as two short lines a guest or an organiser reads ("Lunch,
 * until 2:00 PM." / "Prize giving at 2:00 PM."). A block whose end is not after its start runs
 * past midnight. Boundary: pure; the date and time are passed in, and the indexes point into the
 * schedule as given, so a caller can mark its own list.
 */
import { MINUTES_PER_DAY, daysBetween, minutesOfDay } from '../dates.js';
import { countOf } from '../format.js';
import { clockWords, indianDate } from '../tools/plan-words.js';

/** Any block with a start and an end (a guest block, a plan's schedule item). */
export interface TimedBlock {
  readonly start: string;
  readonly end: string;
  readonly title: string;
}

/** Where the event's day stands against India's date. */
export type EventDay = 'before' | 'today' | 'after';
/** Where the clock stands within the event day. */
export type LivePhase = 'not_started' | 'running' | 'between' | 'over';

export interface LiveMoment {
  readonly day: EventDay;
  /** Whole days from today to the event: positive before it, negative after it, 0 on the day. */
  readonly daysAway: number;
  readonly phase: LivePhase;
  /** The index of the block on now; -1 when none is. */
  readonly current: number;
  /** The index of the next block to start; -1 when none is left. */
  readonly next: number;
}

/** The two lines of the event clock. */
export interface MomentLines {
  readonly now: string;
  readonly next: string;
}

interface Span {
  readonly index: number;
  readonly from: number;
  readonly to: number;
}

function spansOf(schedule: readonly TimedBlock[]): Span[] {
  return schedule
    .map((block, index) => {
      const from = minutesOfDay(block.start);
      const end = minutesOfDay(block.end);
      return { index, from, to: end > from ? end : end + MINUTES_PER_DAY };
    })
    .sort((a, b) => a.from - b.from || a.index - b.index);
}

function dayOf(daysAway: number): EventDay {
  if (daysAway > 0) return 'before';
  return daysAway < 0 ? 'after' : 'today';
}

/**
 * Where the event stands at `clock` (HH:MM) on `today` (both India's).
 * @example
 * liveMoment(schedule, '2026-12-14', '2026-12-14', '13:20'); // { day: 'today', phase: 'running', current: 3, next: 4, daysAway: 0 }
 */
export function liveMoment(
  schedule: readonly TimedBlock[],
  date: string,
  today: string,
  clock: string,
): LiveMoment {
  const daysAway = daysBetween(today, date);
  const day = dayOf(daysAway);
  const spans = spansOf(schedule);
  const first = spans[0];
  if (day === 'before') {
    return { day, daysAway, phase: 'not_started', current: -1, next: first?.index ?? -1 };
  }
  if (day === 'after') return { day, daysAway, phase: 'over', current: -1, next: -1 };
  const at = minutesOfDay(clock);
  const on = spans.find((span) => span.from <= at && at < span.to);
  const upcoming = spans.find((span) => span.from > at);
  let phase: LivePhase = 'between';
  if (on !== undefined) phase = 'running';
  else if (upcoming === undefined) phase = 'over';
  else if (first !== undefined && at < first.from) phase = 'not_started';
  return { day, daysAway, phase, current: on?.index ?? -1, next: upcoming?.index ?? -1 };
}

function nextLine(block: TimedBlock | undefined): string {
  return block === undefined
    ? 'Nothing more is planned after this.'
    : `${block.title} at ${clockWords(block.start)}.`;
}

/** The "now" line on the event day. */
function nowOnTheDay(schedule: readonly TimedBlock[], moment: LiveMoment): string {
  const block = schedule[moment.current];
  if (block !== undefined) return `${block.title}, until ${clockWords(block.end)}.`;
  if (moment.phase === 'over') return 'The day’s plan is over. Thank you for coming!';
  const upcoming = schedule[moment.next];
  if (moment.phase === 'not_started' && upcoming !== undefined) {
    return `Nothing yet: the day starts at ${clockWords(upcoming.start)}.`;
  }
  return 'A short break between two parts of the day.';
}

/**
 * The event clock's two lines for a moment.
 * @example
 * momentLines(schedule, liveMoment(schedule, date, date, '13:20'), date);
 * // { now: 'Lunch, until 2:00 PM.', next: 'Prize giving at 2:00 PM.' }
 */
export function momentLines(
  schedule: readonly TimedBlock[],
  moment: LiveMoment,
  date: string,
): MomentLines {
  const upcoming = schedule[moment.next];
  if (moment.day === 'before') {
    return {
      now: `The event is on ${indianDate(date)}, in ${countOf(moment.daysAway, 'day')}.`,
      next: upcoming === undefined ? nextLine(undefined) : `It starts with ${nextLine(upcoming)}`,
    };
  }
  if (moment.day === 'after') {
    return { now: `This event was on ${indianDate(date)}.`, next: nextLine(undefined) };
  }
  return { now: nowOnTheDay(schedule, moment), next: nextLine(upcoming) };
}
