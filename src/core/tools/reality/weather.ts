/**
 * What the weather on the date means for this event, as plain advice.
 *
 * Responsibility: turn WeatherFacts (a forecast, past years or the offline averages) into at most
 * a few pieces of advice by named thresholds: a cold evening (hot drinks, heaters or a bonfire
 * with permission, shawls; and hot food when the notes ask for ice cream or cold drinks), rain or
 * thunderstorms (cover outdoors, mats and arrival time indoors), heat (shade, water, later
 * blocks), fog (travel time), or no cover needed; skipping what the plan already covers.
 * Boundary: pure; every number comes from the facts. The card's lines are weather-lines.ts's,
 * the words for the numbers weather-words.ts's, the facts the server's weather client's or
 * india-climate.ts's.
 */
import type { EventDetails, EventPlan } from '../../schemas/planner.js';
import type { WeatherFacts } from '../../schemas/weather.js';
import { rainWords } from './weather-words.js';

/** At or below this during the event (°C), guests feel the cold. */
export const COLD_EVENT_C = 15;
/** At or below this, heaters and warm clothes are a must outdoors. */
export const VERY_COLD_EVENT_C = 10;
/** At or above this during the event (°C), heat needs shade and water. */
export const HOT_EVENT_C = 35;
/** Outdoors at or above this, heat is a risk, not a nuisance. */
const SCORCHING_EVENT_C = 40;
/** A forecast chance of rain (%) from which cover is worth booking. */
export const RAIN_LIKELY_PCT = 40;
/** A share of wet days from which rain is likely enough to plan for. */
export const WET_SHARE_LIKELY = 0.4;

/** Cold things on the menu, as people write them in the notes. */
const COLD_SERVE_WORDS =
  /\b(?:ice[ -]?creams?|kulfis?|chilled|cold (?:drinks?|coffees?)|(?:milk)?shakes?|soft drinks?|sodas?|mocktails?|falooda)\b/g;
/** Hot food or drink already in the notes: the cold-menu advice is not needed. */
const HOT_SERVE_WORDS = /\b(?:chai|tea|coffee|soup|hot (?:drinks?|snacks?|food))\b/;
/** Plan words that already cover each kind of weather. */
const RAIN_COVER_WORDS =
  /\b(?:tents?|canopy|canopies|tarpaulins?|shamiana|marquee|pandal|rain cover)\b/;
const INDOOR_RAIN_WORDS = /\bumbrellas?\b/;
const COLD_COVER_WORDS = /\b(?:heaters?|bonfire|angithi|blankets?|shawls?)\b/;
const HEAT_COVER_WORDS = /\b(?:shade|shamiana|coolers?|water stations?|ors)\b/;

export type WeatherTone = 'ok' | 'warn' | 'risk';
export const WEATHER_ADVICE_IDS = [
  'storm',
  'cold_menu',
  'rain',
  'cold_guests',
  'heat',
  'fog',
  'mild',
] as const;
export type WeatherAdviceId = (typeof WEATHER_ADVICE_IDS)[number];

/** One piece of advice, most pressing first. */
export interface WeatherAdvice {
  readonly id: WeatherAdviceId;
  readonly text: string;
  readonly tone: WeatherTone;
}

/** What the advice reads: the event's feel and what the notes and plan already say. */
interface Situation {
  readonly facts: WeatherFacts;
  readonly low: number;
  readonly high: number;
  readonly outdoor: boolean;
  readonly notes: string;
  readonly planText: string;
}

function situationOf(facts: WeatherFacts, event: EventDetails, plan?: EventPlan): Situation {
  const words =
    plan === undefined
      ? []
      : [
          ...plan.checklist.map((item) => item.task),
          ...plan.schedule.map((item) => item.title),
          ...plan.budget.map((line) => line.note),
        ];
  return {
    facts,
    low: facts.eventLowC ?? facts.lowC,
    high: facts.eventHighC ?? facts.highC,
    outdoor: event.venue === 'outdoor',
    notes: (event.notes ?? '').toLowerCase(),
    planText: words.join(' ').toLowerCase(),
  };
}

function rainLikely(facts: WeatherFacts): boolean {
  return (facts.rainChance ?? 0) >= RAIN_LIKELY_PCT || (facts.wetShare ?? 0) >= WET_SHARE_LIKELY;
}

/** "cold drinks and ice cream": the cold things the notes name, at most two. */
function coldServed(notes: string): string | undefined {
  const found = [...new Set(notes.match(COLD_SERVE_WORDS) ?? [])].slice(0, 2);
  return found.length === 0 ? undefined : found.join(' and ');
}

function stormAdvice(s: Situation): WeatherAdvice | undefined {
  if (!s.facts.storm) return undefined;
  return s.outdoor
    ? {
        id: 'storm',
        tone: 'risk',
        text: 'Thunderstorms are forecast: keep a covered space ready, switch off and cover the sound and power boards, and keep tall metal stands out of the open.',
      }
    : {
        id: 'storm',
        tone: 'warn',
        text: 'Thunderstorms are forecast: keep guests inside during lightning and allow extra time to travel.',
      };
}

