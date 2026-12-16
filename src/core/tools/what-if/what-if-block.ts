/**
 * Reads a change to one block of the day: when it ends, how much longer it runs, when it starts.
 *
 * Responsibility: "extend games time to 8pm from 7:30pm", "games 8 baje tak", "30 more minutes
 * for dinner", "dinner should end at 9", "move lunch to 2", "start the games at 7 pm". The old
 * time a person adds ("from 7:30pm", "instead of 7") is never taken for the new one, and a bare
 * hour ("to 8") takes the half of the day that fits the block it names, which is why the readers
 * look at the schedule. Words for the whole day ("extend the party to 10 pm") lengthen its main
 * block; the whole day longer by some minutes ("extend party time by more 30min") lengthens its
 * last block. Boundary: pure reading; what-if.ts applies the change and refuses one that cannot fit.
 */
import { HOURS_PER_HALF_DAY, MINUTES_PER_HOUR, clockOf, minutesOfDay } from '../../dates.js';
import type { ScheduleItem } from '../../schemas/planner.js';
import { findBlock, isMealBlock } from '../plan-words.js';
import {
  BARE_CLOCK,
  BY_MINUTES,
  ENDS_AT,
  END_IT,
  EVENT_NAME,
  FIELD_SUBJECT,
  FOOD_WORD,
  HALF_SAID,
  LAST_MINUTE,
  LONGER_TO,
  MEAL_TITLE,
  MIDNIGHT,
  MORE_FOR,
  MOVE_EN,
  MOVE_HI,
  NO_SUBJECT,
  OLD_TIME,
  SHORTER,
  STARTS_AT,
  START_IT,
  SUBJECT_LEAD,
  SUBJECT_TAIL,
  TAK,
  TILL,
  WANTED_AT,
  WHOLE_EVENT,
} from './what-if-block-words.js';
import { parseClock, parseMinutes } from './what-if-when.js';

/** A change that names one block of the schedule (or the whole day's start). */
export type BlockChange =
  | { readonly kind: 'start'; readonly startTime: string }
  | { readonly kind: 'move_block'; readonly match: string; readonly start: string }
  | { readonly kind: 'end_block'; readonly match: string; readonly end: string };

type Schedule = readonly ScheduleItem[];

const HALF_DAY_MINUTES = HOURS_PER_HALF_DAY * MINUTES_PER_HOUR;

/** Two captured parts of a sentence: the block's words and the new time's. */
interface Parts {
  readonly subject: string;
  readonly rest: string;
}

function partsOf(text: string, patterns: readonly RegExp[]): Parts | undefined {
  for (const pattern of patterns) {
    const [, subject, rest] = pattern.exec(text) ?? [];
    if (subject !== undefined && rest !== undefined) return { subject, rest };
  }
  return undefined;
}

/** The block's words as the schedule would carry them: "food" is the day's main meal. */
function subjectOf(words: string, schedule: Schedule): string {
  const named = words.trim().replace(SUBJECT_LEAD, '').replace(SUBJECT_TAIL, '').trim();
  if (FIELD_SUBJECT.test(named)) return '';
  if (!FOOD_WORD.test(named)) return named;
  const titles = schedule.map((item) => MEAL_TITLE.exec(item.title.toLowerCase())?.[0] ?? '');
  return titles.find((meal) => meal !== '') ?? named;
}

function bareReadings(words: string): number[] {
  const [, hour, minute = '0'] = BARE_CLOCK.exec(words) ?? [];
  if (hour === undefined || Number(hour) > HOURS_PER_HALF_DAY) return [];
  const early = (Number(hour) % HOURS_PER_HALF_DAY) * MINUTES_PER_HOUR + Number(minute);
  return [early, early + HALF_DAY_MINUTES];
}

/** The time `words` name; a bare hour takes the reading `choose` picks from its two. */
function timeIn(
  words: string,
  choose: (readings: readonly number[]) => number | undefined,
): string | undefined {
  if (MIDNIGHT.test(words)) return LAST_MINUTE;
  const said = parseClock(words);
  if (said !== undefined && HALF_SAID.test(words)) return said;
  const readings = bareReadings(words);
  const picked = choose(readings) ?? readings.at(-1);
  return picked === undefined ? said : clockOf(picked);
}

function mainBlock(schedule: Schedule): ScheduleItem | undefined {
  const length = (item: ScheduleItem): number =>
    isMealBlock(item) ? 0 : minutesOfDay(item.end) - minutesOfDay(item.start);
  return [...schedule].sort((a, b) => length(b) - length(a))[0];
}

/** True when a block's title or owner carries the words as typed (three letters or more, or "DJ"). */
function titled(schedule: Schedule, match: string): boolean {
  if (match.length < 2) return false;
  const words = new RegExp(`\\b${match.replace(/[^\p{L}\p{N} ]/gu, '.')}`);
  return schedule.some((item) => words.test(`${item.title} ${item.owner}`.toLowerCase()));
}

