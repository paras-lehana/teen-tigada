/**
 * The assistant's view of the page, and event details pulled out of someone's words.
 *
 * Responsibility: describe the event and plan on screen in a few plain lines for the router
 * prompt (its city and the season's typical weather included), and turn the router's flat arguments into form values that core's own limits accept,
 * listing what is still missing ("the date", "the budget") so the reply can ask for exactly that.
 * Boundary: pure; `today` is passed in. Values that fail a limit are dropped rather than guessed.
 */
import { isPastDate } from '../dates.js';
import { formatInr } from '../format.js';
import { EVENT_TYPE_LABELS } from '../planner/event-type-labels.js';
import { budgetTotal } from '../planner/plan-math.js';
import type { FormFill } from '../schemas/assistant.js';
import { hhmmSchema, isoDateSchema } from '../schemas/common.js';
import {
  type EventDetails,
  type EventPlan,
  MAX_BUDGET_INR,
  MAX_GUESTS,
  MIN_BUDGET_INR,
  MIN_GUESTS,
  eventDetailsSchema,
} from '../schemas/planner.js';
import { programmeWindow } from '../tools/reality/permission-letters.js';
import { averagesAt, listedPlace } from '../tools/reality/weather-lines.js';
import { weatherContextLine } from '../tools/reality/weather-words.js';
import type { RouterArgs } from './router.js';

/** The four answers the planner needs before it can run. */
export const REQUIRED_FIELDS = ['eventType', 'date', 'guests', 'budget'] as const;
export type RequiredField = (typeof REQUIRED_FIELDS)[number];

const FIELD_WORDS: Readonly<Record<RequiredField, string>> = {
  eventType: 'the kind of event',
  date: 'the date',
  guests: 'how many guests',
  budget: 'the budget',
};

/**
 * The season on the event's date from the offline averages (the city's region, else north
 * India's), so a general answer does not call kulfi refreshing at a January night party.
 */
function seasonLine(event: EventDetails, plan?: EventPlan): string {
  const hours = programmeWindow(event, plan);
  return weatherContextLine(averagesAt(listedPlace(event.city), event.date, hours));
}

/**
 * A few lines about the event and plan on screen (with its city and the season's weather), for
 * the router prompt.
 * @example
 * contextLines(undefined, undefined); // []
 */
export function contextLines(event?: EventDetails, plan?: EventPlan): string[] {
  if (event === undefined) return [];
  const lines = [
    `Event: ${EVENT_TYPE_LABELS[event.eventType]}, ${event.date}, ${String(event.guests)} guests, budget ${formatInr(event.budget)}, ${event.venue}${event.startTime === undefined ? '' : `, starts ${event.startTime}`}.`,
  ];
  if (event.city !== undefined) lines.push(`City: ${event.city}.`);
  if (event.notes !== undefined) lines.push(`Notes: ${event.notes}`);
  lines.push(seasonLine(event, plan));
  if (plan === undefined) return [...lines, 'No plan yet.'];
  const blocks = plan.schedule.map((item) => `${item.start}-${item.end} ${item.title}`).join('; ');
  lines.push(`Plan schedule: ${blocks}.`);
  lines.push(`Plan budget lines add up to ${formatInr(budgetTotal(plan.budget))}.`);
  lines.push(`Plan checklist: ${String(plan.checklist.length)} tasks.`);
  return lines;
}

const inRange = (value: number | undefined, min: number, max: number): number | undefined =>
  value !== undefined && value >= min && value <= max ? value : undefined;

function validDate(date: string | undefined, today: string): string | undefined {
  if (date === undefined || !isoDateSchema.safeParse(date).success) return undefined;
  return isPastDate(date, today) ? undefined : date;
}

/**
 * Form values from the router's arguments; out-of-range or malformed values are dropped.
 * @example
 * formFillFrom({ guests: 300, budget: 200000 }, '2026-12-14'); // { guests: 300, budget: 200000 }
 */
export function formFillFrom(args: RouterArgs, today: string): FormFill {
  const date = validDate(args.date, today);
  const guests = inRange(args.guests, MIN_GUESTS, MAX_GUESTS);
  const budget = inRange(args.budget, MIN_BUDGET_INR, MAX_BUDGET_INR);
  const start =
    args.startTime !== undefined && hhmmSchema.safeParse(args.startTime).success
      ? args.startTime
      : undefined;
  const notes = args.notes?.trim();
  const city = args.city?.trim();
  return {
    ...(args.eventType === undefined ? {} : { eventType: args.eventType }),
    ...(date === undefined ? {} : { date }),
    ...(guests === undefined ? {} : { guests }),
    ...(budget === undefined ? {} : { budget }),
    ...(args.venue === undefined ? {} : { venue: args.venue }),
    ...(start === undefined ? {} : { startTime: start }),
    ...(notes === undefined || notes === '' ? {} : { notes }),
    ...(city === undefined || city === '' ? {} : { city }),
  };
}

/**
 * The required answers still missing from a fill, in plain words.
 * @example
 * missingFields({ guests: 300 }); // ['the kind of event', 'the date', 'the budget']
 */
export function missingFields(fill: FormFill): string[] {
  return REQUIRED_FIELDS.filter((field) => fill[field] === undefined).map(
    (field) => FIELD_WORDS[field],
  );
}

/**
 * Merges a newer fill over an older one (a WhatsApp chat collects the details over messages).
 * @example
 * mergeFill({ guests: 100 }, { budget: 50000 }); // { guests: 100, budget: 50000 }
 */
export function mergeFill(older: FormFill, newer: FormFill): FormFill {
  return { ...older, ...newer };
}

/**
 * The event details when a fill has all four required answers; undefined otherwise.
 * @example
 * eventFromFill({ eventType: 'meetup', date: '2027-01-20', guests: 40, budget: 20000 })?.venue; // 'indoor'
 */
export function eventFromFill(fill: FormFill): EventDetails | undefined {
  const { eventType, date, guests, budget } = fill;
  if (
    eventType === undefined ||
    date === undefined ||
    guests === undefined ||
    budget === undefined
  ) {
    return undefined;
  }
  // The planner's own schema has the last word (and cleans and redacts the notes).
  const parsed = eventDetailsSchema.safeParse({
    eventType,
    date,
    guests,
    budget,
    venue: fill.venue ?? 'indoor',
    ...(fill.startTime === undefined ? {} : { startTime: fill.startTime }),
    ...(fill.notes === undefined ? {} : { notes: fill.notes }),
    ...(fill.city === undefined ? {} : { city: fill.city }),
  });
  return parsed.success ? parsed.data : undefined;
}
