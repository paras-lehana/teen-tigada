/**
 * The event form's values and their checks.
 *
 * Responsibility: the form holds text (what the reader typed); this file turns it into core's
 * `EventDetails` or into one plain-words problem per field, so the browser and the server agree
 * on the limits (the final word is core's `eventDetailsSchema`). Boundary: pure; `today` is passed
 * in (the page reads India's date), and the markup is EventForm's.
 */
import {
  type EventDetails,
  MAX_BUDGET_INR,
  MAX_GUESTS,
  MAX_NOTES_CHARS,
  MIN_BUDGET_INR,
  MIN_GUESTS,
  eventDetailsSchema,
  hhmmSchema,
  isoDateSchema,
} from '../../../core/schemas/index.js';
import { formatInr } from '../../../core/format.js';

/** Everything the reader typed or picked, as text. `venue` starts on indoor, the rest empty. */
export interface FormValues {
  readonly eventType: string;
  readonly date: string;
  readonly budget: string;
  readonly guests: string;
  readonly venue: string;
  readonly startTime: string;
  readonly notes: string;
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
};

export type Validation =
  | { readonly ok: true; readonly event: EventDetails }
  | { readonly ok: false; readonly errors: FieldErrors };

const COUNT_FORMAT = new Intl.NumberFormat('en-IN');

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
export function wholeNumber(text: string): number | undefined {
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

function dateProblem(date: string, today: string): string | undefined {
  if (date === '') return 'Pick the event date.';
  if (!isoDateSchema.safeParse(date).success) return 'Pick a real date.';
  return date < today ? 'Pick today or a later date.' : undefined;
}

/** The fields that have a problem, each with its words; fields without one are left out. */
function collect(problems: Readonly<Record<FieldName, string | undefined>>): FieldErrors {
  return FIELD_ORDER.reduce<FieldErrors>((found, name) => {
    const text = problems[name];
    return text === undefined ? found : { ...found, [name]: text };
  }, {});
}

function plainProblems(values: FormValues, today: string): FieldErrors {
  return collect({
    eventType: values.eventType === '' ? FIELD_FALLBACK.eventType : undefined,
    date: dateProblem(values.date, today),
    budget: numberProblem(values.budget, BUDGET_RULE),
    guests: numberProblem(values.guests, GUESTS_RULE),
    startTime:
      values.startTime === '' || hhmmSchema.safeParse(values.startTime).success
        ? undefined
        : FIELD_FALLBACK.startTime,
    notes:
      values.notes.length > MAX_NOTES_CHARS
        ? `Keep the notes under ${COUNT_FORMAT.format(MAX_NOTES_CHARS)} characters.`
        : undefined,
  });
}

/**
 * Checks the form: the event to send, or the problem for each field that has one.
 * @example
 * validateForm(EMPTY_FORM, '2026-12-09'); // { ok: false, errors: { eventType: '…', date: '…', … } }
 */
export function validateForm(values: FormValues, today: string): Validation {
  const errors = plainProblems(values, today);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const parsed = eventDetailsSchema.safeParse({
    eventType: values.eventType,
    date: values.date,
    budget: wholeNumber(values.budget),
    guests: wholeNumber(values.guests),
    venue: values.venue,
    ...(values.startTime === '' ? {} : { startTime: values.startTime }),
    ...(values.notes.trim() === '' ? {} : { notes: values.notes }),
  });
  if (parsed.success) return { ok: true, event: parsed.data };
  const rejected = new Set(parsed.error.issues.map((issue) => issue.path[0]));
  const flagged = (name: FieldName): string | undefined =>
    rejected.has(name) ? FIELD_FALLBACK[name] : undefined;
  return {
    ok: false,
    errors: collect({
      eventType: flagged('eventType'),
      date: flagged('date'),
      budget: flagged('budget'),
      guests: flagged('guests'),
      startTime: flagged('startTime'),
      notes: flagged('notes'),
    }),
  };
}
