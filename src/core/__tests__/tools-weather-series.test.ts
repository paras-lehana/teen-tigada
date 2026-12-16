/**
 * Open-Meteo's series read into weather facts: the forecast for the event's own hours (rain
 * chance, thunderstorm and fog codes, low visibility, a programme past midnight, missing values),
 * past years as medians with the share of wet days, and the past-year windows the archive can
 * serve five days behind today.
 */
import { describe, expect, it } from 'vitest';
import {
  OPEN_METEO_SOURCE,
  archiveSeriesSchema,
  forecastSeriesSchema,
  geocodeSchema,
} from '../tools/reality/open-meteo-raw.js';
import {
  pastYearWindows,
  summariseArchive,
  summariseForecast,
} from '../tools/reality/open-meteo-series.js';
import {
  type ForecastSpec,
  archiveReply,
  delhiWinterTemp,
  forecastReply,
  placeReply,
} from './weather-fixtures.js';

const DAY = '2026-12-20';
/** A birthday party from 6:30 PM to 10:30 PM. */
const EVENING = { start: 18 * 60 + 30, end: 22 * 60 + 30 };
const INPUT = { date: DAY, hours: EVENING, place: 'Delhi' };

function forecast(spec: Partial<ForecastSpec> = {}, end = DAY) {
  const raw = forecastReply(DAY, end, { low: 8, high: 19, temp: delhiWinterTemp, ...spec });
  return forecastSeriesSchema.parse(raw);
}

describe('summariseForecast', () => {
  it('takes the day’s range and the event hours’ range and highest chance of rain', () => {
    const facts = summariseForecast(forecast({ rain: (hour) => (hour >= 20 ? 30 : 10) }), INPUT);
    expect(facts).toEqual({
      basis: 'forecast',
      place: 'Delhi',
      date: DAY,
      lowC: 8,
      highC: 19,
      eventLowC: 10,
      eventHighC: 14,
      rainChance: 30,
      fog: false,
      storm: false,
      source: OPEN_METEO_SOURCE,
    });
  });

  it('reads fog in the morning or during the event, and thunder only during the event', () => {
    const at = (hour: number, value: number, other: number) => (h: number) =>
      h === hour ? value : other;
    expect(summariseForecast(forecast({ code: at(7, 45, 1) }), INPUT)?.fog).toBe(true);
    expect(summariseForecast(forecast({ code: at(13, 48, 1) }), INPUT)?.fog).toBe(false);
    expect(summariseForecast(forecast({ visibility: at(21, 600, 9_000) }), INPUT)?.fog).toBe(true);
    expect(summariseForecast(forecast({ code: at(20, 95, 1) }), INPUT)?.storm).toBe(true);
    expect(summariseForecast(forecast({ code: at(15, 99, 1) }), INPUT)?.storm).toBe(false);
  });

  it('tolerates missing hours and gives nothing without the day’s low or high', () => {
    const gaps = forecast({ temp: (hour) => (hour === 22 ? null : delhiWinterTemp(hour, 0)) });
    expect(summariseForecast(gaps, INPUT)).toMatchObject({ eventLowC: 11, eventHighC: 14 });
    const noRain = forecast({ rain: () => null, dayRain: 55 });
    expect(summariseForecast(noRain, INPUT)?.rainChance).toBe(55);
    expect(summariseForecast(forecast({ low: null }), INPUT)).toBeUndefined();
    expect(summariseForecast(forecast(), { ...INPUT, date: '2026-12-21' })).toBeUndefined();
  });

  it('follows a programme past midnight into the next day’s hours', () => {
    const late = forecast({ temp: (hour, day) => (day === 1 && hour <= 1 ? 5 : 12) }, '2026-12-21');
    const facts = summariseForecast(late, { ...INPUT, hours: { start: 21 * 60, end: 25 * 60 } });
    expect(facts).toMatchObject({ eventLowC: 5, eventHighC: 12 });
  });
});

describe('summariseArchive', () => {
  const week = (start: string, end: string, low: number, wetDay: number) =>
    archiveSeriesSchema.parse(
      archiveReply(start, end, {
        low,
        high: low + 11,
        rainMm: (day) => (day === wetDay ? 4 : 0),
        temp: (hour) => (hour >= 18 ? low + 4 : low),
      }),
    );
  const years = [week('2026-01-03', '2026-01-09', 8, 2), week('2025-01-03', '2025-01-09', 6, -1)];
  const ask = { ...INPUT, date: '2027-01-06', fog: true, minYears: 2 };

  it('gives the medians, the share of wet days and how many years', () => {
    expect(summariseArchive(years, ask)).toEqual({
      basis: 'past_years',
      place: 'Delhi',
      date: '2027-01-06',
      lowC: 7,
      highC: 18,
      eventLowC: 11,
      eventHighC: 11,
      wetShare: 0.07,
      fog: true,
      storm: false,
      years: 2,
      source: OPEN_METEO_SOURCE,
    });
  });

  it('gives nothing with fewer usable years than asked for', () => {
    expect(summariseArchive(years.slice(0, 1), ask)).toBeUndefined();
    expect(summariseArchive(years.slice(0, 1), { ...ask, minYears: 1 })?.years).toBe(1);
  });
});

describe('pastYearWindows', () => {
  it('takes the same week in each of the past five years, newest first', () => {
    const windows = pastYearWindows('2027-01-06', '2026-12-16');
    expect(windows).toHaveLength(5);
    expect(windows[0]).toEqual({ start: '2026-01-03', end: '2026-01-09' });
    expect(windows[4]).toEqual({ start: '2022-01-03', end: '2022-01-09' });
  });

  it('skips a week the archive cannot serve yet and reaches one year further back', () => {
    const windows = pastYearWindows('2027-12-14', '2026-12-16', 2);
    expect(windows.map((w) => w.start)).toEqual(['2025-12-11', '2024-12-11']);
    expect(pastYearWindows('2028-02-29', '2026-12-16', 1)).toEqual([
      { start: '2026-02-25', end: '2026-03-03' },
    ]);
  });
});

describe('the raw contracts', () => {
  it('read a place search with and without a match', () => {
    expect(geocodeSchema.parse(placeReply()).results).toBeUndefined();
    const found = geocodeSchema.parse(
      placeReply({ name: 'Bikaner', latitude: 28.02, longitude: 73.31 }),
    );
    expect(found.results?.[0]).toEqual({ name: 'Bikaner', latitude: 28.02, longitude: 73.31 });
  });

  it('refuse a series that is not numbers or null', () => {
    const bad = { ...forecastReply(DAY, DAY, { low: 8, high: 19, temp: () => 1 }), hourly: {} };
    expect(forecastSeriesSchema.safeParse(bad).success).toBe(false);
  });
});
