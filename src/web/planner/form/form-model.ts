/**
 * The event form's values and their checks.
 *
 * Responsibility: the form holds text (what the reader typed); this file turns it into core's
 * `EventDetails` or into one plain-words problem per field, so the browser and the server agree
 * on the limits (the final word is core's `eventDetailsSchema`), plus a start time (typed, or
 * the usual one for the kind of event) that has already passed on an event today. Boundary: pure; `today` and the clock are passed in (the page
 * reads India's date and time), and the markup is EventForm's.
 */
import { PAST_DATE_MESSAGE, isPastDate } from '../../../core/dates.js';
import { formatInr } from '../../../core/format.js';
import { EVENT_PROFILES } from '../../../core/planner/event-types.js';
import {
  EVENT_TYPES,
  type EventDetails,
  MAX_BUDGET_INR,
  MAX_CITY_CHARS,
  MAX_GUESTS,
  MAX_NOTES_CHARS,
  MIN_BUDGET_INR,
  MIN_GUESTS,
  eventDetailsSchema,
  hhmmSchema,
  isoDateSchema,
  userTextFieldSchema,
} from '../../../core/schemas/index.js';

/** Everything the reader typed or picked, as text. `venue` starts on indoor, the rest empty. */
export interface FormValues {
  readonly eventType: string;
  readonly date: string;
  readonly budget: string;
  readonly guests: string;
  readonly venue: string;
  readonly startTime: string;
  readonly notes: string;
  /** Optional town or city, for real weather on the date. */
  readonly city: string;
}

/** The fields that can show a problem, in the order they appear on the page. */
export const FIELD_ORDER = ['eventType', 'date', 'budget', 'guests', 'startTime', 'notes'] as const;
export type FieldName = (typeof FIELD_ORDER)[number];
export type FieldErrors = Partial<Record<FieldName, string>>;

export const EMPTY_FORM: FormValues = {
  eventType: '',
  date: '',
  budget: '',
  guests: '',
  venue: 'indoor',
  startTime: '',
  notes: '',
  city: '',
};

export type Validation =
  | { readonly ok: true; readonly event: EventDetails }
  | { readonly ok: false; readonly errors: FieldErrors };

const COUNT_FORMAT = new Intl.NumberFormat('en-IN');

/** The budget field's hint: the range the planner accepts. */
export const BUDGET_HINT = `${formatInr(MIN_BUDGET_INR)} to ${formatInr(MAX_BUDGET_INR)}`;

/**
 * The notes field's hint: what to write, that identifiers never reach the AI (core's schema
 * redacts them in the browser), and how many of the allowed characters are used.
 * @example
 * notesHint(9).endsWith('9 of 500 characters.'); // true
 */
export function notesHint(length: number): string {
  return `Anything the team must respect, like “vegetarian food, ends by 9 PM”. Phone numbers, emails and ID numbers are hidden before the AI sees them. ${String(length)} of ${String(MAX_NOTES_CHARS)} characters.`;
}

/** What a whole-number field says for each way it can be wrong. */
interface NumberRule {
  readonly empty: string;
  readonly notWhole: string;
  readonly tooLow: string;
  readonly tooHigh: string;
  readonly min: number;
  readonly max: number;
}

const BUDGET_RULE: NumberRule = {
  empty: 'Enter your budget in rupees, for example 150000.',
  notWhole: 'Use digits only, for example 150000.',
  tooLow: `The budget must be at least ${formatInr(MIN_BUDGET_INR)}.`,
  tooHigh: `The budget can be at most ${formatInr(MAX_BUDGET_INR)}.`,
  min: MIN_BUDGET_INR,
  max: MAX_BUDGET_INR,
};

const GUESTS_RULE: NumberRule = {
  empty: 'Enter how many guests are coming.',
  notWhole: 'Use a whole number of guests, for example 120.',
  tooLow: `Plan for at least ${COUNT_FORMAT.format(MIN_GUESTS)} guest.`,
  tooHigh: `We plan for at most ${COUNT_FORMAT.format(MAX_GUESTS)} guests.`,
  min: MIN_GUESTS,
  max: MAX_GUESTS,
};

/** Fallback words for a field the schema rejects after every plain check passed. */
const FIELD_FALLBACK: Readonly<Record<FieldName, string>> = {
  eventType: 'Choose the kind of event.',
  date: 'Pick a real date.',
  budget: BUDGET_RULE.notWhole,
  guests: GUESTS_RULE.notWhole,
  startTime: 'Use a time like 10:00.',
  notes: 'Write a few words, or leave the notes empty.',
};

