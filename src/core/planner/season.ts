/**
 * Season sense: what the weather on the date means for the menu, the gear and the guests.
 *
 * Responsibility: five cautions, each a review issue the person decides on (source 'rule', fixBy
 * 'you'), so none ever sends a plan back and none is one of the Devil's Advocate's 13 rules:
 * a cold-only menu on a cold night or day (season-cold-menu), stage gear left uncovered in dew,
 * fog or rain (season-gear-cover), an outdoor night cold enough for heaters (season-cold-guests),
 * an outdoor midday in great heat (season-heat) and an outdoor event in a rainy spell
 * (season-rain). The temperatures come from WeatherFacts: a live forecast or past years for the
 * event's own date when the server has one, else India's monthly averages for the event's city
 * (north India when no city is known), for the event's own hours. With `said` (a change someone
 * asked for) the menu and gear cautions read those words; without it they read the plan.
 * Boundary: pure; the facts are passed in, the words come from code, never from what was typed.
 */
import { MINUTES_PER_HOUR, minutesOfDay } from '../dates.js';
import type { EventDetails, EventPlan, ReviewIssue } from '../schemas/planner.js';
import type { WeatherFacts } from '../schemas/weather.js';
import { capitalised, indianDate } from '../tools/plan-words.js';
import { DEFAULT_REGION, normalsFor } from '../tools/reality/india-climate.js';
import { placeIn, placeNamed } from '../tools/reality/india-places.js';
import { programmeWindow } from '../tools/reality/permission-letters.js';
import { parseClock } from '../tools/what-if/what-if-when.js';
import { ruleIssue } from './rule-issue.js';
import { hotMenuIssue } from './season-heat.js';
import {
  coldMenu,
  degreesWords,
  gearNamed,
  inTheOpen,
  leftUncovered,
  listWords,
  monthName,
  seasonRainWords,
  servedAt,
} from './season-words.js';

/** At or below this at night (°C), a menu of only cold food leaves guests shivering. */
const COLD_NIGHT_C = 15;
/** At or below this as the day's high (°C), cold food is unwelcome even by day. */
const COLD_DAY_C = 18;
/** At or below this at night (°C), dew settles on gear and guests want heaters. */
const DEW_NIGHT_C = 12;
/** At or above this (°C), an outdoor midday needs shade and water. */
const HEAT_C = 36;
/** The hardest sun, in minutes after midnight: 11 AM to 4 PM. */
const MIDDAY_FROM = 11 * MINUTES_PER_HOUR;
const MIDDAY_UNTIL = 16 * MINUTES_PER_HOUR;
/** After 6 PM and before 9 AM, food is served in the night's cold. */
const SERVE_NIGHT_FROM = 18 * MINUTES_PER_HOUR;
const SERVE_DAY_FROM = 9 * MINUTES_PER_HOUR;
/** A forecast chance of rain (%) that wets uncovered gear, that calls for a backup, that is likely. */
const GEAR_RAIN_CHANCE = 30;
const BACKUP_RAIN_CHANCE = 40;
const LIKELY_RAIN_CHANCE = 60;
/** A month with this share of wet days or more is a rainy spell. */
const RAINY_SHARE = 0.35;

/** What the season check reads. `weather` counts only when it is for the event's own date. */
export interface SeasonInput {
  readonly event: EventDetails;
  readonly plan: Pick<EventPlan, 'schedule'>;
  /** The words of a change someone asked for, if any. */
  readonly said?: string;
  readonly weather?: WeatherFacts;
}

/** The facts worked out once per check. */
interface Season {
  readonly event: EventDetails;
  readonly facts: WeatherFacts;
  readonly outdoor: boolean;
  /** The programme runs past 6 PM. */
  readonly night: boolean;
  readonly middayOutside: boolean;
  readonly lowC: number;
  readonly highC: number;
  readonly month: string;
}

