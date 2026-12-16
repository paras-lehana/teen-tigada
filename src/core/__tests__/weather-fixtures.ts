/**
 * Recorded-style Open-Meteo replies for the weather suites: the same keys and shapes the live
 * service sends (hour stamps "YYYY-MM-DDTHH:MM", values that may be null), built small and
 * per test so every expected number is visible in the test that uses it.
 *
 * Responsibility: one forecast day (or two), one archive span, and one place search, as plain
 * JSON objects the code must read through its own zod contracts. Boundary: test code only.
 */
import { addDaysIso, daysBetween, twoDigits } from '../dates.js';

/** A value for one hour of a day (0–23), or null for a missing reading. */
type HourValue = (hour: number, day: number) => number | null;

/** Every day from `start` to `end`, both included. */
export function daysFrom(start: string, end: string): string[] {
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => addDaysIso(start, i));
}

function hours(start: string, end: string): { stamps: string[]; at: [number, number][] } {
  const days = daysFrom(start, end);
  const at: [number, number][] = days.flatMap((_, day) =>
    Array.from({ length: 24 }, (__, hour): [number, number] => [hour, day]),
  );
  const stamps = at.map(([hour, day]) => `${days[day] ?? start}T${twoDigits(hour)}:00`);
  return { stamps, at };
}

export interface ForecastSpec {
  readonly low: number | null;
  readonly high: number | null;
  readonly temp: HourValue;
  readonly rain?: HourValue;
  readonly code?: HourValue;
  readonly visibility?: HourValue;
  readonly dayRain?: number | null;
}

/**
 * GET /v1/forecast for `start`..`end`, the same low and high each day.
 * @example
 * forecastReply('2026-12-20', '2026-12-20', { low: 8, high: 19, temp: () => 12 });
 */
export function forecastReply(start: string, end: string, spec: ForecastSpec): object {
  const { stamps, at } = hours(start, end);
  const days = daysFrom(start, end);
  const each = (value: HourValue | undefined, fallback: number): (number | null)[] =>
    at.map(([hour, day]) => (value === undefined ? fallback : value(hour, day)));
  return {
    latitude: 28.625,
    longitude: 77.25,
    timezone: 'Asia/Kolkata',
    daily: {
      time: days,
      temperature_2m_max: days.map(() => spec.high),
      temperature_2m_min: days.map(() => spec.low),
      precipitation_probability_max: days.map(() => spec.dayRain ?? 0),
    },
    hourly: {
      time: stamps,
      temperature_2m: each(spec.temp, 0),
      precipitation_probability: each(spec.rain, 0),
      weather_code: each(spec.code, 1),
      visibility: each(spec.visibility, 20_000),
    },
  };
}

export interface ArchiveSpec {
  readonly low: number;
  readonly high: number;
  /** Millimetres of rain on the n-th day of the span. */
  readonly rainMm: (day: number) => number | null;
  readonly temp: HourValue;
}

/** GET /v1/archive for `start`..`end`. */
export function archiveReply(start: string, end: string, spec: ArchiveSpec): object {
  const { stamps, at } = hours(start, end);
  const days = daysFrom(start, end);
  return {
    latitude: 28.625,
    longitude: 77.25,
    daily: {
      time: days,
      temperature_2m_max: days.map(() => spec.high),
      temperature_2m_min: days.map(() => spec.low),
      precipitation_sum: days.map((_, day) => spec.rainMm(day)),
    },
    hourly: { time: stamps, temperature_2m: at.map(([hour, day]) => spec.temp(hour, day)) },
  };
}

/** GET /v1/search: one match, or none (the service then leaves `results` out). */
export function placeReply(match?: { name: string; latitude: number; longitude: number }): object {
  return match === undefined
    ? { generationtime_ms: 0.4 }
    : { results: [{ id: 1, country_code: 'IN', admin1: 'Rajasthan', ...match }] };
}

/** A Delhi winter day, hour by hour: 8 °C at dawn, 19 °C at 2–3 PM, 14 °C at 6 PM, 10 °C at 10 PM. */
const DELHI_WINTER_DAY = [
  8, 8, 8, 8, 8, 8, 8, 8, 10, 12, 14, 16, 17, 18, 19, 19, 17, 15, 14, 13, 12, 11, 10, 9,
];
export const delhiWinterTemp: HourValue = (hour) => DELHI_WINTER_DAY[hour] ?? 8;
