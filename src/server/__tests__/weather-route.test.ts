/**
 * The weather on every door: POST /api/weather behind the AI guards (another site is refused,
 * the page gets the offline averages in tests), and the reality-check tool, which looks the
 * weather up for the event (no plan needed), puts it first on its card with the source link,
 * speaks the numbers when asked about the weather, and keeps a newly named city on WhatsApp.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INDIA_TIME_ZONE, addDaysIso, localDate } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import type { AssistantReply } from '../../core/schemas/assistant.js';
import { eventDetailsSchema } from '../../core/schemas/planner.js';
import { type WeatherReport, weatherReplySchema } from '../../core/schemas/weather.js';
import { indianDate } from '../../core/tools/plan-words.js';
import { OPEN_METEO_SOURCE } from '../../core/tools/reality/open-meteo-raw.js';
import { ASK_CITY_LINE } from '../../core/tools/reality/weather-lines.js';
import { reality } from '../assistant/tool-reality.js';
import { EMPTY_MEMORY, type ToolContext, type WeatherLookup } from '../assistant/types.js';
import { createJobRunner } from '../genai/job-runner.js';
import { createOfflineLlmClient } from '../genai/llm-client.js';
import { groupText } from '../whatsapp/format.js';
import { START_MS, TEST_NONCE, collectLogs, makeApp } from './helpers.js';

const TODAY = localDate(START_MS, INDIA_TIME_ZONE);
const EVENT = eventDetailsSchema.parse({
  eventType: 'birthday_party',
  date: addDaysIso(TODAY, 28),
  budget: 25_000,
  guests: 30,
  venue: 'outdoor',
  notes: 'Only cold drinks and ice creams.',
});
const PLAN = workhorseOffline(EVENT, TODAY);
const PATH = '/api/weather';
const OFFLINE = { source: 'offline', reason: 'not_needed' } as const;

describe('POST /api/weather', () => {
  const { app } = makeApp();
  const post = (body: object, site = 'same-origin') =>
    request(app).post(PATH).set('Sec-Fetch-Site', site).send(body);

  it('answers this site with the offline averages for the city, and refuses other sites', async () => {
    const own = await post({ event: EVENT, plan: PLAN, city: 'Jaipur' });
    expect(own.status).toBe(200);
    const reply = weatherReplySchema.parse(own.body);
    expect(reply).toMatchObject({ offline: 'off', weather: { basis: 'normals', place: 'Jaipur' } });
    expect((await post({ event: EVENT }, 'cross-site')).status).toBe(403);
  });

  it('asks for the city when none is known, and refuses a body off the contract', async () => {
    const none = weatherReplySchema.parse((await post({ event: EVENT })).body);
    expect(none).toMatchObject({ askCity: true, weather: { place: 'north India' } });
    expect((await post({ event: EVENT, city: 'x'.repeat(61) })).status).toBe(400);
    expect((await post({ event: EVENT, url: 'https://elsewhere.example' })).status).toBe(400);
  });
});

/** A weather client that answers one report and records what it was asked. */
function fakeWeather(report: WeatherReport) {
  const asked: Parameters<WeatherLookup>[0][] = [];
  const weather: WeatherLookup = (input) => {
    asked.push(input);
    return Promise.resolve(report);
  };
  return { asked, weather };
}

const FORECAST: WeatherReport = {
  facts: {
    basis: 'forecast',
    place: 'Jaipur',
    date: EVENT.date,
    lowC: 9,
    highC: 22,
    eventLowC: 11,
    eventHighC: 15,
    rainChance: 10,
    fog: false,
    storm: false,
    source: { ...OPEN_METEO_SOURCE },
  },
};

function contextOf(overrides: Partial<ToolContext>): ToolContext {
  const llm = createOfflineLlmClient();
  const { logger } = collectLogs();
  return {
    args: {},
    message: 'reality check',
    today: TODAY,
    source: 'web',
    memory: { ...EMPTY_MEMORY, event: EVENT, plan: PLAN },
    runner: createJobRunner({ llm, newNonce: () => TEST_NONCE, logger }),
    llm,
    fastLlm: llm,
    newNonce: () => TEST_NONCE,
    ...overrides,
  };
}

describe('the reality-check tool with the weather', () => {
  it('puts the weather first with its source, and opens the tab on the page', async () => {
    const { asked, weather } = fakeWeather(FORECAST);
    const outcome = await reality(contextOf({ weather, args: { city: 'Jaipur' } }));
    expect(asked[0]).toMatchObject({ city: 'Jaipur', event: EVENT, plan: PLAN });
    expect(outcome.card?.lines[0]).toBe(
      `Forecast for Jaipur on ${indianDate(EVENT.date)}: 9–22°C; 11–15°C during the event; 10% chance of rain during the event.`,
    );
    expect(outcome.card?.lines[1]).toContain('Your notes ask for cold drinks and ice creams');
    expect(outcome.card?.link).toEqual(OPEN_METEO_SOURCE);
    expect(outcome.action).toEqual({ type: 'open_tool', tool: 'reality_check' });
    expect(outcome.reply).toBeUndefined();
  });

  it('speaks the numbers and the advice when asked about the weather, and keeps the city on WhatsApp', async () => {
    const { weather } = fakeWeather(FORECAST);
    const outcome = await reality(
      contextOf({ weather, source: 'whatsapp', message: 'Will it be cold in Jaipur that night?' }),
    );
    expect(outcome.reply).toMatch(/^The forecast for Jaipur on .* is 9 to 22 degrees, about 11/);
    expect(outcome.reply).toContain('hot drinks such as chai or coffee');
    expect(outcome.memory?.event?.city).toBe('Jaipur');
    expect(outcome.action).toBeUndefined();
  });

  it('prints the source link under the card on WhatsApp', async () => {
    const { weather } = fakeWeather(FORECAST);
    const { card } = await reality(contextOf({ weather, source: 'whatsapp' }));
    if (card === undefined) throw new Error('the reality check always has a card');
    const reply: AssistantReply = {
      reply: 'Here it is.',
      card,
      suggestions: [],
      provenance: OFFLINE,
    };
    expect(groupText({ reply, askerName: 'Riya' })).toContain(
      `${OPEN_METEO_SOURCE.label}: ${OPEN_METEO_SOURCE.url}`,
    );
  });

  it('needs an event but not a plan, and falls back to the averages without a client', async () => {
    const noPlan = await reality(
      contextOf({ memory: { ...EMPTY_MEMORY, event: EVENT }, message: 'weather?' }),
    );
    expect(noPlan.card?.lines[0]).toBe(ASK_CITY_LINE);
    expect(noPlan.reply).toBe(ASK_CITY_LINE);
    expect(noPlan.action).toBeUndefined();
    expect(noPlan.memory).toBeUndefined();
    const nothing = await reality(contextOf({ memory: EMPTY_MEMORY }));
    expect(nothing.card).toBeUndefined();
    expect(nothing.reply).toContain('Let’s make a plan first');
  });
});