/** The block an ending is about, and the minutes between its end and the end being named. */
function endingBlock(
  schedule: Schedule,
  match: string,
): { item: ScheduleItem; gap: number } | null {
  const whole = WHOLE_EVENT.test(match);
  const item = whole ? mainBlock(schedule) : schedule[findBlock(schedule, match)];
  if (item === undefined) return null;
  const dayEnd = Math.max(...schedule.map((block) => minutesOfDay(block.end)));
  return { item, gap: whole ? dayEnd - minutesOfDay(item.end) : 0 };
}

function endsAt(schedule: Schedule, { subject, rest }: Parts): BlockChange | undefined {
  const match = subjectOf(subject, schedule);
  if (match === '') return undefined;
  const found = endingBlock(schedule, match);
  const from = minutesOfDay(found?.item.start ?? '00:00');
  const end = timeIn(rest, (readings) => readings.find((minute) => minute > from));
  if (end === undefined) return undefined;
  if (found === null) return { kind: 'end_block', match, end };
  return {
    kind: 'end_block',
    match: found.item.title,
    end: clockOf(Math.max(0, minutesOfDay(end) - found.gap)),
  };
}

/** "games till 8pm" without a verb counts only for a block that is there ("rain till 5" is not). */
function tillBlock(schedule: Schedule, text: string): BlockChange | undefined {
  const parts = partsOf(text, [TAK, TILL]);
  if (parts === undefined) return undefined;
  const match = subjectOf(parts.subject, schedule);
  const named = WHOLE_EVENT.test(match) || titled(schedule, match);
  return match !== '' && named ? endsAt(schedule, parts) : undefined;
}

/**
 * "extend dinner by 30 minutes", "30 more minutes for games"; the whole party running longer
 * ("extend party time by 30 min") lengthens the day's last block, so the day ends that much later.
 */
function byMinutes(schedule: Schedule, text: string): BlockChange | undefined {
  const [, verb = '', direct, length] = BY_MINUTES.exec(text) ?? [];
  const [, moreLength, forWhat] = MORE_FOR.exec(text) ?? [];
  const match = subjectOf(direct ?? forWhat ?? '', schedule);
  const minutes = parseMinutes(length ?? moreLength ?? '');
  if (match === '' || minutes === undefined) return undefined;
  const shorter = SHORTER.test(verb);
  const last = WHOLE_EVENT.test(match) && !shorter ? schedule.at(-1) : undefined;
  const item = last ?? endingBlock(schedule, match)?.item;
  if (item === undefined) return undefined;
  const end = minutesOfDay(item.end) + (shorter ? -minutes : minutes);
  return { kind: 'end_block', match: item.title, end: clockOf(Math.max(0, end)) };
}

/** The reading of a bare hour nearest to where the block is now: lunch "to 2" is 2 PM. */
function nearestTo(minute: number): (readings: readonly number[]) => number | undefined {
  return (readings) => [...readings].sort((a, b) => Math.abs(a - minute) - Math.abs(b - minute))[0];
}

function moved(schedule: Schedule, { subject, rest }: Parts): BlockChange | undefined {
  const match = subjectOf(subject, schedule);
  if (match === '') return undefined;
  const whole = WHOLE_EVENT.test(match);
  const block = whole ? schedule[0] : schedule[findBlock(schedule, match)];
  const start =
    block === undefined ? parseClock(rest) : timeIn(rest, nearestTo(minutesOfDay(block.start)));
  if (start === undefined) return undefined;
  return whole ? { kind: 'start', startTime: start } : { kind: 'move_block', match, start };
}

/** "start the games at 7 pm": a block named by its title; any other subject is the whole day. */
function startedBlock(schedule: Schedule, text: string): BlockChange | undefined {
  const parts = partsOf(text, [START_IT, STARTS_AT]);
  const match = subjectOf(parts?.subject ?? '', schedule);
  if (parts === undefined || EVENT_NAME.test(match) || !titled(schedule, match)) return undefined;
  return moved(schedule, parts);
}

/**
 * The block change a sentence asks for, or undefined. Without a schedule only a move with a clear
 * time reads ("move lunch to 1 PM").
 * @example
 * parseBlockChange('extend games time to 8pm from 7:30pm', plan.schedule);
 * // { kind: 'end_block', match: 'Party games', end: '20:00' }
 */
export function parseBlockChange(text: string, schedule: Schedule = []): BlockChange | undefined {
  const plain = text
    .replace(OLD_TIME, ' ')
    .replace(NO_SUBJECT, '$1 it ')
    .replace(/\s+/g, ' ')
    .trim();
  const move = partsOf(plain, [MOVE_EN, WANTED_AT]);
  if (move !== undefined) return moved(schedule, move);
  if (schedule.length > 0) {
    const ending = partsOf(plain, [LONGER_TO, ENDS_AT, END_IT]);
    const change =
      byMinutes(schedule, plain) ??
      tillBlock(schedule, plain) ??
      (ending === undefined ? undefined : endsAt(schedule, ending)) ??
      startedBlock(schedule, text);
    if (change !== undefined) return change;
  }
  const hinglish = partsOf(plain, [MOVE_HI]);
  return hinglish === undefined ? undefined : moved(schedule, hinglish);
}
