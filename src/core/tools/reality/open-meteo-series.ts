/**
 * Open-Meteo's hourly and daily series, read into the weather facts an event needs.
 *
 * Responsibility: the forecast's numbers for the event's own hours (lowest and highest
 * temperature, the highest chance of rain, thunderstorm and fog codes), the same week in past
 * years as medians with the share of wet days, and the past-year windows the archive can already
 * serve. Boundary: pure; the server fetches, raw JSON is read only through open-meteo-raw.ts's
 * schemas, and today's date is passed in.
 */
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, addDaysIso, daysBetween } from '../../dates.js';
import type { WeatherFacts } from '../../schemas/weather.js';
import type { EventHours } from './india-climate.js';
import { type ArchiveSeries, type ForecastSeries, OPEN_METEO_SOURCE } from './open-meteo-raw.js';

/** Open-Meteo forecasts today plus fifteen days. */
export const FORECAST_HORIZON_DAYS = 15;
/** The archive (ERA5) trails today by about five days; a window must end before this. */
export const ARCHIVE_LAG_DAYS = 6;
/** Past years compare the same week: the date and three days either side. */
const WEEK_SPAN_DAYS = 3;
/** A day with at least this much rain (mm) counts as wet, as in the offline averages. */
const WET_DAY_MM = 1;
/** WMO weather codes: 45/48 fog, 95–99 thunderstorm. */
const FOG_CODES: ReadonlySet<number> = new Set([45, 48]);
const STORM_FROM_CODE = 95;
/** Visibility under a kilometre counts as fog. */
const FOG_VISIBILITY_M = 1_000;
/** Morning hours when fog slows vendors and early guests (minutes after midnight). */
const MORNING_FOG = { start: 5 * MINUTES_PER_HOUR, end: 10 * MINUTES_PER_HOUR } as const;

/** What a summary needs besides the series: the day, the event's hours and the place shown. */
export interface SeriesInput {
  readonly date: string;
  readonly hours: EventHours;
  readonly place: string;
}

/** Minutes from `day`'s midnight to an "YYYY-MM-DDTHH:MM" stamp (NaN for a malformed one). */
function offsetFrom(day: string, stamp: string): number {
  const hour = Number(stamp.slice(11, 13));
  const minute = Number(stamp.slice(14, 16));
  return daysBetween(day, stamp.slice(0, 10)) * MINUTES_PER_DAY + hour * MINUTES_PER_HOUR + minute;
}

/** The hour blocks the event touches: from the hour it starts in to the hour it ends. */
function inHours(hours: EventHours): (offset: number) => boolean {
  const from = Math.floor(hours.start / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
  return (offset) => offset >= from && offset <= hours.end;
}

/** The numbers of `values` whose stamp passes `keep` (nulls dropped). */
function picked(
  stampList: readonly string[],
  values: readonly (number | null)[] | undefined,
  keep: (offset: number) => boolean,
  day: string,
): number[] {
  if (values === undefined) return [];
  return stampList.flatMap((stamp, index) => {
    const value = values[index];
    return value === null || value === undefined || !keep(offsetFrom(day, stamp)) ? [] : [value];
  });
}

const whole = (value: number): number => Math.max(-60, Math.min(60, Math.round(value)));

function median(values: readonly number[]): number | undefined {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid];
  if (upper === undefined) return undefined;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] ?? upper) + upper) / 2;
}

/** The event-hours range, present only when at least one hour had a value. */
function eventRange(temps: readonly number[]): Pick<WeatherFacts, 'eventLowC' | 'eventHighC'> {
  if (temps.length === 0) return {};
  return { eventLowC: whole(Math.min(...temps)), eventHighC: whole(Math.max(...temps)) };
}

/**
 * The forecast for the event: the day's low and high, the event hours' range and highest chance
 * of rain, thunderstorms during the event, and fog during it or in the morning. Undefined when
 * the reply has no low or high for the day.
 * @example
 * summariseForecast(raw, { date: '2026-12-20', hours: { start: 1140, end: 1320 }, place: 'Delhi' })?.basis; // 'forecast'
 */
export function summariseForecast(
  raw: ForecastSeries,
  input: SeriesInput,
): WeatherFacts | undefined {
  const { daily, hourly } = raw;
  const day = daily.time.indexOf(input.date);
  const low = daily.temperature_2m_min[day];
  const high = daily.temperature_2m_max[day];
  if (low === null || low === undefined || high === null || high === undefined) return undefined;
  const during = inHours(input.hours);
  const foggyHours = (offset: number): boolean =>
    during(offset) || (offset >= MORNING_FOG.start && offset <= MORNING_FOG.end);
  const inSeries = (values: readonly (number | null)[] | undefined, keep = during): number[] =>
    picked(hourly.time, values, keep, input.date);
  const chances = inSeries(hourly.precipitation_probability);
  const dayChance = daily.precipitation_probability_max?.[day] ?? undefined;
  const chance = chances.length > 0 ? Math.max(...chances) : dayChance;
  const codes = inSeries(hourly.weather_code, foggyHours);
  const fogCode = codes.some((code) => FOG_CODES.has(code));
  const lowVisibility = inSeries(hourly.visibility, foggyHours).some((m) => m < FOG_VISIBILITY_M);
  return {
    basis: 'forecast',
    place: input.place,
    date: input.date,
    lowC: whole(Math.min(low, high)),
    highC: whole(Math.max(low, high)),
    ...eventRange(inSeries(hourly.temperature_2m)),
    ...(chance === undefined ? {} : { rainChance: Math.max(0, Math.min(100, Math.round(chance))) }),
    fog: fogCode || lowVisibility,
    storm: inSeries(hourly.weather_code).some((code) => code >= STORM_FROM_CODE),
    source: { ...OPEN_METEO_SOURCE },
  };
}

