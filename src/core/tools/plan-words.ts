/**
 * Plain words for plan facts, shared by the plan tools.
 *
 * Responsibility: a date as Indian readers write it ("Sat, 20 Jan 2027"), a clock time with its
 * minutes ("2:30 PM"), the month names the change parser reads, the meal-block test, the block a
 * person means by a word ("lunch", "the DJ"), and a before/after reader for two schedules
 * ("Lunch" now starts at 1:00 PM, was 12:15 PM).
 * Boundary: pure formatting and lookup; nothing here judges or changes a plan.
 */
import {
  MINUTES_PER_HOUR,
  minutesOfDay,
  twelveHourClock,
  twoDigits,
  utcMidnight,
} from '../dates.js';
import type { ScheduleItem } from '../schemas/planner.js';

/** Month names as a date line shows them; the parser matches typed months by these prefixes. */
export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** A block that serves food or drink: guests wait on it, and the caterer must hear of any move. */
export const MEAL_PATTERN = /lunch|dinner|meal|snack|tea|food|breakfast|drinks|caterer/i;

/** At most this many schedule changes are spelled out; the rest are counted. */
const MAX_SCHEDULE_LINES = 4;

/**
 * A YYYY-MM-DD date as "Sat, 20 Jan 2027".
 * @example
 * indianDate('2027-01-20'); // 'Wed, 20 Jan 2027'
 */
export function indianDate(isoDate: string): string {
  const day = new Date(utcMidnight(isoDate));
  const weekday = WEEKDAY_NAMES[day.getUTCDay()] ?? '';
  const month = MONTH_NAMES[day.getUTCMonth()] ?? '';
  return `${weekday}, ${day.getUTCDate()} ${month} ${day.getUTCFullYear()}`;
}

/**
 * An HH:MM time in 12-hour words with its minutes.
 * @example
 * clockWords('14:30'); // '2:30 PM'
 * clockWords('00:05'); // '12:05 AM'
 */
export function clockWords(hhmm: string): string {
  const minutes = minutesOfDay(hhmm);
  const [hour = '', half = ''] = twelveHourClock(minutes).split(' ');
  return `${hour}:${twoDigits(minutes % MINUTES_PER_HOUR)} ${half}`;
}

/**
 * The text with its first letter in capitals, to start a sentence with a label.
 * @example
 * capitalised('printing and gifts'); // 'Printing and gifts'
 */
export function capitalised(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/**
 * True when a block serves food or drink (by its title or its owner).
 * @example
 * isMealBlock({ start: '13:00', end: '14:00', title: 'Lunch', owner: 'Caterer' }); // true
 */
export function isMealBlock(item: Pick<ScheduleItem, 'title' | 'owner'>): boolean {
  return MEAL_PATTERN.test(`${item.title} ${item.owner}`);
}

/** Words shorter than this are too common ("the", "of") to pick a block by. */
const MIN_MATCH_WORD = 3;

/**
 * The index of the block a person means: the first whose title contains the words, else whose
 * owner does ("the DJ"), else whose title contains any longer word of them; -1 when none does.
 * @example
 * findBlock(plan.schedule, 'lunch'); // the index of "Lunch break"
 */
export function findBlock(schedule: readonly ScheduleItem[], match: string): number {
  const needle = match.trim().toLowerCase();
  if (needle === '') return -1;
  // A title that starts with the words ("Tea break" for "tea") beats one that only contains them.
  const byStart = schedule.findIndex((item) => item.title.toLowerCase().startsWith(needle));
  if (byStart >= 0) return byStart;
  const byTitle = schedule.findIndex((item) => item.title.toLowerCase().includes(needle));
  if (byTitle >= 0) return byTitle;
  const byOwner = schedule.findIndex((item) => item.owner.toLowerCase().includes(needle));
  if (byOwner >= 0) return byOwner;
  const words = needle.split(/\s+/).filter((word) => word.length >= MIN_MATCH_WORD);
  return schedule.findIndex((item) =>
    words.some((word) => item.title.toLowerCase().includes(word)),
  );
}

/** One block of the new schedule against its namesake in the old one. */
function changeLine(item: ScheduleItem, old: ScheduleItem | undefined): string | undefined {
  if (old === undefined) {
    return `"${item.title}" runs ${clockWords(item.start)} to ${clockWords(item.end)}.`;
  }
  if (old.start !== item.start) {
    return `"${item.title}" now starts at ${clockWords(item.start)} (was ${clockWords(old.start)}).`;
  }
  if (old.end !== item.end) {
    return `"${item.title}" now ends at ${clockWords(item.end)} (was ${clockWords(old.end)}).`;
  }
  return undefined;
}

/**
 * What changed between two schedules, block by block (matched by title), in plain words: a few
 * lines spelled out, the rest counted. Blocks named in `skip` are left out (a caller that already
 * described them).
 * @example
 * scheduleChanges(before, after); // ['"Talk" now starts at 2:30 PM (was 2:00 PM).']
 */
export function scheduleChanges(
  before: readonly ScheduleItem[],
  after: readonly ScheduleItem[],
  skip: readonly string[] = [],
): string[] {
  const unused = [...before];
  const lines = after.flatMap((item) => {
    const index = unused.findIndex((old) => old.title === item.title);
    const [old] = index < 0 ? [] : unused.splice(index, 1);
    return skip.includes(item.title) ? [] : (changeLine(item, old) ?? []);
  });
  const more = lines.length - MAX_SCHEDULE_LINES;
  const shown = lines.slice(0, MAX_SCHEDULE_LINES);
  return more > 0
    ? [...shown, `${more} more ${more === 1 ? 'block moves' : 'blocks move'} too.`]
    : shown;
}
