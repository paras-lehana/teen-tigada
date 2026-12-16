/**
 * The weather's numbers in words: a card's headline, one spoken sentence, and a line for the
 * assistant's view of the page.
 *
 * Responsibility: say where each number came from in the same breath ("Forecast for …", "same
 * week, past 5 years", "offline averages"), the day's range and the event's own hours, and rain
 * as a chance or as days in ten; for voice and WhatsApp, the same facts in one sentence with
 * degrees in words. Boundary: pure formatting of WeatherFacts; no advice (weather.ts) and no
 * numbers of its own.
 */
import type { WeatherFacts } from '../../schemas/weather.js';
import { indianDate } from '../plan-words.js';

/** Month names as a spoken sentence and the averages line say them. */
const WEATHER_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAYS_IN_TEN = 10;

/** A question about the weather itself (English and Hinglish): the answer speaks the numbers. */
export const WEATHER_WORDS =
  /\bweather\b|\bforecast\b|\bmausam\b|\btemperatures?\b|\bthand\b|\bsardi\b|\bgarmi\b|\bkohra\b|\bfog(?:gy)?\b|\bheat ?wave\b|\brain(?:s|y|ing)?\b|\bbaa?rish\b|\bcold\b|\bhot\b|\bdegrees?\b/i;

/** "early January", "mid July", "late December". */
function partOfMonth(isoDate: string): string {
  const day = Number(isoDate.slice(8, 10));
  const month = WEATHER_MONTHS[Number(isoDate.slice(5, 7)) - 1] ?? '';
  if (day <= 10) return `early ${month}`;
  return day <= 20 ? `mid ${month}` : `late ${month}`;
}

const degrees = (value: number): string => `${String(value)}°C`;

/** "7–19°C", or one figure when the low and high agree. */
function rangeOf(low: number, high: number): string {
  return low === high ? degrees(low) : `${String(low)}–${degrees(high)}`;
}

/** "10–14°C during the event", or nothing when the event's hours are not known. */
function duringEvent(facts: WeatherFacts): string {
  const { eventLowC: low, eventHighC: high } = facts;
  if (low === undefined || high === undefined) return '';
  return low === high
    ? `; about ${degrees(low)} during the event`
    : `; ${rangeOf(low, high)} during the event`;
}

/** "rain on 3 days in 10", "rain is rare", "rain almost every day". */
function daysInTen(share: number): string {
  const days = Math.round(share * DAYS_IN_TEN);
  if (days === 0) return 'rain is rare';
  if (days === DAYS_IN_TEN) return 'rain almost every day';
  return `rain on ${String(days)} day${days === 1 ? '' : 's'} in ${String(DAYS_IN_TEN)}`;
}

/**
 * How likely rain is, in words: the forecast's chance, or the share of wet days.
 * @example
 * rainWords({ ...facts, rainChance: 60 }); // '60% chance during the event'
 */
export function rainWords(facts: WeatherFacts): string {
  if (facts.rainChance !== undefined) return `${String(facts.rainChance)}% chance during the event`;
  return daysInTen(facts.wetShare ?? 0);
}

/**
 * A card's first weather line: where the numbers came from, the range, the event's hours, rain.
 * @example
 * weatherHeadline(normalsFor('north', '2027-01-06')); // 'Typical for early January in north India (offline averages): 8–19°C; rain on 1 day in 10.'
 */
export function weatherHeadline(facts: WeatherFacts): string {
  const numbers = `${rangeOf(facts.lowC, facts.highC)}${duringEvent(facts)}`;
  const on = `${facts.place} on ${indianDate(facts.date)}`;
  if (facts.basis === 'forecast') {
    const rain =
      facts.rainChance === undefined
        ? ''
        : `; ${String(facts.rainChance)}% chance of rain during the event`;
    return `Forecast for ${on}: ${numbers}${rain}.`;
  }
  if (facts.basis === 'normals') {
    return `Typical for ${partOfMonth(facts.date)} in ${facts.place} (offline averages): ${numbers}; ${daysInTen(facts.wetShare ?? 0)}.`;
  }
  if (facts.years === 1) {
    return `Recorded weather in ${on}: ${numbers}; ${(facts.wetShare ?? 0) >= 0.5 ? 'it rained' : 'no rain'}.`;
  }
  const years = String(facts.years ?? 1);
  return `Weather in ${on} (same week, past ${years} years): usually ${numbers}; ${daysInTen(facts.wetShare ?? 0)}.`;
}

/** Degrees as a voice says them: "minus 2", "19". */
const spokenDegrees = (value: number): string =>
  value < 0 ? `minus ${String(-value)}` : String(value);

/**
 * The weather in one sentence for voice and WhatsApp: degrees in words, no symbols.
 * @example
 * weatherSpoken(facts); // 'In Delhi, that week is usually 7 to 19 degrees, about 10 during the event, with rain on 1 day in 10.'
 */
export function weatherSpoken(facts: WeatherFacts): string {
  const range = `${spokenDegrees(facts.lowC)} to ${spokenDegrees(facts.highC)} degrees`;
  const during =
    facts.eventLowC === undefined
      ? ''
      : `, about ${spokenDegrees(facts.eventLowC)} during the event`;
  const day = Number(facts.date.slice(8, 10));
  const month = WEATHER_MONTHS[Number(facts.date.slice(5, 7)) - 1] ?? '';
  if (facts.basis === 'forecast') {
    const rain =
      facts.rainChance === undefined
        ? ''
        : `, with a ${String(facts.rainChance)} percent chance of rain`;
    return `The forecast for ${facts.place} on ${String(day)} ${month} is ${range}${during}${rain}.`;
  }
  const share = daysInTen(facts.wetShare ?? 0);
  // "with rain is rare" reads wrong aloud; "with little rain" does not.
  const rain = share === 'rain is rare' ? 'little rain' : share;
  if (facts.basis === 'normals') {
    return `On average, ${partOfMonth(facts.date)} in ${facts.place} is ${range}${during}, with ${rain}.`;
  }
  return `In ${facts.place}, that week is usually ${range}${during}, with ${rain}.`;
}

/**
 * One line for the assistant's view of the page, so general answers fit the season.
 * @example
 * weatherContextLine(normalsFor('north', '2027-01-06', hours)); // 'Weather on the date (typical, offline averages for north India): 8–19°C; about 10°C during the event; rain on 1 day in 10.'
 */
export function weatherContextLine(facts: WeatherFacts): string {
  const numbers = `${rangeOf(facts.lowC, facts.highC)}${duringEvent(facts)}`;
  const line = `Weather on the date (typical, offline averages for ${facts.place}): ${numbers}; ${daysInTen(facts.wetShare ?? 0)}.`;
  return `${line}${seasonHint(facts)}`;
}

/** At or below this during the event (°C), food and drink suggestions should be warm. */
const WARM_FOOD_C = 15;
/** At or above this during the event (°C), they should be cooling. */
const COOL_FOOD_C = 34;

/** A nudge for food and drink answers, so "ice cream for a January dinner" comes with a warm side. */
function seasonHint(facts: WeatherFacts): string {
  const low = facts.eventLowC ?? facts.lowC;
  const high = facts.eventHighC ?? facts.highC;
  if (low <= WARM_FOOD_C) {
    return ' It is cold then: when suggesting food or drinks, lead with warm ones (chai, coffee, soup, gajar halwa, gulab jamun) and say it is because of the cold.';
  }
  if (high >= COOL_FOOD_C) {
    return ' It is hot then: when suggesting food or drinks, lead with cooling ones (nimbu pani, chaas, lassi, kulfi) and water, and say it is because of the heat.';
  }
  return '';
}
