/**
 * The weather lines a card shows: the numbers, the advice and when the live forecast opens.
 *
 * Responsibility: one shape for the chat card, the WhatsApp message and the toolkit panel: the
 * headline (where the numbers came from), at most two pieces of advice, and, for past years or
 * the averages, the day the real forecast becomes available; with no place, the question for
 * the city first. The tone is the most worrying advice's. Also the offline averages at a listed
 * place, which every door falls back to. Boundary: pure; advice is weather.ts's, words
 * weather-words.ts's.
 */
import { addDaysIso } from '../../dates.js';
import type { EventDetails, EventPlan } from '../../schemas/planner.js';
import type { WeatherFacts, WeatherReport } from '../../schemas/weather.js';
import { indianDate } from '../plan-words.js';
import { DEFAULT_REGION, type EventHours, normalsFor } from './india-climate.js';
import { type IndiaPlace, placeIn, placeLike, placeNamed } from './india-places.js';
import { FORECAST_HORIZON_DAYS } from './open-meteo-series.js';
import { type WeatherTone, weatherAdvice } from './weather.js';
import { weatherHeadline } from './weather-words.js';

/**
 * A listed place named by the text: its exact name or spelling, else one inside the words.
 * @example
 * listedPlace('Bombay')?.name; // 'Mumbai'
 */
export function listedPlace(text: string | undefined): IndiaPlace | undefined {
  const trimmed = text?.trim() ?? '';
  if (trimmed === '') return undefined;
  return placeNamed(trimmed) ?? placeIn(trimmed) ?? placeLike(trimmed);
}

/**
 * The offline averages at a listed place, or north India's when there is none.
 * @example
 * averagesAt(undefined, '2027-01-06', hours).place; // 'north India'
 */
export function averagesAt(
  place: IndiaPlace | undefined,
  date: string,
  hours: EventHours,
): WeatherFacts {
  return place === undefined
    ? normalsFor(DEFAULT_REGION, date, hours)
    : normalsFor(place.region, date, hours, place.name);
}

/** Advice lines a card shows under the numbers. */
const MAX_WEATHER_ADVICE = 2;

const TONE_RANK: Readonly<Record<WeatherTone, number>> = { ok: 0, warn: 1, risk: 2 };

/**
 * The worse of two tones.
 * @example
 * worseTone('ok', 'risk'); // 'risk'
 */
export function worseTone(a: WeatherTone, b: WeatherTone): WeatherTone {
  return TONE_RANK[b] > TONE_RANK[a] ? b : a;
}

/** Asked when no place is known: the numbers shown are north India's, which may not fit. */
export const ASK_CITY_LINE = 'Tell me the city for real weather, for example "weather in Jaipur".';

/** A weather card's lines and how worried it should look. */
export interface WeatherLines {
  readonly lines: string[];
  readonly tone: WeatherTone;
}

/**
 * When the live forecast opens: nothing for a forecast, a recorded day, or a date whose
 * forecast is already open (the averages then stand in because the service did not answer).
 * @example
 * forecastOpensLine(facts, '2026-12-16'); // ['Forecast opens on Tue, 22 Dec 2026.'] for 6 Jan 2027
 */
export function forecastOpensLine(facts: WeatherFacts, today: string | undefined): string[] {
  if (facts.basis === 'forecast' || facts.years === 1) return [];
  const opens = addDaysIso(facts.date, -FORECAST_HORIZON_DAYS);
  if (today !== undefined && opens <= today) return [];
  return [`Forecast opens on ${indianDate(opens)}.`];
}

/**
 * The weather lines for a card: the numbers, up to two pieces of advice and when the forecast
 * opens; with no place, the question for the city and north India's month line.
 * @example
 * weatherLines({ facts }, event, plan, '2026-12-16').lines[0]; // 'Weather in Delhi on Wed, 6 Jan 2027 (same week, past 5 years): …'
 */
export function weatherLines(
  report: WeatherReport,
  event: EventDetails,
  plan?: EventPlan,
  today?: string,
): WeatherLines {
  const { facts } = report;
  if (facts === undefined) return { lines: [ASK_CITY_LINE], tone: 'warn' };
  if (report.askCity === true) {
    return { lines: [ASK_CITY_LINE, weatherHeadline(facts)], tone: 'warn' };
  }
  const advice = weatherAdvice(facts, event, plan).slice(0, MAX_WEATHER_ADVICE);
  return {
    lines: [
      weatherHeadline(facts),
      ...advice.map((a) => a.text),
      ...forecastOpensLine(facts, today),
    ],
    tone: advice.reduce<WeatherTone>((tone, a) => worseTone(tone, a.tone), 'ok'),
  };
}