function coldMenuAdvice(s: Situation): WeatherAdvice | undefined {
  const cold = coldServed(s.notes);
  if (s.low > COLD_EVENT_C || cold === undefined || HOT_SERVE_WORDS.test(s.notes)) return undefined;
  return {
    id: 'cold_menu',
    tone: 'warn',
    text: `Your notes ask for ${cold}, but it will be about ${String(s.low)}°C during the event: add hot drinks such as chai or coffee, soup or hot snacks.`,
  };
}

function rainAdvice(s: Situation): WeatherAdvice | undefined {
  if (!rainLikely(s.facts)) return undefined;
  const chance = rainWords(s.facts);
  if (s.outdoor) {
    if (RAIN_COVER_WORDS.test(s.planText)) return undefined;
    return {
      id: 'rain',
      tone: 'risk',
      text: `Rain is likely (${chance}): book a canopy or tent, and covers for the sound, power boards and food.`,
    };
  }
  if (INDOOR_RAIN_WORDS.test(s.planText)) return undefined;
  return {
    id: 'rain',
    tone: 'warn',
    text: `Rain is likely (${chance}): keep mats and umbrellas at the door, and tell guests to allow 20 extra minutes to arrive.`,
  };
}

function coldGuestsAdvice(s: Situation): WeatherAdvice | undefined {
  if (s.low > COLD_EVENT_C || COLD_COVER_WORDS.test(s.planText)) return undefined;
  const veryCold = s.low <= VERY_COLD_EVENT_C;
  const feel = `${veryCold ? 'Very cold' : 'Chilly'} during the event (about ${String(s.low)}°C)`;
  return s.outdoor
    ? {
        id: 'cold_guests',
        tone: veryCold ? 'risk' : 'warn',
        text: `${feel}: plan heaters or a bonfire pit (with the venue's permission), serve hot drinks and ask guests to bring shawls or jackets.`,
      }
    : {
        id: 'cold_guests',
        tone: 'warn',
        text: `${feel} outside: serve hot drinks as guests arrive and keep a corner for coats and shawls.`,
      };
}

function heatAdvice(s: Situation): WeatherAdvice | undefined {
  if (s.high < HOT_EVENT_C) return undefined;
  if (!s.outdoor) {
    return {
      id: 'heat',
      tone: 'warn',
      text: `Hot day (about ${String(s.high)}°C): check the fans or air conditioning and keep cool water at hand.`,
    };
  }
  if (HEAT_COVER_WORDS.test(s.planText)) return undefined;
  const tone = s.high >= SCORCHING_EVENT_C ? 'risk' : 'warn';
  return {
    id: 'heat',
    tone,
    text: `Hot during the event (about ${String(s.high)}°C): put up shade, set out water and ORS, and move long outdoor blocks to after 5 PM.`,
  };
}

function fogAdvice(s: Situation): WeatherAdvice | undefined {
  if (!s.facts.fog) return undefined;
  return {
    id: 'fog',
    tone: 'warn',
    text: 'Fog is likely: tell guests and vendors to allow extra travel time, early in the morning and late at night.',
  };
}

/**
 * The advice for this weather, most pressing first; "no cover needed" when nothing applies.
 * @example
 * weatherAdvice(normalsFor('north', '2027-01-06', { start: 1080, end: 1320 }), { ...event, notes: 'cold drinks and ice cream' })[0]?.id; // 'cold_menu'
 */
export function weatherAdvice(
  facts: WeatherFacts,
  event: EventDetails,
  plan?: EventPlan,
): WeatherAdvice[] {
  const s = situationOf(facts, event, plan);
  const found = [stormAdvice, coldMenuAdvice, rainAdvice, coldGuestsAdvice, heatAdvice, fogAdvice]
    .map((rule) => rule(s))
    .filter((advice): advice is WeatherAdvice => advice !== undefined);
  if (found.length > 0) return found;
  const range =
    s.low === s.high ? `about ${String(s.low)}°C` : `${String(s.low)}–${String(s.high)}°C`;
  // Cool or hot weather the plan already covers (heaters, shade) is not "mild": say it is covered.
  const covered = s.low <= COLD_EVENT_C || s.high >= HOT_EVENT_C;
  const extreme = s.low <= VERY_COLD_EVENT_C || s.high >= HOT_EVENT_C;
  return [
    {
      id: 'mild',
      tone: extreme ? 'warn' : 'ok',
      text: covered
        ? `${s.low <= COLD_EVENT_C ? 'Cold' : 'Hot'} during the event (${range}): your plan already has cover for it; keep it in place.`
        : `Mild weather (${range} during the event): no special weather cover needed.`,
    },
  ];
}
