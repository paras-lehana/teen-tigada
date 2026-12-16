/**
 * The weather client: real weather for an event's date and city, or India's offline averages.
 *
 * Responsibility: find the place (weather-place.ts; an unlisted city is searched in India and
 * takes the nearest listed city's climate region), then pick the source by the date: a live
 * forecast within fifteen days, the same week in the past five years further out, the recorded
 * day for a date already past. Caches (place 30 days, a missing place 1 day, forecast 1 hour,
 * past weeks 30 days), one flight per key and a daily allowance keep within the free service's
 * fair use; a 6 s deadline bounds the whole lookup. Any failure answers with the region's
 * averages and says why. Boundary: only a city name and rounded coordinates leave the server,
 * and nothing is logged; HTTP details are open-meteo-http.ts's.
 */
import type { z } from 'zod';
import {
  INDIA_TIME_ZONE,
  MINUTES_PER_DAY,
  addDaysIso,
  daysBetween,
  localDate,
  monthOf,
} from '../../core/dates.js';
import { type Result, err, ok } from '../../core/result.js';
import { MAX_CITY_CHARS } from '../../core/schemas/planner.js';
import type { WeatherFacts } from '../../core/schemas/weather.js';
import { sanitizeUserText } from '../../core/text.js';
import { CLIMATE_NORMALS } from '../../core/tools/reality/india-climate.js';
import { type IndiaPlace, nearestPlace } from '../../core/tools/reality/india-places.js';
import {
  type ArchiveSeries,
  type ForecastSeries,
  type GeocodeReply,
  archiveSeriesSchema,
  forecastSeriesSchema,
  geocodeSchema,
} from '../../core/tools/reality/open-meteo-raw.js';
import {
  ARCHIVE_LAG_DAYS,
  type DateWindow,
  FORECAST_HORIZON_DAYS,
  type SeriesInput,
  pastYearWindows,
  summariseArchive,
  summariseForecast,
} from '../../core/tools/reality/open-meteo-series.js';
import type { WeatherLookup } from '../assistant/types.js';
import type { WeatherConfig } from '../config-services.js';
import { createDailyBudget } from '../genai/daily-budget.js';
import { type LruCache, createLruCache } from '../genai/lru-cache.js';
import { type SingleFlight, createSingleFlight } from '../genai/single-flight.js';
import {
  type WeatherFailure,
  archiveUrl,
  forecastUrl,
  geocodeUrl,
  getOpenMeteo,
} from './open-meteo-http.js';
import {
  askForCity,
  averagesFor,
  createOfflineWeatherClient,
  eventHoursOf,
  placeAsked,
} from './weather-place.js';

/** How long one call and the whole lookup may take, and the calls a day (tests pass smaller). */
export interface WeatherLimits {
  readonly callMs: number;
  readonly totalMs: number;
  readonly dailyCalls: number;
}
/** 4 s a call, 6 s a lookup, and half of Open-Meteo's free 10,000 calls a day. */
export const WEATHER_LIMITS: WeatherLimits = { callMs: 4_000, totalMs: 6_000, dailyCalls: 5_000 };
const WEATHER_BUDGET_KEY = 'open-meteo';
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const CACHE_ENTRIES = 500;
const PAST_YEARS = 5;
/** Fewer usable past years than this and the averages answer instead. */
const MIN_PAST_YEARS = 2;

type Fetched<V> = Result<V, WeatherFailure>;

/** A cache with its single flight: one load per key at a time, good answers kept. */
interface Store<V> {
  readonly cache: LruCache<V>;
  readonly flight: SingleFlight<Fetched<V>>;
}

function storeOf<V>(ttlMs: number, now: () => number): Store<V> {
  return {
    cache: createLruCache<V>({ maxEntries: CACHE_ENTRIES, ttlMs, now }),
    flight: createSingleFlight<Fetched<V>>(),
  };
}

async function remembered<V>(
  store: Store<V>,
  key: string,
  load: () => Promise<Fetched<V>>,
): Promise<Fetched<V>> {
  const hit = store.cache.get(key);
  if (hit !== undefined) return ok(hit);
  const result = await store.flight(key, load);
  if (result.ok) store.cache.set(key, result.value);
  return result;
}

