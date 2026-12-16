/**
 * The what-if tool with the weather: a live forecast for the event's date shapes the season's
 * checks, and a lookup that is slow or fails never holds the answer back.
 *
 * Responsibility: through the brain with the offline router, a move outdoors reads the forecast
 * the weather client gives (a storm on the date) and says where the figures come from; a lookup
 * that never answers falls back to India's monthly averages inside the time budget, and one that
 * throws does too. Boundary: the brain with fakes; no network.
 */
import { describe, expect, it } from 'vitest';
import { workhorseOffline } from '../../core/planner/offline.js';
import { eventDetailsSchema } from '../../core/schemas/planner.js';
import type { WeatherFacts } from '../../core/schemas/weather.js';
import { type BrainDeps, converse } from '../assistant/brain.js';
import { createShieldLog } from '../assistant/shield-log.js';
import type { WeatherLookup } from '../assistant/types.js';
import { createJobRunner } from '../genai/job-runner.js';
import { createOfflineLlmClient } from '../genai/llm-client.js';
import { createPlanStore } from '../plans/plan-store.js';
import { START_MS, TEST_NONCE, collectLogs } from './helpers.js';

const TODAY = '2026-12-09';
const EVENT = eventDetailsSchema.parse({
  eventType: 'office_party',
  date: '2027-01-01',
  budget: 150_000,
  guests: 80,
  venue: 'indoor',
  startTime: '19:00',
  city: 'Delhi',
});
const PLAN = workhorseOffline(EVENT, TODAY);
const STORM: WeatherFacts = {
  basis: 'forecast',
  place: 'Delhi',
  date: EVENT.date,
  lowC: 9,
  highC: 17,
  rainChance: 80,
  fog: false,
  storm: true,
  source: { label: 'Forecast by Open-Meteo.com, CC BY 4.0', url: 'https://open-meteo.com/' },
};

function brainWith(weather: WeatherLookup): BrainDeps {
  const llm = createOfflineLlmClient();
  const { logger } = collectLogs();
  return {
    llm,
    plannerLlm: llm,
    runner: createJobRunner({ llm, newNonce: () => TEST_NONCE, logger }),
    newNonce: () => TEST_NONCE,
    logger,
    shield: createShieldLog(() => START_MS),
    plans: createPlanStore({ now: () => START_MS }),
    weather,
  };
}

async function moveOutdoors(weather: WeatherLookup) {
  const { reply } = await converse(brainWith(weather), {
    message: 'make it outdoor',
    history: [],
    memory: { event: EVENT, plan: PLAN, fill: {} },
    source: 'web',
    today: TODAY,
  });
  expect(reply.tool).toBe('what_if');
  return reply;
}

describe('what if, with the weather client', () => {
  it('reads the forecast for the date and names its source', async () => {
    const asked: string[] = [];
    const reply = await moveOutdoors(({ event, signal }) => {
      asked.push(`${event.date}:${String(signal !== undefined)}`);
      return Promise.resolve({ facts: STORM });
    });
    expect(asked).toEqual(['2027-01-01:true']);
    const lines = reply.card?.lines.join(' ') ?? '';
    expect(lines).toContain('Check: Thunderstorms are forecast for Delhi');
    expect(lines).toContain('Weather figures: Forecast by Open-Meteo.com');
    expect(reply.reply).toContain('Please read the weather check below.');
    expect(reply.action).toMatchObject({ type: 'apply_change' });
  });

  it('falls back to the monthly averages when the lookup is too slow', async () => {
    const started = Date.now();
    const reply = await moveOutdoors(() => new Promise(() => undefined));
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(reply.card?.lines.join(' ')).toContain('Averages for 2015–2024');
  });

  it('falls back to the monthly averages when the lookup fails', async () => {
    const reply = await moveOutdoors(() => Promise.reject(new Error('down')));
    expect(reply.card?.lines.join(' ')).toContain('nights in Delhi fall to about');
  });
});