/**
 * The weather the cautions use: `weather` when it is for the event's date, else the monthly
 * averages for the event's city (north India when unknown), for the programme's hours.
 * @example
 * seasonFacts({ ...event, date: '2027-01-01' }, plan).place; // 'north India'
 */
export function seasonFacts(
  event: EventDetails,
  plan: Pick<EventPlan, 'schedule'>,
  weather?: WeatherFacts,
): WeatherFacts {
  if (weather?.date === event.date) return weather;
  const city = event.city ?? '';
  const place = placeNamed(city) ?? placeIn(city);
  const hours = programmeWindow(event, plan);
  return normalsFor(place?.region ?? DEFAULT_REGION, event.date, hours, place?.name);
}

function seasonOf(input: SeasonInput): Season {
  const { event, plan } = input;
  const facts = seasonFacts(event, plan, input.weather);
  const hours = programmeWindow(event, plan);
  return {
    event,
    facts,
    outdoor: event.venue === 'outdoor',
    night: hours.end > SERVE_NIGHT_FROM,
    middayOutside: hours.start < MIDDAY_UNTIL && hours.end > MIDDAY_FROM,
    lowC: facts.eventLowC ?? facts.lowC,
    highC: facts.eventHighC ?? facts.highC,
    month: monthName(event.date),
  };
}

function tempWords(season: Season, night: boolean): string {
  return degreesWords(season.facts, Math.round(night ? season.lowC : season.highC), night);
}

/** True when rain or a storm is likely enough to cover gear (`chance` for a forecast). */
function wetEnough(facts: WeatherFacts, chance: number): boolean {
  if (facts.storm) return true;
  if (facts.rainChance !== undefined) return facts.rainChance >= chance;
  return (facts.wetShare ?? 0) >= RAINY_SHARE;
}

/** What is served and when (minutes after midnight; unknown when the words name no time). */
interface Served {
  readonly menu: ReturnType<typeof coldMenu>;
  readonly at: number | undefined;
}

/** The menu's words and when it is served: the change's words, or a block whose title is cold. */
function menuServed(plan: SeasonInput['plan'], said?: string): Served {
  if (said !== undefined) {
    const clock = parseClock(said);
    return { menu: coldMenu(said), at: clock === undefined ? undefined : minutesOfDay(clock) };
  }
  const block = plan.schedule.find((item) => coldMenu(item.title.toLowerCase()).items.length > 0);
  const title = block?.title.toLowerCase() ?? '';
  return { menu: coldMenu(title), at: minutesOfDay(block?.start ?? '00:00') };
}

function coldMenuIssue(season: Season, input: SeasonInput): ReviewIssue | undefined {
  const { menu, at } = menuServed(input.plan, input.said);
  const atNight = at === undefined ? season.night : at >= SERVE_NIGHT_FROM || at < SERVE_DAY_FROM;
  const cold = atNight ? season.lowC <= COLD_NIGHT_C : season.highC <= COLD_DAY_C;
  if (menu.items.length === 0 || !cold) return undefined;
  const items = `${menu.chilled ? 'chilled ' : ''}${listWords(menu.items.slice(0, 2))}`;
  const what = capitalised(`${menu.only ? 'only ' : ''}${items}`);
  const date = indianDate(season.event.date);
  const unnamed = `${atNight ? 'an evening' : 'a daytime'} event on ${date}`;
  const when = at === undefined ? unnamed : `${servedAt(at)} on ${date}`;
  return ruleIssue({
    id: 'season-cold-menu',
    area: 'checklist',
    severity: season.outdoor || inTheOpen(input.said ?? '') ? 'medium' : 'low',
    fixBy: 'you',
    message: `${what} at ${when}: ${tempWords(season, atNight)}.`,
    fix: 'Add a hot counter (masala chai, coffee, soup, gajar halwa or gulab jamun) and keep one cold item as a dessert.',
  });
}

