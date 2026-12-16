/**
 * The hot-weather side of the season check: a hot menu served outdoors in the midday heat.
 *
 * Responsibility: when a change's words serve hot food or drinks ("lunch on the lawn at 1 PM with
 * hot soup") at an outdoor midday hour on a hot day, raise one caution with cold alternatives, the
 * mirror of the cold-menu caution for a winter night.
 * Boundary: pure; season.ts gathers the facts and joins this with the other cautions.
 */
import { MINUTES_PER_HOUR, minutesOfDay } from '../dates.js';
import type { ReviewIssue } from '../schemas/planner.js';
import type { WeatherFacts } from '../schemas/weather.js';
import { capitalised, indianDate } from '../tools/plan-words.js';
import { parseClock } from '../tools/what-if/what-if-when.js';
import { ruleIssue } from './rule-issue.js';
import { degreesWords, inTheOpen, servedAt } from './season-words.js';

/** At or above this (°C), hot food at midday in the open needs cold drinks beside it. */
const HOT_MENU_C = 34;
/** The hottest hours for food served outdoors: 11 AM to 4 PM. */
const HOT_SERVE_FROM = 11 * MINUTES_PER_HOUR;
const HOT_SERVE_UNTIL = 16 * MINUTES_PER_HOUR;

/** Hot food and drinks, by the words people use ("hot soup", "masala chai", "kadha"). */
const HOT_MENU_ITEMS: readonly (readonly [string, RegExp])[] = [
  ['hot soup', /\bsoups?\b/],
  ['chai', /\b(?:masala\s+)?chai\b|\btea\b/],
  ['hot coffee', /\b(?:hot|filter)\s+coffee\b/],
  ['hot snacks', /\bhot\s+(?:snacks?|food|drinks?)\b|\bpakod\w*|\bpakor\w*/],
  ['kadha', /\bkadha\b/],
];

/** What the hot-menu caution needs to know about the event and its day. */
export interface HotMenuFacts {
  readonly said: string | undefined;
  readonly date: string;
  readonly outdoor: boolean;
  /** The programme crosses the midday hours. */
  readonly middayOutside: boolean;
  /** The hottest the event's hours get, °C. */
  readonly highC: number;
  readonly facts: WeatherFacts;
}

/**
 * The hot-menu caution, or undefined.
 * @example
 * hotMenuIssue({ said: 'lunch on the lawn at 1 pm with hot soup', date: '2027-05-14',
 *   outdoor: true, middayOutside: true, highC: 40, facts })?.id; // 'season-hot-menu'
 */
export function hotMenuIssue(input: HotMenuFacts): ReviewIssue | undefined {
  const words = (input.said ?? '').toLowerCase();
  const items = HOT_MENU_ITEMS.filter(([, pattern]) => pattern.test(words)).map(([label]) => label);
  if (items.length === 0 || input.highC < HOT_MENU_C) return undefined;
  if (!input.outdoor && !inTheOpen(words)) return undefined;
  const clock = parseClock(words);
  const at = clock === undefined ? undefined : minutesOfDay(clock);
  const midday =
    at === undefined ? input.middayOutside : at >= HOT_SERVE_FROM && at < HOT_SERVE_UNTIL;
  if (!midday) return undefined;
  const when = at === undefined ? 'midday' : servedAt(at);
  return ruleIssue({
    id: 'season-hot-menu',
    area: 'checklist',
    severity: 'medium',
    fixBy: 'you',
    message: `${capitalised(items.slice(0, 2).join(' and '))} at ${when} in the open on ${indianDate(input.date)}: ${degreesWords(input.facts, Math.round(input.highC), false)}.`,
    fix: 'Add cold drinks (nimbu pani, chaas, aam panna) and water stations, keep hot items small, and serve under shade.',
  });
}
