/**
 * Where the weather is wanted, and the answer from India's offline averages.
 *
 * Responsibility: pick the place in a fixed order (a city named in the message, then the event's
 * city, then a listed city in the notes); a listed city or spelling resolves at once, any other
 * name is passed on for a search only when it looks like a place name (letters, spaces, dots,
 * apostrophes, hyphens). With no place, the reply asks for the city and shows north India's
 * month. The offline client answers every lookup from the averages, labelled offline. Boundary:
 * no network; the live client is open-meteo.ts.
 */
import type { EventDetails, EventPlan } from '../../core/schemas/planner.js';
import type { WeatherOfflineReason, WeatherReport } from '../../core/schemas/weather.js';
import type { EventHours } from '../../core/tools/reality/india-climate.js';
import { type IndiaPlace, placeIn } from '../../core/tools/reality/india-places.js';
import { programmeWindow } from '../../core/tools/reality/permission-letters.js';
import { averagesAt, listedPlace } from '../../core/tools/reality/weather-lines.js';
import type { WeatherLookup } from '../assistant/types.js';

/** A name worth searching for: 2–60 letters, spaces, dots, apostrophes or hyphens. */
const SEARCHABLE_CITY = /^[\p{L} .'-]{2,60}$/u;

/** The place a lookup is for: listed, to search for, or unknown. */
export type PlaceAsked =
  | { readonly kind: 'listed'; readonly place: IndiaPlace }
  | { readonly kind: 'search'; readonly city: string }
  | { readonly kind: 'none' };

/** What a lookup is asked: the event, its plan for the hours, and a city from the message. */
export interface WeatherAsk {
  readonly event: EventDetails;
  readonly plan?: EventPlan;
  readonly city?: string;
}

function asked(name: string | undefined): PlaceAsked | undefined {
  const city = name?.trim() ?? '';
  if (city === '') return undefined;
  const listed = listedPlace(city);
  if (listed !== undefined) return { kind: 'listed', place: listed };
  return SEARCHABLE_CITY.test(city) ? { kind: 'search', city } : undefined;
}

/**
 * The place for a lookup: the message's city, the event's, then a listed city in the notes.
 * @example
 * placeAsked({ event: { ...event, city: 'Bombay' } }); // { kind: 'listed', place: Mumbai }
 */
export function placeAsked(ask: WeatherAsk): PlaceAsked {
  const named = asked(ask.city) ?? asked(ask.event.city);
  if (named !== undefined) return named;
  const inNotes = placeIn(ask.event.notes ?? '');
  return inNotes === undefined ? { kind: 'none' } : { kind: 'listed', place: inNotes };
}

/** The event's hours, from its plan or the usual start and length for its kind. */
export function eventHoursOf(ask: WeatherAsk): EventHours {
  return programmeWindow(ask.event, ask.plan);
}

/**
 * No place known: ask for the city, with north India's month meanwhile.
 * @example
 * askForCity(event, hours).askCity; // true
 */
export function askForCity(
  event: EventDetails,
  hours: EventHours,
  offline?: WeatherOfflineReason,
): WeatherReport {
  return {
    askCity: true,
    facts: averagesAt(undefined, event.date, hours),
    ...(offline === undefined ? {} : { offline }),
  };
}

/**
 * The averages for a place (or north India's when the place could not be found), with why.
 * @example
 * averagesFor(mumbai, event, hours, 'unreachable').facts?.basis; // 'normals'
 */
export function averagesFor(
  place: IndiaPlace | undefined,
  event: EventDetails,
  hours: EventHours,
  offline: WeatherOfflineReason,
): WeatherReport {
  return { facts: averagesAt(place, event.date, hours), offline };
}

/**
 * The offline client: every answer from the averages, for a listed city or north India.
 * @example
 * (await createOfflineWeatherClient()({ event })).offline; // 'off'
 */
export function createOfflineWeatherClient(): WeatherLookup {
  return (ask) => {
    const hours = eventHoursOf(ask);
    const where = placeAsked(ask);
    if (where.kind === 'none') return Promise.resolve(askForCity(ask.event, hours, 'off'));
    const place = where.kind === 'listed' ? where.place : undefined;
    return Promise.resolve(averagesFor(place, ask.event, hours, 'off'));
  };
}
