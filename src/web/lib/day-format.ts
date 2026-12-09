/**
 * Calendar days in words, for dates that arrive as YYYY-MM-DD.
 *
 * Responsibility: "Wed, 30 Dec 2026" for the event day and "Mon, 7 Dec" for a due date, in Indian
 * English, whatever the reader's time zone; and the whole days between two dates. Boundary: the
 * date is read as UTC midnight and formatted in UTC, so a phone in another zone never shifts it;
 * adding days stays in core's dates.ts.
 */

const MILLISECONDS_PER_DAY = 86_400_000;

const WITH_YEAR = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const WITHOUT_YEAR = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

function utcMidnight(isoDate: string): number {
  return Date.parse(`${isoDate}T00:00:00Z`);
}

/**
 * A date in words; `withYear` false drops the year (for due dates inside one plan).
 * @example
 * formatDay('2026-12-30'); // 'Wed, 30 Dec 2026'
 * formatDay('2026-12-07', false); // 'Mon, 7 Dec'
 */
export function formatDay(isoDate: string, withYear = true): string {
  return (withYear ? WITH_YEAR : WITHOUT_YEAR).format(utcMidnight(isoDate));
}

/**
 * Whole days from `from` to `to` (negative when `to` is earlier).
 * @example
 * daysBetween('2026-12-09', '2026-12-30'); // 21
 */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / MILLISECONDS_PER_DAY);
}
