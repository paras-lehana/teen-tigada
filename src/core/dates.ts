/**
 * Calendar-date and clock-time arithmetic, and zoned clock reads, without a clock.
 *
 * Responsibility: "the date n days after" a YYYY-MM-DD string, the whole days between two, its
 * month and its UTC-midnight instant, minutes since midnight to and from HH:MM (and whole hours in
 * 12-hour words), the two-digit padding dates and clock times share, the date and clock time an
 * instant shows in a time zone, and the one past-date rule (with its message) the form and the
 * API both apply. An India-first product takes "today" in India's zone wherever the reader is;
 * the server and the web both take it from here.
 * Boundary: pure; an instant is always passed in, core never reads a clock. UTC arithmetic on a
 * date-only string has no daylight-saving edge, and India has none anyway.
 */

/** Milliseconds in a calendar day (UTC arithmetic on date-only strings has no DST edge). */
const MS_PER_DAY = 86_400_000;
const TWO_DIGITS = 2;
const HOURS_PER_DAY = 24;
/** The 12-hour clock turns from AM to PM, and back to 12, at this hour. */
export const HOURS_PER_HALF_DAY = 12;
export const MINUTES_PER_HOUR = 60;
export const MS_PER_SECOND = 1_000;
export const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;
/** `YYYY-MM-DD` is the first ten characters of an ISO timestamp. */
const ISO_DATE_LENGTH = 10;

/** India Standard Time (UTC+05:30, no daylight saving). */
export const INDIA_TIME_ZONE = 'Asia/Kolkata';

/** Shown, by the form and by the API, when the event date is already over in India. */
export const PAST_DATE_MESSAGE = 'Pick today or a later date.';

/** The calendar date (YYYY-MM-DD) and the 24-hour clock time (HH:MM) an instant shows somewhere. */
export interface ZonedParts {
  readonly date: string;
  readonly clock: string;
}

// An Intl formatter is slow to build, so each zone gets one for the life of the process or page.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const known = formatters.get(timeZone);
  if (known !== undefined) return known;
  const made = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  formatters.set(timeZone, made);
  return made;
}

/**
 * The date and clock time an instant shows in `timeZone`; throws RangeError for an unknown zone.
 * @example
 * zonedParts(Date.UTC(2026, 10, 18, 18, 42), INDIA_TIME_ZONE); // { date: '2026-11-19', clock: '00:12' }
 */
export function zonedParts(epochMs: number, timeZone: string): ZonedParts {
  const parts = new Map(
    formatterFor(timeZone)
      .formatToParts(epochMs)
      .map((part) => [part.type, part.value]),
  );
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.get(type) ?? '';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    clock: `${part('hour')}:${part('minute')}`,
  };
}

/**
 * The date an instant falls on in `timeZone`; throws RangeError for an unknown zone.
 * @example
 * localDate(Date.UTC(2026, 10, 18, 18, 42), 'Asia/Kolkata'); // '2026-11-19'
 */
export function localDate(epochMs: number, timeZone: string): string {
  return zonedParts(epochMs, timeZone).date;
}

/**
 * A whole number as at least two digits, for dates and clock times.
 * @example
 * twoDigits(7); // '07'
 */
export function twoDigits(n: number): string {
  return String(n).padStart(TWO_DIGITS, '0');
}

/**
 * Minutes since midnight for a valid HH:MM string.
 * @example
 * minutesOfDay('07:30'); // 450
 */
export function minutesOfDay(hhmm: string): number {
  const [hours = '0', minutes = '0'] = hhmm.split(':');
  return Number(hours) * MINUTES_PER_HOUR + Number(minutes);
}

/** Whole minutes folded into one day, so a time past midnight (or before it) reads on the clock. */
function wrapToDay(minutes: number): number {
  return ((Math.floor(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/**
 * HH:MM for minutes since midnight (the inverse of `minutesOfDay`), wrapping past midnight.
 * @example
 * clockOf(450); // '07:30'
 * clockOf(1500); // '01:00'
 */
export function clockOf(minutes: number): string {
  const wrapped = wrapToDay(minutes);
  return `${twoDigits(Math.floor(wrapped / MINUTES_PER_HOUR))}:${twoDigits(wrapped % MINUTES_PER_HOUR)}`;
}

/**
 * The hour a time falls in, in 12-hour words (minutes past the hour are dropped), wrapping past
 * midnight like `clockOf`.
 * @example
 * twelveHourClock(1320); // '10 PM'
 * twelveHourClock(360); // '6 AM'
 * twelveHourClock(0); // '12 AM'
 */
export function twelveHourClock(minutes: number): string {
  const hour = Math.floor(wrapToDay(minutes) / MINUTES_PER_HOUR);
  const half = hour < HOURS_PER_HALF_DAY ? 'AM' : 'PM';
  return `${hour % HOURS_PER_HALF_DAY || HOURS_PER_HALF_DAY} ${half}`;
}

/**
 * A YYYY-MM-DD date as the epoch milliseconds of its UTC midnight.
 * @example
 * utcMidnight('1970-01-02'); // 86400000
 */
export function utcMidnight(isoDate: string): number {
  return Date.parse(`${isoDate}T00:00:00Z`);
}

/**
 * The month (1 to 12) of a YYYY-MM-DD date.
 * @example
 * monthOf('2026-07-15'); // 7
 */
export function monthOf(isoDate: string): number {
  const [, month = ''] = isoDate.split('-');
  return Number(month);
}

/**
 * The date `days` after (or before, if negative) a YYYY-MM-DD date. Validate the input with
 * `isoDateSchema` first: a string that is not a date throws RangeError.
 * @example
 * addDaysIso('2026-11-30', 1); // '2026-12-01'
 */
export function addDaysIso(isoDate: string, days: number): string {
  const moved = new Date(utcMidnight(isoDate) + days * MS_PER_DAY);
  return moved.toISOString().slice(0, ISO_DATE_LENGTH);
}

/**
 * Whole days from `from` to `to` (both YYYY-MM-DD; negative when `to` is earlier).
 * @example
 * daysBetween('2026-12-09', '2026-12-30'); // 21
 */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / MS_PER_DAY);
}

/**
 * Whether a YYYY-MM-DD date is before `today` (also YYYY-MM-DD). Validate both first: ISO dates
 * compare correctly as strings, and only as ISO dates.
 * @example
 * isPastDate('2026-12-08', '2026-12-09'); // true
 * isPastDate('2026-12-09', '2026-12-09'); // false
 */
export function isPastDate(isoDate: string, today: string): boolean {
  return isoDate < today;
}