/**
 * Gear left in dew, fog or rain: with words, gear they put in the open or uncovered ("the console
 * on the open lawn, no canopy"); on a review, an outdoor night's stage when dew is likely.
 */
function gearCoverIssue(season: Season, said: string | undefined): ReviewIssue | undefined {
  const words = said ?? '';
  const gear = said === undefined ? ['Stage, sound and lights'] : gearNamed(words);
  const inOpen = said === undefined ? season.outdoor : inTheOpen(words);
  const dew = season.night && (season.facts.fog || season.lowC <= DEW_NIGHT_C);
  const wet = said !== undefined && wetEnough(season.facts, GEAR_RAIN_CHANCE);
  const uncovered = said === undefined || leftUncovered(words);
  if (gear.length === 0 || !inOpen || !uncovered || !(dew || wet)) return undefined;
  const what = capitalised(listWords(gear));
  const why = dew
    ? `${what} in the open at night in ${season.month}: ${season.facts.fog ? 'dew and fog wet' : 'dew wets'} screens and mixers.`
    : `${what} in the open: ${seasonRainWords(season.facts, season.month)}.`;
  return ruleIssue({
    id: 'season-gear-cover',
    area: 'checklist',
    severity: said === undefined ? 'low' : 'medium',
    fixBy: 'you',
    message: why,
    fix: 'Put screens, the sound desk and power boards under a canopy or waterproof cover, off the grass, with cables taped and dry.',
  });
}

function coldGuestsIssue(season: Season): ReviewIssue | undefined {
  if (!season.outdoor || !season.night || season.lowC > DEW_NIGHT_C) return undefined;
  return ruleIssue({
    id: 'season-cold-guests',
    area: 'checklist',
    severity: 'low',
    fixBy: 'you',
    message: `An outdoor night on ${indianDate(season.event.date)}: ${tempWords(season, true)}.`,
    fix: 'Book heaters or angithis where the venue allows, warm seating, and tell guests to dress warm.',
  });
}

function heatIssue(season: Season): ReviewIssue | undefined {
  if (!season.outdoor || !season.middayOutside || season.highC < HEAT_C) return undefined;
  return ruleIssue({
    id: 'season-heat',
    area: 'schedule',
    severity: 'medium',
    fixBy: 'you',
    message: `An outdoor afternoon on ${indianDate(season.event.date)}: ${tempWords(season, false)}.`,
    fix: 'Shade (shamiana) over seats, water and ORS stations; move long blocks to after 5 PM.',
  });
}

function rainIssue(season: Season): ReviewIssue | undefined {
  const { facts } = season;
  if (!season.outdoor || !wetEnough(facts, BACKUP_RAIN_CHANCE)) return undefined;
  const likely = facts.storm || (facts.rainChance ?? 0) >= LIKELY_RAIN_CHANCE;
  return ruleIssue({
    id: 'season-rain',
    area: 'checklist',
    severity: likely ? 'medium' : 'low',
    fixBy: 'you',
    message: `${capitalised(seasonRainWords(season.facts, season.month))} for an outdoor event on ${indianDate(season.event.date)}.`,
    fix: 'Book a covered backup space or waterproof tents, and decide a call-off time.',
  });
}

/**
 * The season's cautions for an event and its plan, or for a change's words. Each is the
 * person's call: none sends a plan back.
 * @example
 * seasonIssues({ event: { ...event, venue: 'outdoor', date: '2027-01-01' }, plan }).map((i) => i.id);
 * // ['season-gear-cover', 'season-cold-guests']
 */
export function seasonIssues(input: SeasonInput): ReviewIssue[] {
  const season = seasonOf(input);
  const found = [
    coldMenuIssue(season, input),
    gearCoverIssue(season, input.said),
    coldGuestsIssue(season),
    heatIssue(season),
    hotMenuIssue({ ...season, said: input.said, date: season.event.date }),
    rainIssue(season),
  ];
  return found.flatMap((issue) => issue ?? []);
}