/** One past year's days: lows, highs, event-hours lows and highs, and whether each was wet. */
interface YearDays {
  readonly lows: number[];
  readonly highs: number[];
  readonly eventLows: number[];
  readonly eventHighs: number[];
  readonly wet: boolean[];
}

function yearDays(raw: ArchiveSeries, hours: EventHours): YearDays {
  const days: YearDays = { lows: [], highs: [], eventLows: [], eventHighs: [], wet: [] };
  const during = inHours(hours);
  raw.daily.time.forEach((day, index) => {
    const low = raw.daily.temperature_2m_min[index];
    const high = raw.daily.temperature_2m_max[index];
    if (low === null || low === undefined || high === null || high === undefined) return;
    days.lows.push(low);
    days.highs.push(high);
    days.wet.push((raw.daily.precipitation_sum[index] ?? 0) >= WET_DAY_MM);
    const temps = picked(raw.hourly.time, raw.hourly.temperature_2m, during, day);
    if (temps.length === 0) return;
    days.eventLows.push(Math.min(...temps));
    days.eventHighs.push(Math.max(...temps));
  });
  return days;
}

/** How past years are summarised: which years count, and whether the month is a foggy one. */
export interface ArchiveInput extends SeriesInput {
  /** Fog is not in the archive: the region's foggy months stand in for it. */
  readonly fog: boolean;
  /** Fewer usable years than this gives no summary (the caller falls back to the averages). */
  readonly minYears: number;
}

/**
 * The same week in past years: median low, high and event-hours range, and the share of wet
 * days. Undefined when fewer than `minYears` years had numbers.
 * @example
 * summariseArchive([raw2025, raw2024], { date, hours, place: 'Delhi', fog: true, minYears: 2 })?.years; // 2
 */
export function summariseArchive(
  years: readonly ArchiveSeries[],
  input: ArchiveInput,
): WeatherFacts | undefined {
  const usable = years.map((raw) => yearDays(raw, input.hours)).filter((y) => y.lows.length > 0);
  const all = (key: keyof Omit<YearDays, 'wet'>): number[] => usable.flatMap((y) => y[key]);
  const low = median(all('lows'));
  const high = median(all('highs'));
  if (usable.length < input.minYears || low === undefined || high === undefined) return undefined;
  const wet = usable.flatMap((y) => y.wet);
  const eventLow = median(all('eventLows'));
  const eventHigh = median(all('eventHighs'));
  return {
    basis: 'past_years',
    place: input.place,
    date: input.date,
    lowC: whole(Math.min(low, high)),
    highC: whole(Math.max(low, high)),
    ...(eventLow === undefined || eventHigh === undefined
      ? {}
      : { eventLowC: whole(eventLow), eventHighC: whole(eventHigh) }),
    wetShare: Math.round((wet.filter(Boolean).length / wet.length) * 100) / 100,
    fog: input.fog,
    storm: false,
    years: usable.length,
    source: { ...OPEN_METEO_SOURCE },
  };
}

/** A span of days the archive is asked for, both ends included. */
export interface DateWindow {
  readonly start: string;
  readonly end: string;
}

const isLeap = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** The same month and day in another year (29 Feb becomes 28 Feb in a common year). */
function sameDayIn(date: string, year: number): string {
  const monthDay = date.slice(5);
  const day = monthDay === '02-29' && !isLeap(year) ? '02-28' : monthDay;
  return `${String(year).padStart(4, '0')}-${day}`;
}

/**
 * The week around the same date in up to `years` earlier years, newest first, skipping any week
 * the archive cannot serve yet (it ends within ARCHIVE_LAG_DAYS of today).
 * @example
 * pastYearWindows('2027-01-06', '2026-12-16', 2); // [{ start: '2026-01-03', end: '2026-01-09' }, { start: '2025-01-03', end: '2025-01-09' }]
 */
export function pastYearWindows(date: string, today: string, years = 5): DateWindow[] {
  const latest = addDaysIso(today, -ARCHIVE_LAG_DAYS);
  const first = Number(date.slice(0, 4));
  const windows: DateWindow[] = [];
  for (let back = 1; back <= years + 1 && windows.length < years; back += 1) {
    const day = sameDayIn(date, first - back);
    const window = {
      start: addDaysIso(day, -WEEK_SPAN_DAYS),
      end: addDaysIso(day, WEEK_SPAN_DAYS),
    };
    if (window.end <= latest) windows.push(window);
  }
  return windows;
}
