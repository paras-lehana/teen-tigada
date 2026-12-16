/**
 * POST /api/weather: the weather at an event, for the toolkit's weather panel.
 *
 * Responsibility: take the AI guards (rate limit and same-origin, so another site cannot spend
 * the free weather allowance), validate the event, its plan and a typed city with core's
 * contract, and answer with the facts, whether a city is needed and why the answer is offline.
 * Boundary: wiring only; the lookup is the weather client's (live or offline), which never
 * throws and never fetches anything the browser named except a city.
 */
import type { RequestHandler, Router } from 'express';
import {
  WEATHER_ROUTE,
  type WeatherReply,
  weatherRequestSchema,
} from '../../core/schemas/weather.js';
import type { WeatherLookup } from '../assistant/types.js';
import { abortOnClose } from '../http/respond.js';
import { validate } from '../middleware/validate.js';
import { createOfflineWeatherClient } from '../weather/open-meteo.js';

export interface WeatherRouteDeps {
  /** Absent in a setup without one: the offline averages answer. */
  readonly weather: WeatherLookup | undefined;
  readonly aiGuards: readonly RequestHandler[];
}

/**
 * Mounts the weather route.
 * @example
 * registerWeatherRoute(api, { weather: assistant.brain.weather, aiGuards });
 */
export function registerWeatherRoute(router: Router, deps: WeatherRouteDeps): void {
  const lookup = deps.weather ?? createOfflineWeatherClient();
  router.post(
    WEATHER_ROUTE,
    ...deps.aiGuards,
    validate(weatherRequestSchema, async ({ event, plan, city }, res) => {
      const report = await lookup({
        event,
        ...(plan === undefined ? {} : { plan }),
        ...(city === undefined ? {} : { city }),
        signal: abortOnClose(res),
      });
      const reply: WeatherReply = {
        ...(report.facts === undefined ? {} : { weather: report.facts }),
        ...(report.askCity === true ? { askCity: true } : {}),
        ...(report.offline === undefined ? {} : { offline: report.offline }),
      };
      res.json(reply);
    }),
  );
}
