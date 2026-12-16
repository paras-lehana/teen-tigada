/**
 * Open-Meteo's raw replies as zod contracts: the forecast, the archive and the place search.
 *
 * Responsibility: the only way raw weather JSON enters the app. Every value series may hold
 * nulls (a missing hour), lengths are capped at a few weeks of hours, and unknown keys are
 * dropped; plus the source line and link shown next to every live number (CC BY 4.0 asks for
 * it). Boundary: shapes only; open-meteo-series.ts reads them into WeatherFacts and the server's
 * weather client fetches them.
 */
import { z } from 'zod';

/** Where every live number comes from, shown with a link wherever the numbers are. */
export const OPEN_METEO_SOURCE = {
  label: 'Weather data by Open-Meteo.com (CC BY 4.0)',
  url: 'https://open-meteo.com/',
} as const;

/** A few weeks of hours at most: a reply is a single day or a seven-day window. */
const MAX_POINTS = 24 * 40;
const series = z.array(z.number().nullable()).max(MAX_POINTS);
const stamps = z.array(z.string().max(20)).max(MAX_POINTS);

/** GET api.open-meteo.com/v1/forecast with the daily and hourly fields the summary reads. */
export const forecastSeriesSchema = z.object({
  daily: z.object({
    time: stamps,
    temperature_2m_max: series,
    temperature_2m_min: series,
    precipitation_probability_max: series.optional(),
  }),
  hourly: z.object({
    time: stamps,
    temperature_2m: series,
    precipitation_probability: series.optional(),
    weather_code: series.optional(),
    visibility: series.optional(),
  }),
});
export type ForecastSeries = z.infer<typeof forecastSeriesSchema>;

/** GET archive-api.open-meteo.com/v1/archive: one past week (ERA5). */
export const archiveSeriesSchema = z.object({
  daily: z.object({
    time: stamps,
    temperature_2m_max: series,
    temperature_2m_min: series,
    precipitation_sum: series,
  }),
  hourly: z.object({ time: stamps, temperature_2m: series }),
});
export type ArchiveSeries = z.infer<typeof archiveSeriesSchema>;

/** GET geocoding-api.open-meteo.com/v1/search: no `results` when nothing matched. */
export const geocodeSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      }),
    )
    .max(10)
    .optional(),
});
export type GeocodeReply = z.infer<typeof geocodeSchema>;
