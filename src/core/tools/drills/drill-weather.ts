/**
 * The heavy-rain Plan B drill.
 *
 * Responsibility: outdoors, the programme moves under cover (the start slips while sound, power
 * boards and food go under a tent, paid from spare contingency); indoors, the start slips while
 * guests arrive through flooded roads. Either way: the cascade, a three-step recovery, the new
 * schedule and three short messages, with a monsoon warning from June to September.
 * Boundary: pure; drills.ts re-checks the new plan with the rules.
 */
import { monthOf } from '../../dates.js';
import { MONSOON_MONTHS } from '../../planner/risks.js';
import {
  type DrillCase,
  type DrillContext,
  at,
  blockAt,
  endLine,
  fromContingency,
  mealNotice,
  spareContingency,
  spendWords,
} from './drill-context.js';
import { pushFrom } from '../schedule-ops.js';

const COVER = 'a tent or tarpaulin cover and mats';

function monsoonLine(context: DrillContext): string | undefined {
  return MONSOON_MONTHS.has(monthOf(context.event.date))
    ? 'It is monsoon season (June to September): keep the cover booked, not on call.'
    : undefined;
}

function outdoorRain(context: DrillContext): DrillCase {
  const first = blockAt(context.spans, 0);
  const spans = pushFrom(context.spans, 0, context.delay, context.limit);
  const start = blockAt(spans, 0).from;
  const spend = spareContingency(context);
  return {
    title: `Plan B: heavy rain at an open-air ${context.label}`,
    cascade: [
      `Rain soaks the open-air ${context.label}: sound, power boards and food stations get wet.`,
      `"${first.title}" moves from ${at(first.from)} to ${at(start)} while everything goes under cover.`,
      endLine(context, spans),
      monsoonLine(context) ?? 'Guests arrive late and wet, and the entrance turns muddy.',
    ],
    recovery: [
      'Switch off and cover the sound and power boards first, then move food stations under cover.',
      `Start at ${at(start)} instead of ${at(first.from)}; ${spendWords(spend, COVER)}.`,
      'Put mats and a volunteer with umbrellas at the entrance, and tell guests the new time.',
    ],
    spans,
    moves: fromContingency(context, 'logistics', spend, COVER),
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: heavy rain. Cover the sound and power boards, move food under cover and lay mats. We start at ${at(start)}.`,
      },
      {
        to: 'Tent and sound vendor',
        text: `Heavy rain at the venue. Please put the cover over the stage, seating and food area and move the sound under it before ${at(start)}.`,
      },
      {
        to: 'Guests',
        text: `It is raining, so we now start at ${at(start)} under cover. Please come carefully; there are mats at the entrance.`,
      },
    ],
  };
}

function indoorRain(context: DrillContext): DrillCase {
  const first = blockAt(context.spans, 0);
  const spans = pushFrom(context.spans, 0, context.delay, context.limit);
  const start = blockAt(spans, 0).from;
  const cascade = [
    'Guests reach late; roads and parking may flood.',
    `"${first.title}" moves from ${at(first.from)} to ${at(start)} so late guests do not miss it.`,
    'Wet floors at the entrance can make people slip.',
  ];
  const monsoon = monsoonLine(context);
  return {
    title: `Plan B: heavy rain before the ${context.label}`,
    cascade: monsoon === undefined ? cascade : [...cascade, monsoon],
    recovery: [
      'Lay mats at the entrance and keep a volunteer there with umbrellas.',
      `Start at ${at(start)} instead of ${at(first.from)}; later blocks move back with it.`,
      'Message guests the new time and the easiest way in.',
    ],
    spans,
    moves: [],
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: heavy rain. Mats and umbrellas at the entrance, please. We start at ${at(start)}.`,
      },
      mealNotice(context, spans, 'heavy rain is delaying guests'),
      {
        to: 'Guests',
        text: `It is raining hard, so we now start at ${at(start)}. Take care on the way.`,
      },
    ],
  };
}

/**
 * Heavy rain: outdoors the programme moves under cover, paid from contingency; indoors the start
 * slips while guests arrive.
 * @example
 * heavyRain(outdoorContext).moves.length; // 2 (contingency → logistics)
 */
export function heavyRain(context: DrillContext): DrillCase {
  return context.event.venue === 'outdoor' ? outdoorRain(context) : indoorRain(context);
}
