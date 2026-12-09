/**
 * India's date and clock time, read in the browser.
 *
 * Responsibility: the one place the web reads the clock for dates; core is pure and takes
 * `today` as input, so every request that needs a date gets it from here. Boundary: an
 * India-first product means "today" is India's wherever the reader is (a phone abroad or set to
 * UTC still sends India's date); the arithmetic lives in core's dates.ts.
 */
import { INDIA_TIME_ZONE, type ZonedParts, zonedParts } from '../../core/dates.js';

/**
 * India's calendar date and 24-hour clock time at an instant (now by default).
 * @example
 * indiaNow(new Date(Date.UTC(2026, 11, 8, 18, 42))); // { date: '2026-12-09', clock: '00:12' }
 */
export function indiaNow(at: Date = new Date()): ZonedParts {
  return zonedParts(at.getTime(), INDIA_TIME_ZONE);
}

/**
 * Today's date in India (YYYY-MM-DD), the `today` a request carries.
 * @example
 * indiaToday(new Date(Date.UTC(2026, 11, 8, 18, 42))); // '2026-12-09'
 */
export function indiaToday(at: Date = new Date()): string {
  return indiaNow(at).date;
}
