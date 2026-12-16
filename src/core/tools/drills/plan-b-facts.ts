/**
 * The facts a written Plan B may use: every figure the model may write, written by code.
 *
 * Responsibility: the event, the schedule before and after code's recovery (each time in 12-hour
 * and 24-hour form), the budget lines, the contingency floor, the money code moved and the
 * figures read from the message (minutes late, guests already there), as short lines; code's own
 * Plan B as lines; and the extra figures a reply may use (whole hours, the emergency number).
 * The server's prompt and the checks in the server and the browser read the same lines, so a
 * figure is allowed in one place exactly when it is allowed in the other. Boundary: pure strings.
 */
import { minutesOfDay } from '../../dates.js';
import { countOf, formatInr, formatPercent } from '../../format.js';
import { wholeHourFigures } from '../../genai/faithfulness.js';
import { EVENT_TYPE_LABELS } from '../../planner/event-type-labels.js';
import { CATEGORY_LABELS } from '../../planner/event-types.js';
import { MIN_CONTINGENCY_SHARE, minContingency } from '../../planner/plan-math.js';
import type { EventDetails, ScheduleItem } from '../../schemas/planner.js';
import { clockWords, indianDate } from '../plan-words.js';
import type { DrillDetails } from './drill-data.js';
import { EMERGENCY_NUMBER } from './drill-needs.js';
import type { DrillResult } from './drills.js';

/** What the facts are about: the event before, code's Plan B, and what the message said. */
export interface PlanBFactsInput {
  readonly event: EventDetails;
  readonly base: DrillResult;
  readonly details: DrillDetails;
}

function scheduleFact(label: string, item: ScheduleItem): string {
  return `${label}: ${clockWords(item.start)} (${item.start}) to ${clockWords(item.end)} (${item.end}): ${item.title}, run by ${item.owner}.`;
}

function messageFacts(details: DrillDetails): string[] {
  const needs = details.needs ?? [];
  return [
    ...(details.delayMinutes === undefined
      ? []
      : [`From the message: about ${countOf(details.delayMinutes, 'minute')} late or held up.`]),
    ...(details.presentGuests === undefined
      ? []
      : [`From the message: ${countOf(details.presentGuests, 'guest')} already at the venue.`]),
    ...(needs.length === 0
      ? []
      : [`From the message: the people already there are ${needs.join(' and ')}.`]),
  ];
}

/**
 * The facts as lines; every figure in them is written by code.
 * @example
 * planBFacts({ event, base, details: {} })[0]; // 'Event: Birthday party on …, indoors, for 50 guests, budget ₹2,00,000.'
 */
export function planBFacts(input: PlanBFactsInput): string[] {
  const { event, base } = input;
  const budget = base.plan.budget
    .map((line) => `${CATEGORY_LABELS[line.category]} ${formatInr(line.amount)}`)
    .join('; ');
  return [
    `Event: ${EVENT_TYPE_LABELS[event.eventType]} on ${indianDate(event.date)} (${event.date}), ${event.venue === 'outdoor' ? 'outdoors' : 'indoors'}, for ${countOf(event.guests, 'guest')}, budget ${formatInr(event.budget)}.`,
    ...base.before.map((item) => scheduleFact('Schedule before', item)),
    ...base.after.map((item) => scheduleFact('Schedule after (final)', item)),
    `Budget lines after code's Plan B: ${budget}.`,
    `Contingency must stay at least ${formatInr(minContingency(event.budget))} (${formatPercent(MIN_CONTINGENCY_SHARE)} of the budget).`,
    ...base.budgetMoves.map(
      (move) =>
        `Money code moved: ${CATEGORY_LABELS[move.category]} from ${formatInr(move.from)} to ${formatInr(move.to)}.`,
    ),
    ...messageFacts(input.details),
  ];
}

/**
 * Code's own Plan B as lines: what the model starts from, and figures it may repeat.
 * @example
 * codePlanLines(base)[0]; // 'Plan B: the birthday person is 45 minutes late'
 */
export function codePlanLines(base: DrillResult): string[] {
  // Steps are named in words: a digit here would let the model write that figure anywhere.
  const [first, second, third] = base.recovery;
  return [
    base.title,
    ...base.cascade.map((line) => `Knock-on: ${line}`),
    `First step: ${first}`,
    `Second step: ${second}`,
    `Third step: ${third}`,
    ...base.extras,
    ...base.messages.map((message) => `To ${message.to}: ${message.text}`),
  ];
}

/**
 * Figures a written Plan B may use besides the facts: whole hours of every time before and
 * after ("dinner at 8"), and the emergency number.
 * @example
 * planBAllowed(base); // ['18', '6', '19', '7', …, '112']
 */
export function planBAllowed(base: DrillResult): string[] {
  const times = [...base.before, ...base.after].flatMap((item) => [item.start, item.end]);
  return [...wholeHourFigures(times.map(minutesOfDay)), EMERGENCY_NUMBER];
}
