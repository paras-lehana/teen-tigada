/**
 * The one door to Open-Meteo: three pinned endpoints and a careful GET.
 *
 * Responsibility: build every request URL from a fixed base with `searchParams` only (a city
 * name or coordinates can never change the host or path), check the host against the pinned
 * set before each call, send a plain GET (no credentials, no redirects) bounded by a per-call
 * timeout joined with the caller's signal, refuse a body over 256 KB while it streams, and read
 * the JSON through core's zod contract. Boundary: the only module that talks to open-meteo.com.
 * A failure is a value with a fixed reason, never thrown and never carrying upstream text.
 */
import type { z } from 'zod';
import { INDIA_TIME_ZONE } from '../../core/dates.js';
import { type Result, err, ok } from '../../core/result.js';

/** The three Open-Meteo endpoints; nothing else is ever fetched. */
export const OPEN_METEO_URLS = {
  forecast: 'https://api.open-meteo.com/v1/forecast',
  archive: 'https://archive-api.open-meteo.com/v1/archive',
  geocoding: 'https://geocoding-api.open-meteo.com/v1/search',
} as const;

/** Hosts a request may reach (checked before every fetch). */
const PINNED_HOSTS: ReadonlySet<string> = new Set(
  Object.values(OPEN_METEO_URLS).map((url) => new URL(url).host),
);

/** A reply larger than this is refused: a day or a week of hours is a few kilobytes. */
export const MAX_WEATHER_BODY_BYTES = 256 * 1024;

/** Why a call gave nothing: the daily allowance is spent, or the service did not answer well. */
export type WeatherFailure = 'budget' | 'unreachable';

/** The hourly and daily fields each endpoint is asked for (the zod contracts read exactly these). */
const FORECAST_FIELDS = {
  hourly: 'temperature_2m,precipitation_probability,weather_code,visibility',
  daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
} as const;
const ARCHIVE_FIELDS = {
  hourly: 'temperature_2m',
  daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
} as const;

/** Coordinates and a span of days, the only things a weather request carries. */
export interface SpotDays {
  readonly lat: number;
  readonly lon: number;
  readonly start: string;
  readonly end: string;
}

function withParams(base: string, params: Readonly<Record<string, string>>): URL {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url;
}

/** Two decimals (about a kilometre): enough for weather, and all that leaves the server. */
export const roundedCoordinate = (value: number): string => value.toFixed(2);

function spotParams(
  spot: SpotDays,
  fields: { readonly hourly: string; readonly daily: string },
): Record<string, string> {
  return {
    latitude: roundedCoordinate(spot.lat),
    longitude: roundedCoordinate(spot.lon),
    timezone: INDIA_TIME_ZONE,
    start_date: spot.start,
    end_date: spot.end,
    hourly: fields.hourly,
    daily: fields.daily,
  };
}

/**
 * The forecast request for a span of days at a spot.
 * @example
 * forecastUrl({ lat: 28.61, lon: 77.21, start: '2026-12-20', end: '2026-12-20' }).host; // 'api.open-meteo.com'
 */
export function forecastUrl(spot: SpotDays): URL {
  return withParams(OPEN_METEO_URLS.forecast, spotParams(spot, FORECAST_FIELDS));
}

/** The archive request (ERA5) for one past span of days at a spot. */
export function archiveUrl(spot: SpotDays): URL {
  return withParams(OPEN_METEO_URLS.archive, spotParams(spot, ARCHIVE_FIELDS));
}

/** The place search: one Indian match, in English. */
export function geocodeUrl(city: string): URL {
  return withParams(OPEN_METEO_URLS.geocoding, {
    name: city,
    count: '1',
    language: 'en',
    format: 'json',
    countryCode: 'IN',
  });
}

/** Lets go of a body we will not read; never waits on it (a stream may settle late or never). */
function release(body: ReadableStream | ReadableStreamDefaultReader | null): void {
  body?.cancel().catch(() => undefined);
}

function joined(chunks: readonly Uint8Array[], size: number): string {
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** The body as text, or undefined once it passes the size cap (the stream is then cancelled). */
async function cappedText(response: Response): Promise<string | undefined> {
  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared > MAX_WEATHER_BODY_BYTES || response.body === null) {
    release(response.body);
    return declared > MAX_WEATHER_BODY_BYTES ? undefined : '';
  }
  const reader: ReadableStreamDefaultReader<unknown> = response.body.getReader();
  const chunks: Uint8Array[] = [];
  const drain = async (size: number): Promise<string | undefined> => {
    const read = await reader.read();
    if (read.done) return joined(chunks, size);
    const chunk = read.value;
    if (!(chunk instanceof Uint8Array) || size + chunk.byteLength > MAX_WEATHER_BODY_BYTES) {
      release(reader);
      return undefined;
    }
    chunks.push(chunk);
    return drain(size + chunk.byteLength);
  };
  return drain(0);
}

function parsedJson<T>(text: string, schema: z.ZodType<T>): T | undefined {
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * One GET to a pinned Open-Meteo host, read through `schema`; `signal` is the caller's (or the
 * lookup's overall deadline) and `timeoutMs` bounds this call alone.
 * @example
 * await getOpenMeteo(fetch, forecastUrl(spot), forecastSeriesSchema, signal, 4_000); // { ok: true, value: … }
 */
export async function getOpenMeteo<T>(
  fetchFn: typeof fetch,
  url: URL,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<Result<T, WeatherFailure>> {
  if (url.protocol !== 'https:' || !PINNED_HOSTS.has(url.host)) return err('unreachable');
  try {
    const response = await fetchFn(url, {
      method: 'GET',
      redirect: 'error',
      credentials: 'omit',
      headers: { accept: 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
    if (!response.ok) {
      release(response.body);
      return err('unreachable');
    }
    const text = await cappedText(response);
    const value = text === undefined ? undefined : parsedJson(text, schema);
    return value === undefined ? err('unreachable') : ok(value);
  } catch {
    return err('unreachable');
  }
}
