/**
 * Weather contracts: the facts a weather lookup hands to the reality check, the season check and
 * the chat, and the browser's request to the server's weather route.
 *
 * Responsibility: one shape for "what the weather will be like at this event", whether it came
 * from a live forecast, from the same week in past years, or from the offline table of monthly
 * averages; and the small request/reply contract of `POST /api/weather`.
 * Boundary: zod contracts only. Core turns raw numbers into these facts and these facts into
 * advice (tools/reality/weather.ts, planner/season.ts); only the server fetches.
 */
import { z } from 'zod';
import { isoDateSchema, lineSchema, userTextFieldSchema } from './common.js';
import { MAX_CITY_CHARS, eventDetailsSchema, eventPlanSchema } from './planner.js';

/** Where the numbers came from: a live forecast, the same week in past years, or the offline averages. */
export const WEATHER_BASES = ['forecast', 'past_years', 'normals'] as const;
export type WeatherBasis = (typeof WEATHER_BASES)[number];

/** The place line shown with the numbers ("Delhi, Delhi"). */
const MAX_PLACE_CHARS = 80;

const celsius = z.number().min(-60).max(60);

/** The weather at one event, in the words every door can show. */
export const weatherFactsSchema = z.strictObject({
  basis: z.enum(WEATHER_BASES),
  /** The place the numbers are for, as shown to the person. */
  place: z.string().trim().min(1).max(MAX_PLACE_CHARS),
  /** The event's date (YYYY-MM-DD). */
  date: isoDateSchema,
  /** The day's lowest and highest temperature. */
  lowC: celsius,
  highC: celsius,
  /** The lowest and highest during the event's own hours, when known. */
  eventLowC: celsius.optional(),
  eventHighC: celsius.optional(),
  /** Forecast only: the highest chance of rain during the event's hours, 0–100. */
  rainChance: z.number().int().min(0).max(100).optional(),
  /** Past years and averages: the share of days with at least 1 mm of rain, 0–1. */
  wetShare: z.number().min(0).max(1).optional(),
  /** Fog or mist likely (forecast codes 45/48, low visibility, or a foggy winter month). */
  fog: z.boolean(),
  /** Thunderstorm in the forecast (codes 95–99). */
  storm: z.boolean(),
  /** How many past years the numbers average, for `past_years`. */
  years: z.number().int().min(1).max(30).optional(),
  /** The data's source and licence link, shown next to the numbers. */
  source: z.strictObject({ label: lineSchema, url: z.url() }),
});
export type WeatherFacts = z.infer<typeof weatherFactsSchema>;

/** Why a lookup fell back to the offline averages. */
export const WEATHER_OFFLINE_REASONS = ['unreachable', 'budget', 'off'] as const;
export type WeatherOfflineReason = (typeof WEATHER_OFFLINE_REASONS)[number];

/** What a weather lookup answers: the facts, or a request for the city, and why it is offline. */
export interface WeatherReport {
  readonly facts?: WeatherFacts;
  /** True when no place is known: ask "which city?". */
  readonly askCity?: true;
  readonly offline?: WeatherOfflineReason;
}

/** `POST /api/weather`: the event (and plan, for its hours) plus a city typed in the panel. */
export const WEATHER_ROUTE = '/weather';
export const weatherRequestSchema = z.strictObject({
  event: eventDetailsSchema,
  plan: eventPlanSchema.optional(),
  city: userTextFieldSchema(MAX_CITY_CHARS).optional(),
});
export type WeatherRequest = z.infer<typeof weatherRequestSchema>;

export const weatherReplySchema = z.strictObject({
  weather: weatherFactsSchema.optional(),
  askCity: z.literal(true).optional(),
  offline: z.enum(WEATHER_OFFLINE_REASONS).optional(),
});
export type WeatherReply = z.infer<typeof weatherReplySchema>;
