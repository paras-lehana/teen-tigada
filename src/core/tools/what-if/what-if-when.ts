/**
 * Reads a clock time, a length of time or a calendar date out of a short English or Hinglish sentence.
 *
 * Responsibility: "1 pm", "6.30 p.m.", "18:30", "shaam 6 baje", "noon" as HH:MM, and
 * "20 Jan 2027", "5th March", "March 5", "2027-01-20", "20/01/2027" as YYYY-MM-DD (a date
 * without a year is the next such day on or after today), and "30 min", "half an hour" as minutes.
 * Anything unsure reads as nothing: a
 * bare hour ("at 6") has no AM or PM, and a day that does not exist (31 February) is no date.
 * Boundary: pure reading (any letter case); what-if-parse.ts decides what the time or date is for.
 */
import { HOURS_PER_HALF_DAY, MINUTES_PER_HOUR, twoDigits } from '../../dates.js';
import { isoDateSchema } from '../../schemas/common.js';
import { MONTH_NAMES } from '../plan-words.js';

/** Hinglish "dopahar" (afternoon) runs from 12 to about 5, so 6 to 11 is not an afternoon hour. */
const FIRST_NON_AFTERNOON_HOUR = 6;

const CLOCK_12H = /\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*([ap])\.?\s?m\b/;
const CLOCK_24H = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/;
const CLOCK_HINGLISH =
  /\b(subah|savere|dopahar|dopehar|shaam|sham|raat)\s+(?:ke\s+|ko\s+)?(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?/;
const NOON = /\b(?:noon|midday)\b/;

const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const ORDINAL = '(?:st|nd|rd|th)?';
const YEAR = '(?:,?\\s+(\\d{4}))?';
const DAY_FIRST = new RegExp(`\\b(\\d{1,2})${ORDINAL}\\s+(?:of\\s+)?${MONTH}\\b\\.?${YEAR}`);
const MONTH_FIRST = new RegExp(`\\b${MONTH}\\.?\\s+(\\d{1,2})${ORDINAL}\\b${YEAR}`);
const ISO_DATE = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/;
/** Indian order: day, month, year. */
const DMY_DATE = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/;

function clock(hour: number, minute: number): string {
  return `${twoDigits(hour)}:${twoDigits(minute)}`;
}

function halfDayClock(hour: number, minute: number, pm: boolean): string {
  return clock((hour % HOURS_PER_HALF_DAY) + (pm ? HOURS_PER_HALF_DAY : 0), minute);
}

/** Hinglish parts of the day: subah (morning), dopahar (afternoon), shaam (evening), raat (night). */
function hinglishClock(part: string, hour: number, minute: number): string | undefined {
  if (part === 'subah' || part === 'savere') {
    return hour === HOURS_PER_HALF_DAY ? undefined : clock(hour, minute);
  }
  if (part.startsWith('dop')) {
    const morning = hour >= FIRST_NON_AFTERNOON_HOUR && hour < HOURS_PER_HALF_DAY;
    return morning ? undefined : halfDayClock(hour, minute, true);
  }
  return hour === HOURS_PER_HALF_DAY ? undefined : halfDayClock(hour, minute, true);
}

/**
 * The first clock time in a sentence, as HH:MM.
 * @example
 * parseClock('move lunch to 1 pm'); // '13:00'
 * parseClock('shaam 6:30 baje'); // '18:30'
 * parseClock('at 6'); // undefined
 */
export function parseClock(sentence: string): string | undefined {
  const text = sentence.toLowerCase();
  const twelve = CLOCK_12H.exec(text);
  if (twelve !== null) {
    const [, hour = '', minute = '0', half = ''] = twelve;
    return halfDayClock(Number(hour), Number(minute), half === 'p');
  }
  const hinglish = CLOCK_HINGLISH.exec(text);
  if (hinglish !== null) {
    const [, part = '', hour = '', minute = '0'] = hinglish;
    return hinglishClock(part, Number(hour), Number(minute));
  }
  const plain = CLOCK_24H.exec(text);
  if (plain !== null) return clock(Number(plain[1]), Number(plain[2]));
  return NOON.test(text) ? '12:00' : undefined;
}

/**
 * The first length of time in a sentence, in minutes.
 * @example
 * parseMinutes('30 min late'); // 30
 * parseMinutes('aadha ghanta'); // 30
 */
export function parseMinutes(sentence: string): number | undefined {
  const text = sentence.toLowerCase();
  const minutes = /(\d+)\s*(?:(?:more|extra|aur)\s+)?min\w*/.exec(text);
  if (minutes !== null) return Number(minutes[1]);
  const hours = /(\d+(?:\.\d+)?)\s*(?:(?:more|extra|aur)\s+)?(?:hours?|hrs?|ghante|ghanta)\b/.exec(
    text,
  );
  if (hours !== null) return Math.round(Number(hours[1]) * MINUTES_PER_HOUR);
  if (/\b(?:half\s+an\s+hour|aadha\s+ghanta)\b/.test(text)) return MINUTES_PER_HOUR / 2;
  return /\b(?:an(?:other)?\s+(?:extra\s+)?hour|ek\s+ghanta)\b/.test(text)
    ? MINUTES_PER_HOUR
    : undefined;
}

/** YYYY-MM-DD when the day exists, otherwise nothing. */
function realDate(year: number, month: number, day: number): string | undefined {
  const iso = `${String(year).padStart(4, '0')}-${twoDigits(month)}-${twoDigits(day)}`;
  return isoDateSchema.safeParse(iso).success ? iso : undefined;
}

function monthNumber(word: string): number {
  return MONTH_NAMES.findIndex((name) => word.startsWith(name.toLowerCase())) + 1;
}

/** A day and month with or without a year; without one, the next such day on or after today. */
function datedDay(
  year: string | undefined,
  month: number,
  day: number,
  today: string | undefined,
): string | undefined {
  if (year !== undefined) return realDate(Number(year), month, day);
  if (today === undefined) return undefined;
  const thisYear = Number(today.slice(0, 4));
  const candidate = realDate(thisYear, month, day);
  return candidate !== undefined && candidate >= today
    ? candidate
    : realDate(thisYear + 1, month, day);
}

/**
 * The first calendar date in a sentence, as YYYY-MM-DD. `today` places a date typed
 * without a year; without `today` such a date reads as nothing.
 * @example
 * parseDay('shift to 20 jan 2027', undefined); // '2027-01-20'
 * parseDay('change date to 5 march', '2026-12-14'); // '2027-03-05'
 */
export function parseDay(sentence: string, today: string | undefined): string | undefined {
  const text = sentence.toLowerCase();
  const iso = ISO_DATE.exec(text);
  if (iso !== null) return realDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dmy = DMY_DATE.exec(text);
  if (dmy !== null) return realDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  const dayFirst = DAY_FIRST.exec(text);
  if (dayFirst !== null) {
    const [, day = '', month = '', year] = dayFirst;
    return datedDay(year, monthNumber(month), Number(day), today);
  }
  const monthFirst = MONTH_FIRST.exec(text);
  if (monthFirst === null) return undefined;
  const [, month = '', day = '', year] = monthFirst;
  return datedDay(year, monthNumber(month), Number(day), today);
}
