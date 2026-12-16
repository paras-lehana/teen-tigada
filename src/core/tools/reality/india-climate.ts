/**
 * India's weather by region and month: the offline averages behind every weather line when no
 * live forecast or past-years lookup is available.
 *
 * Responsibility: ten climate regions, each measured at one city over 2015–2024 (ERA5 reanalysis
 * through Open-Meteo's archive: monthly means of the daily low and high, the 8 PM temperature,
 * and the share of days with at least 1 mm of rain); and `normalsFor`, which turns a region and
 * a date (and the event's hours) into the same WeatherFacts a live lookup gives.
 * Boundary: data and arithmetic only; live lookups live in the server's weather client, and the
 * advice drawn from these facts in weather.ts and planner/season.ts. How the table was made:
 * docs/research/2026-12-16-weather-sources.md (private).
 */
import type { WeatherFacts } from '../../schemas/weather.js';

export const CLIMATE_REGIONS = [
  'north',
  'northwest',
  'west_coast',
  'deccan',
  'south',
  'south_east',
  'east',
  'northeast',
  'hills',
  'central',
] as const;
export type ClimateRegion = (typeof CLIMATE_REGIONS)[number];

/** Twelve monthly values, January first. */
type Months = readonly number[];

/** One region's averages, measured at the city named. */
export interface RegionNormals {
  readonly city: string;
  /** Mean daily low and high, °C. */
  readonly min: Months;
  readonly max: Months;
  /** Mean temperature at 8 PM, °C: what an evening event feels. */
  readonly evening: Months;
  /** Share of days with at least 1 mm of rain. */
  readonly wetShare: Months;
  /** Months (1–12) when morning and night fog are common. */
  readonly fogMonths: readonly number[];
}

/** ERA5 2015–2024 via Open-Meteo, one city per region (fetched 16 Dec 2026). */
export const CLIMATE_NORMALS: Readonly<Record<ClimateRegion, RegionNormals>> = {
  north: {
    city: 'Delhi',
    min: [8, 11, 16, 21, 25, 27, 27, 26, 25, 20, 14, 9],
    max: [19, 24, 29, 36, 39, 38, 34, 33, 33, 32, 27, 21],
    evening: [12, 16, 21, 28, 31, 33, 29, 28, 28, 25, 20, 14],
    wetShare: [0.12, 0.11, 0.14, 0.08, 0.14, 0.28, 0.72, 0.65, 0.39, 0.06, 0.03, 0.03],
    fogMonths: [12, 1],
  },
  northwest: {
    city: 'Jaipur',
    min: [8, 12, 17, 23, 26, 28, 26, 25, 24, 20, 15, 10],
    max: [21, 26, 31, 37, 40, 38, 33, 31, 32, 32, 28, 23],
    evening: [14, 18, 23, 29, 33, 32, 29, 27, 27, 25, 20, 15],
    wetShare: [0.06, 0.03, 0.1, 0.04, 0.08, 0.24, 0.67, 0.65, 0.38, 0.04, 0.04, 0.03],
    fogMonths: [12, 1],
  },
  west_coast: {
    city: 'Mumbai',
    min: [19, 20, 22, 25, 27, 27, 26, 25, 25, 25, 22, 21],
    max: [29, 31, 32, 33, 33, 30, 28, 28, 29, 31, 32, 31],
    evening: [23, 25, 26, 28, 29, 28, 27, 26, 27, 27, 27, 25],
    wetShare: [0.02, 0.01, 0.01, 0, 0.11, 0.86, 1, 0.97, 0.89, 0.36, 0.05, 0.03],
    fogMonths: [],
  },
  deccan: {
    city: 'Hyderabad',
    min: [17, 18, 21, 24, 26, 25, 23, 23, 23, 21, 19, 17],
    max: [29, 31, 35, 37, 37, 32, 29, 29, 29, 30, 29, 28],
    evening: [22, 24, 27, 30, 31, 28, 26, 25, 25, 24, 23, 22],
    wetShare: [0.04, 0.01, 0.04, 0.12, 0.18, 0.61, 0.67, 0.59, 0.65, 0.42, 0.13, 0.07],
    fogMonths: [],
  },
  south: {
    city: 'Bengaluru',
    min: [16, 16, 19, 21, 21, 20, 20, 20, 19, 19, 18, 17],
    max: [27, 30, 32, 34, 32, 28, 27, 27, 27, 27, 27, 26],
    evening: [21, 23, 26, 27, 25, 23, 22, 22, 22, 22, 21, 20],
    wetShare: [0.07, 0.03, 0.1, 0.16, 0.51, 0.7, 0.78, 0.69, 0.69, 0.53, 0.39, 0.19],
    fogMonths: [],
  },
  south_east: {
    city: 'Chennai',
    min: [22, 22, 24, 27, 28, 28, 27, 26, 26, 25, 24, 23],
    max: [28, 30, 32, 34, 35, 35, 34, 33, 32, 31, 29, 28],
    evening: [24, 25, 27, 29, 30, 30, 29, 29, 28, 27, 26, 25],
    wetShare: [0.18, 0.05, 0.07, 0.09, 0.18, 0.39, 0.54, 0.61, 0.65, 0.65, 0.7, 0.4],
    fogMonths: [],
  },
  east: {
    city: 'Kolkata',
    min: [13, 17, 21, 25, 27, 27, 26, 26, 26, 24, 19, 15],
    max: [25, 29, 33, 36, 35, 33, 31, 31, 31, 31, 29, 26],
    evening: [18, 21, 25, 28, 29, 29, 28, 28, 27, 26, 23, 19],
    wetShare: [0.06, 0.09, 0.19, 0.33, 0.46, 0.75, 0.96, 0.93, 0.88, 0.46, 0.08, 0.06],
    fogMonths: [12, 1],
  },
  northeast: {
    city: 'Guwahati',
    min: [12, 14, 18, 21, 23, 25, 26, 26, 25, 22, 17, 14],
    max: [23, 25, 29, 30, 30, 31, 31, 32, 31, 30, 28, 25],
    evening: [17, 19, 22, 24, 25, 27, 27, 28, 27, 25, 21, 18],
    wetShare: [0.15, 0.19, 0.24, 0.55, 0.82, 0.93, 0.95, 0.88, 0.84, 0.54, 0.11, 0.1],
    fogMonths: [12, 1],
  },
  hills: {
    city: 'Shimla',
    min: [-2, 0, 4, 8, 11, 15, 16, 16, 13, 8, 4, 0],
    max: [10, 12, 16, 21, 24, 25, 23, 22, 22, 19, 16, 13],
    evening: [2, 5, 9, 14, 17, 19, 18, 18, 16, 13, 8, 4],
    wetShare: [0.32, 0.29, 0.42, 0.39, 0.42, 0.54, 0.93, 0.9, 0.66, 0.16, 0.14, 0.12],
    fogMonths: [],
  },
  central: {
    city: 'Bhopal',
    min: [11, 14, 19, 24, 27, 26, 24, 23, 23, 21, 16, 13],
    max: [24, 28, 32, 38, 40, 36, 29, 28, 29, 31, 29, 25],
    evening: [16, 20, 25, 30, 33, 30, 26, 25, 25, 24, 21, 18],
    wetShare: [0.09, 0.02, 0.07, 0.05, 0.04, 0.53, 0.83, 0.83, 0.61, 0.17, 0.03, 0.07],
    fogMonths: [12, 1],
  },
};

