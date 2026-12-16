/**
 * The assistant's reality check tool, with the weather on the event's date.
 *
 * Responsibility: find the city (the router's argument, a listed city in the words, or the
 * event's own), ask the weather client (or the offline averages), and answer with the calendar,
 * permissions and weather card; a question about the weather hears the numbers and the first
 * advice, and on the doors without a page a newly named city is kept as the event's.
 * Boundary: every number comes from core's engines and the weather client; this file only packs
 * the answer.
 */
import { realityCard } from '../../core/assistant/cards.js';
import { userTextFieldSchema } from '../../core/schemas/common.js';
import { type EventDetails, type EventPlan, MAX_CITY_CHARS } from '../../core/schemas/planner.js';
import type { WeatherReport } from '../../core/schemas/weather.js';
import { placeIn } from '../../core/tools/reality/india-places.js';
import { realityCheck } from '../../core/tools/reality/reality-check.js';
import { weatherAdvice } from '../../core/tools/reality/weather.js';
import { ASK_CITY_LINE, weatherLines } from '../../core/tools/reality/weather-lines.js';
import { WEATHER_WORDS, weatherSpoken } from '../../core/tools/reality/weather-words.js';
import { createOfflineWeatherClient } from '../weather/weather-place.js';
import { planFirst, tabFor } from './tool-checks.js';
import { PAGE_SOURCES, type ToolContext, type ToolOutcome } from './types.js';

/** Setups without a weather client answer from the offline averages. */
const OFFLINE_WEATHER = createOfflineWeatherClient();

/** A city the message names: the router's argument (cleaned), else a listed city in the words. */
function cityNamed(context: ToolContext): string | undefined {
  const typed = userTextFieldSchema(MAX_CITY_CHARS).safeParse(context.args.city ?? '');
  if (typed.success) return typed.data;
  return placeIn(`${context.message} ${context.args.topic ?? ''}`)?.name;
}

/** The answer a voice or WhatsApp question about the weather hears: the numbers, then the advice. */
function spokenWeather(report: WeatherReport, event: EventDetails, plan?: EventPlan): string {
  const { facts } = report;
  if (facts === undefined || report.askCity === true) return ASK_CITY_LINE;
  const [first] = weatherAdvice(facts, event, plan);
  return first === undefined ? weatherSpoken(facts) : `${weatherSpoken(facts)} ${first.text}`;
}

/** Without a page, a newly named city that was found becomes the event's, so it is kept. */
function rememberCity(
  context: ToolContext,
  event: EventDetails,
  city: { readonly named: string | undefined; readonly found: boolean },
): Pick<ToolOutcome, 'memory'> {
  const { named, found } = city;
  if (PAGE_SOURCES.has(context.source) || !found || named === undefined) return {};
  return named === event.city
    ? {}
    : { memory: { ...context.memory, event: { ...event, city: named } } };
}

/**
 * The reality check with the weather on the date: it needs an event, not a plan (the calendar
 * and the weather do not); the weather comes from the client, or the offline averages.
 */
export const reality = async (context: ToolContext): Promise<ToolOutcome> => {
  const { event, plan } = context.memory;
  if (event === undefined) return { reply: planFirst(context.memory) };
  const named = cityNamed(context);
  const city = named ?? event.city;
  const report = await (context.weather ?? OFFLINE_WEATHER)({
    event,
    ...(plan === undefined ? {} : { plan }),
    ...(city === undefined ? {} : { city }),
    ...(context.signal === undefined ? {} : { signal: context.signal }),
  });
  const weather = weatherLines(report, event, plan, context.today);
  const link = report.facts === undefined ? undefined : { ...report.facts.source };
  return {
    card: realityCard(realityCheck(event, context.today, plan), weather, link),
    ...(plan === undefined ? {} : tabFor(context, 'reality_check')),
    ...(WEATHER_WORDS.test(context.message) ? { reply: spokenWeather(report, event, plan) } : {}),
    ...rememberCity(context, event, { named, found: report.askCity !== true }),
    suggestions:
      plan === undefined
        ? ['Yes, plan it', 'What permissions do I need?']
        : ['Show the task list', 'Write the invite'],
  };
};