/**
 * The whole number a field holds: digits with optional commas, spaces or a rupee sign; undefined
 * for anything else.
 * @example
 * wholeNumber('₹1,50,000'); // 150000
 * wholeNumber('12.5'); // undefined
 */
function wholeNumber(text: string): number | undefined {
  const digits = text.replace(/[\s,₹]/g, '');
  return /^\d{1,12}$/.test(digits) ? Number(digits) : undefined;
}

function numberProblem(text: string, rule: NumberRule): string | undefined {
  if (text.trim() === '') return rule.empty;
  const value = wholeNumber(text);
  if (value === undefined) return rule.notWhole;
  if (value < rule.min) return rule.tooLow;
  return value > rule.max ? rule.tooHigh : undefined;
}

/** When the event starts: the time typed, else the usual start for its kind (core's profile). */
function plannedStart(values: FormValues): string | undefined {
  if (values.startTime !== '') return values.startTime;
  const type = EVENT_TYPES.find((known) => known === values.eventType);
  return type === undefined ? undefined : EVENT_PROFILES[type].usualStart;
}

/**
 * A start time that cannot work: not a time, or earlier than India's clock on an event today
 * (the usual start counts when none is typed). HH:MM strings compare in time order.
 */
function startTimeProblem(values: FormValues, today: string, clock: string): string | undefined {
  const typed = values.startTime !== '';
  if (typed && !hhmmSchema.safeParse(values.startTime).success) return FIELD_FALLBACK.startTime;
  const start = plannedStart(values);
  if (start === undefined || values.date !== today || start >= clock) return undefined;
  const passed = `it is already ${clock} in India today`;
  return typed
    ? `The start time has passed: ${passed}. Pick a later start time or another day.`
    : `This kind of event usually starts at ${start}, and ${passed}. Enter a later start time or pick another day.`;
}

function dateProblem(date: string, today: string): string | undefined {
  if (date === '') return 'Pick the event date.';
  if (!isoDateSchema.safeParse(date).success) return FIELD_FALLBACK.date;
  return isPastDate(date, today) ? PAST_DATE_MESSAGE : undefined;
}

/** The fields that have a problem, in page order, each with its words; the rest are left out. */
function collect(problemOf: (name: FieldName) => string | undefined): FieldErrors {
  return FIELD_ORDER.reduce<FieldErrors>((found, name) => {
    const text = problemOf(name);
    return text === undefined ? found : { ...found, [name]: text };
  }, {});
}

function plainProblems(values: FormValues, today: string, clock: string): FieldErrors {
  const problems: Readonly<Record<FieldName, string | undefined>> = {
    eventType: values.eventType === '' ? FIELD_FALLBACK.eventType : undefined,
    date: dateProblem(values.date, today),
    budget: numberProblem(values.budget, BUDGET_RULE),
    guests: numberProblem(values.guests, GUESTS_RULE),
    startTime: startTimeProblem(values, today, clock),
    notes:
      values.notes.length > MAX_NOTES_CHARS
        ? `Keep the notes under ${COUNT_FORMAT.format(MAX_NOTES_CHARS)} characters.`
        : undefined,
  };
  return collect((name) => problems[name]);
}

/** The city when it is usable; an unusable one is left out (the weather then asks for it). */
function cityOf(text: string): { readonly city?: string } {
  const city = userTextFieldSchema(MAX_CITY_CHARS).safeParse(text);
  return city.success ? { city: city.data } : {};
}

/**
 * Checks the form against India's date and clock (`clock` HH:MM; the default never passes a time):
 * the event to send, or the problem for each field that has one.
 * @example
 * validateForm(EMPTY_FORM, '2026-12-09'); // { ok: false, errors: { eventType: '…', date: '…', … } }
 */
export function validateForm(values: FormValues, today: string, clock = '00:00'): Validation {
  const errors = plainProblems(values, today, clock);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const parsed = eventDetailsSchema.safeParse({
    eventType: values.eventType,
    date: values.date,
    budget: wholeNumber(values.budget),
    guests: wholeNumber(values.guests),
    venue: values.venue,
    ...(values.startTime === '' ? {} : { startTime: values.startTime }),
    ...(values.notes.trim() === '' ? {} : { notes: values.notes }),
    ...cityOf(values.city),
  });
  if (parsed.success) return { ok: true, event: parsed.data };
  const rejected = new Set(parsed.error.issues.map((issue) => issue.path[0]));
  return {
    ok: false,
    errors: collect((name) => (rejected.has(name) ? FIELD_FALLBACK[name] : undefined)),
  };
}
