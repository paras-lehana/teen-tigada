/**
 * What the people at a Plan B need: the weather they feel, food and water now, and who can run.
 *
 * Responsibility: the season line for drinks running out (hot, a cool evening, or neither), from
 * India's monthly averages where the event is (its city's climate region, else north India) for
 * the event's own hours; one short line for each need the drill's own steps do not answer
 * (hungry, thirsty, restless, unwell; the only number besides the plan's own is the emergency
 * number 112) and for another problem named in the same message; and how many volunteers can
 * leave for a shop run without leaving the desk and the stage empty. Boundary: pure; the
 * averages are reality/india-climate.ts's, the crew size the event kit's.
 */
import { countOf } from '../../format.js';
import { volunteerCount } from '../event-kit-crew.js';
import { DEFAULT_REGION, normalsFor } from '../reality/india-climate.js';
import { placeIn, placeNamed } from '../reality/india-places.js';
import type { Span } from '../schedule-ops.js';
import { type DrillContext, at, mealIndex } from './drill-context.js';
import { DISRUPTION_LABELS, type Disruption, type SituationNeed } from './drill-data.js';

/** At or above this (°C) during the event's hours, the heat is what hurts first. */
const HOT_FROM_C = 30;
/** At or below this (°C), the evening is cold enough for hot water or tea. */
const COLD_TO_C = 15;
/** With this many volunteers or more, two can leave for the shop. */
const CREW_FOR_TWO_RUNNERS = 4;
/** India's emergency number, the only figure a need line adds. */
export const EMERGENCY_NUMBER = '112';

/**
 * How the weather during the event's hours changes a drinks Plan B, from the month's averages.
 * @example
 * seasonLine(contextOn31December); // 'It is cool then (about 10°C on average in north India): offer hot water or tea, …'
 */
export function seasonLine(context: DrillContext): string {
  const city = context.event.city ?? '';
  const place = placeNamed(city) ?? placeIn(city);
  const start = Math.min(...context.spans.map((span) => span.from));
  const end = Math.max(...context.spans.map((span) => span.to));
  const hours = Number.isFinite(start) && Number.isFinite(end) ? { start, end } : undefined;
  const facts = normalsFor(place?.region ?? DEFAULT_REGION, context.event.date, hours, place?.name);
  const high = facts.eventHighC ?? facts.highC;
  const low = facts.eventLowC ?? facts.lowC;
  if (high >= HOT_FROM_C) {
    return `It is hot then (about ${high}°C on average in ${facts.place}): children and elders can feel unwell first, so keep them in the shade.`;
  }
  if (low <= COLD_TO_C) {
    return `It is cool then (about ${low}°C on average in ${facts.place}): offer hot water or tea, and keep elders and children warm.`;
  }
  return 'Children and elders feel it first; keep water near them.';
}

/**
 * Who goes to the shop: one volunteer (or a helper) when the crew is small, so the desk and the
 * stage are never left empty; two from a crew of four or more.
 * @example
 * shopRunners(50); // { step: 'one volunteer or a helper', team: 'One of you' }
 */
export function shopRunners(guests: number): { readonly step: string; readonly team: string } {
  return volunteerCount(guests) >= CREW_FOR_TWO_RUNNERS
    ? { step: 'two volunteers', team: 'Two of you' }
    : { step: 'one volunteer or a helper', team: 'One of you' };
}

/** "The 25 guests already there are" or "The guests already there are". */
function hereWords(context: DrillContext): string {
  const count = context.presentGuests;
  if (count === undefined) return 'The guests already there are';
  return `The ${countOf(count, 'guest')} already there ${count === 1 ? 'is' : 'are'}`;
}

function needLine(context: DrillContext, after: readonly Span[], need: SituationNeed): string {
  const here = hereWords(context);
  const meal = context.spans[mealIndex(context.spans)];
  const served = meal === undefined ? undefined : after.find((span) => span.title === meal.title);
  switch (need) {
    case 'hungry':
      return served === undefined
        ? `${here} hungry: put out snacks or fruit now.`
        : `${here} hungry: put out starters or snacks now; "${served.title}" is at ${at(served.from)}.`;
    case 'thirsty':
      return `${here} thirsty: put water and drinks out now, elders and children first.`;
    case 'restless':
      return `${here} getting restless: keep them busy with music or a game, and give them a short update often.`;
    case 'unwell':
      return `Someone feels unwell: take them to a quiet, airy spot with water, and call ${EMERGENCY_NUMBER} if it is serious.`;
  }
}

/**
 * Code's own lines for what the message added: each need the case does not answer, then any
 * other problem named ("You also mentioned …").
 * @example
 * extraLines(context, after, [], ['drinks_short']); // ['The 25 guests already there are hungry: …', 'You also mentioned …']
 */
export function extraLines(
  context: DrillContext,
  after: readonly Span[],
  covers: readonly SituationNeed[],
  also: readonly Disruption[],
): string[] {
  return [
    ...context.needs
      .filter((need) => !covers.includes(need))
      .map((need) => needLine(context, after, need)),
    ...also.map(
      (other) =>
        `You also mentioned: ${DISRUPTION_LABELS[other].toLowerCase()}. Run that Plan B too.`,
    ),
  ];
}