/** No city known: north India's plains, the widest swing (said so in the words). */
export const DEFAULT_REGION: ClimateRegion = 'north';
/** How the averages are labelled wherever they are shown. */
export const NORMALS_SOURCE = {
  label: 'Averages for 2015–2024 (ERA5) via Open-Meteo.com, CC BY 4.0',
  url: 'https://open-meteo.com/',
} as const;

/** Minutes after midnight when evening starts (an event ending later feels the evening air). */
const EVENING_FROM = 17 * 60;
/** Minutes after midnight when the night sets in (closer to the day's low). */
const NIGHT_FROM = 21 * 60;

/** An event's hours in minutes after midnight; `end` may pass 1440 for a programme past midnight. */
export interface EventHours {
  readonly start: number;
  readonly end: number;
}

function monthValue(values: Months, month: number): number {
  return values[month - 1] ?? values[0] ?? 0;
}

/** The lowest and highest the event's own hours feel, estimated from the month's averages. */
function hoursRange(normals: RegionNormals, month: number, hours: EventHours): [number, number] {
  const low = monthValue(normals.min, month);
  const high = monthValue(normals.max, month);
  const evening = monthValue(normals.evening, month);
  const daytime = hours.start < EVENING_FROM;
  if (hours.end <= EVENING_FROM) return [Math.round(low + (high - low) * 0.4), high];
  const eventLow = hours.end >= NIGHT_FROM ? Math.round((evening + low) / 2) : evening;
  return [eventLow, daytime ? high : evening];
}

/**
 * The offline WeatherFacts for a region on a date, optionally for the event's hours.
 * @example normalsFor('north', '2027-01-01', { start: 1140, end: 1320 }).eventLowC; // 10
 */
export function normalsFor(
  region: ClimateRegion,
  isoDate: string,
  hours?: EventHours,
  place?: string,
): WeatherFacts {
  const normals = CLIMATE_NORMALS[region];
  const month = Number(isoDate.slice(5, 7));
  const range = hours === undefined ? undefined : hoursRange(normals, month, hours);
  return {
    basis: 'normals',
    place: place ?? (region === DEFAULT_REGION ? 'north India' : normals.city),
    date: isoDate,
    lowC: monthValue(normals.min, month),
    highC: monthValue(normals.max, month),
    ...(range === undefined ? {} : { eventLowC: range[0], eventHighC: range[1] }),
    wetShare: monthValue(normals.wetShare, month),
    fog: normals.fogMonths.includes(month),
    storm: false,
    source: { ...NORMALS_SOURCE },
  };
}
