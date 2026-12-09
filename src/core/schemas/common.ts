/**
 * Shared schema primitives: ids, dates, clock times, display lines and user-typed text.
 *
 * Responsibility: the small zod building blocks every contract reuses, so a date or a free-text
 * field is validated and cleaned the same way in requests, responses and model outputs.
 * Boundary: primitives only; contracts live in the neighbouring files.
 */
import { z } from 'zod';
import { twoDigits } from '../dates.js';
import { redactPii } from '../privacy/redact.js';
import { sanitizeUserText } from '../text.js';
import { MAX_ID_CHARS, MAX_LINE_CHARS, MAX_MODEL_ID_CHARS } from './limits.js';

const ISO_DATE_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const HHMM_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export const HOURS_PER_DAY = 24;
export const MINUTES_PER_HOUR = 60;
export const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;

/** An opaque, length-bounded id. */
export const idSchema = z.string().trim().min(1).max(MAX_ID_CHARS);

/** A model id from the configured failover list. */
export const modelIdSchema = z.string().trim().min(1).max(MAX_MODEL_ID_CHARS);

/** True when YYYY-MM-DD names a real day (the pattern alone accepts 31 February). */
function isRealDate(isoDate: string): boolean {
  const parts = ISO_DATE_PATTERN.exec(isoDate);
  if (parts === null) return false;
  const [, year = '', month = '', day = ''] = parts;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.getUTCDate() === Number(day) && date.getUTCMonth() === Number(month) - 1;
}

/** A real calendar date (YYYY-MM-DD); the browser or server passes "today" in. */
export const isoDateSchema = z
  .string()
  .regex(ISO_DATE_PATTERN, { error: 'Use the YYYY-MM-DD date format.' })
  .refine(isRealDate, { error: 'That date does not exist.' });

/** 24-hour clock time, 00:00–23:59. */
export const hhmmSchema = z
  .string()
  .regex(HHMM_PATTERN, { error: 'Use the HH:MM 24-hour format.' });

/**
 * Minutes since midnight for a valid HH:MM string.
 * @example
 * minutesOfDay('07:30'); // 450
 */
export function minutesOfDay(hhmm: string): number {
  const [hours = '0', minutes = '0'] = hhmm.split(':');
  return Number(hours) * MINUTES_PER_HOUR + Number(minutes);
}

/**
 * HH:MM for minutes since midnight (the inverse of `minutesOfDay`), wrapping past midnight.
 * @example
 * clockOf(450); // '07:30'
 * clockOf(1500); // '01:00'
 */
export function clockOf(minutes: number): string {
  const wrapped = ((Math.floor(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${twoDigits(Math.floor(wrapped / MINUTES_PER_HOUR))}:${twoDigits(wrapped % MINUTES_PER_HOUR)}`;
}

/** One line of display text. */
export const lineSchema = z.string().trim().min(1).max(MAX_LINE_CHARS);

/**
 * What a user-typed field carries onwards: hidden and reordering characters go first (so a
 * zero-width space cannot split a phone number past the redactor), then PII is redacted, and the
 * cap runs once more because a placeholder can be longer than what it replaced.
 */
function cleanFieldText(text: string, maxChars: number): string {
  // A fixed chain of linear regex passes, so a parse on every keystroke stays in microseconds.
  return sanitizeUserText(redactPii(sanitizeUserText(text, maxChars)).text, maxChars);
}

/**
 * A free-text field the user types. The value leaves the schema trimmed, stripped of control,
 * bidi and invisible characters and PII-redacted, so every consumer (prompt, cache key, share
 * link, log) sees clean text; a value that is empty after cleaning is rejected. A field that must
 * keep an email or a phone number uses its own schema instead.
 * @example
 * userTextFieldSchema(60).parse(' Notes\u{202E} 9876543210 '); // 'Notes [PHONE]'
 * userTextFieldSchema(60).safeParse('\u{200B}\u{0007}').success; // false
 */
export function userTextFieldSchema(maxChars: number): z.ZodString {
  // `.overwrite` (not `.transform`) keeps a plain ZodString, so `.optional()` and the JSON Schema
  // handed to the model keep the type and length bounds.
  return z
    .string()
    .trim()
    .max(maxChars)
    .overwrite((text) => cleanFieldText(text, maxChars))
    .min(1);
}