const spotKey = (place: IndiaPlace): string => `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;

/** The facts or why there are none. */
function factsOr(facts: WeatherFacts | undefined): Fetched<WeatherFacts> {
  return facts === undefined ? err('unreachable') : ok(facts);
}

/** The worst failure among several calls: a spent allowance says more than a slow reply. */
function failureOf(replies: readonly Fetched<unknown>[]): WeatherFailure {
  return replies.some((reply) => !reply.ok && reply.error === 'budget') ? 'budget' : 'unreachable';
}

/**
 * The live client, or the offline one when the config says so.
 * @example
 * const weather = createWeatherClient(config.services.weather, fetch, Date.now);
 * (await weather({ event })).facts?.basis; // 'forecast' within 15 days
 */
export function createWeatherClient(
  config: WeatherConfig,
  fetchFn: typeof fetch,
  now: () => number,
  limits: WeatherLimits = WEATHER_LIMITS,
): WeatherLookup {
  if (!config.live) return createOfflineWeatherClient();
  const budget = createDailyBudget({ dailyLimit: limits.dailyCalls, now });
  const places = createLruCache<IndiaPlace>({ maxEntries: CACHE_ENTRIES, ttlMs: 30 * DAY_MS, now });
  const missing = createLruCache<true>({ maxEntries: CACHE_ENTRIES, ttlMs: DAY_MS, now });
  const search = createSingleFlight<Fetched<GeocodeReply>>();
  const forecasts = storeOf<ForecastSeries>(HOUR_MS, now);
  const weeks = storeOf<ArchiveSeries>(30 * DAY_MS, now);

  async function call<T>(url: URL, schema: z.ZodType<T>, signal: AbortSignal): Promise<Fetched<T>> {
    if (!budget.available(WEATHER_BUDGET_KEY)) return err('budget');
    budget.spend(WEATHER_BUDGET_KEY);
    return getOpenMeteo(fetchFn, url, schema, signal, limits.callMs);
  }

  /** An unlisted city: its first Indian match, the nearest listed city's region; a miss is kept a day. */
  async function searchCity(
    city: string,
    signal: AbortSignal,
  ): Promise<Fetched<IndiaPlace | undefined>> {
    const key = city.toLowerCase();
    const known = places.get(key);
    if (known !== undefined) return ok(known);
    if (missing.get(key) === true) return ok(undefined);
    const reply = await search(key, () => call(geocodeUrl(city), geocodeSchema, signal));
    if (!reply.ok) return reply;
    const first = reply.value.results?.[0];
    if (first === undefined) {
      missing.set(key, true);
      return ok(undefined);
    }
    const name = sanitizeUserText(first.name, MAX_CITY_CHARS) || city;
    const { region } = nearestPlace(first.latitude, first.longitude);
    const place = { name, region, lat: first.latitude, lon: first.longitude };
    places.set(key, place);
    return ok(place);
  }

  function week(
    place: IndiaPlace,
    days: DateWindow,
    signal: AbortSignal,
  ): Promise<Fetched<ArchiveSeries>> {
    const spot = { lat: place.lat, lon: place.lon, ...days };
    return remembered(weeks, `wk:${spotKey(place)}:${days.start}:${days.end}`, () =>
      call(archiveUrl(spot), archiveSeriesSchema, signal),
    );
  }

  async function forecast(
    place: IndiaPlace,
    series: SeriesInput,
    today: string,
    signal: AbortSignal,
  ): Promise<Fetched<WeatherFacts>> {
    const last = addDaysIso(today, FORECAST_HORIZON_DAYS);
    const next = addDaysIso(series.date, 1);
    const end = series.hours.end > MINUTES_PER_DAY && next <= last ? next : series.date;
    const spot = { lat: place.lat, lon: place.lon, start: series.date, end };
    const raw = await remembered(forecasts, `fc:${spotKey(place)}:${series.date}:${end}`, () =>
      call(forecastUrl(spot), forecastSeriesSchema, signal),
    );
    return raw.ok ? factsOr(summariseForecast(raw.value, series)) : raw;
  }

  async function archived(
    place: IndiaPlace,
    series: SeriesInput,
    windows: readonly DateWindow[],
    signal: AbortSignal,
  ): Promise<Fetched<WeatherFacts>> {
    const replies = await Promise.all(windows.map((days) => week(place, days, signal)));
    const years = replies.flatMap((reply) => (reply.ok ? [reply.value] : []));
    const fog = CLIMATE_NORMALS[place.region].fogMonths.includes(monthOf(series.date));
    const minYears = windows.length === 1 ? 1 : MIN_PAST_YEARS;
    const facts = summariseArchive(years, { ...series, fog, minYears });
    return facts === undefined ? err(failureOf(replies)) : ok(facts);
  }

  /** The source the date calls for: forecast, past years, or the recorded day. */
  function factsFor(
    place: IndiaPlace,
    series: SeriesInput,
    today: string,
    signal: AbortSignal,
  ): Promise<Fetched<WeatherFacts>> {
    const ahead = daysBetween(today, series.date);
    if (ahead > FORECAST_HORIZON_DAYS) {
      return archived(place, series, pastYearWindows(series.date, today, PAST_YEARS), signal);
    }
    if (ahead > -ARCHIVE_LAG_DAYS) return forecast(place, series, today, signal);
    return archived(place, series, [{ start: series.date, end: series.date }], signal);
  }

  return async (ask) => {
    const hours = eventHoursOf(ask);
    const deadline = AbortSignal.timeout(limits.totalMs);
    const signal = ask.signal === undefined ? deadline : AbortSignal.any([ask.signal, deadline]);
    const where = placeAsked(ask);
    if (where.kind === 'none') return askForCity(ask.event, hours);
    const found = where.kind === 'listed' ? ok(where.place) : await searchCity(where.city, signal);
    if (!found.ok) return averagesFor(undefined, ask.event, hours, found.error);
    if (found.value === undefined) return askForCity(ask.event, hours);
    const place = found.value;
    const today = localDate(now(), INDIA_TIME_ZONE);
    const series = { date: ask.event.date, hours, place: place.name };
    const facts = await factsFor(place, series, today, signal);
    return facts.ok ? { facts: facts.value } : averagesFor(place, ask.event, hours, facts.error);
  };
}

export { createOfflineWeatherClient };
