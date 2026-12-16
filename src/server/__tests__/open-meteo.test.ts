/**
 * The weather client against a scripted Open-Meteo: the exact requests (pinned hosts, GET, no
 * redirects or credentials, only a city or rounded coordinates), the source the date calls for,
 * a searched town, a town that is not found, and every failure (status, network, timeout, the
 * caller leaving, an oversized or unreadable body, the daily allowance) answered with the
 * offline averages and the reason. Caches and one flight per key spare the free service.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { eventDetailsSchema } from '../../core/schemas/planner.js';
import { forecastSeriesSchema } from '../../core/tools/reality/open-meteo-raw.js';
import {
  archiveReply,
  delhiWinterTemp,
  forecastReply,
  placeReply,
} from '../../core/__tests__/weather-fixtures.js';
import { WEATHER_LIMITS, createWeatherClient } from '../weather/open-meteo.js';
import { getOpenMeteo } from '../weather/open-meteo-http.js';
import { requestUrl } from './helpers.js';

/** 16 Dec 2026, 11:30 AM in India. */
const NOW = Date.UTC(2026, 11, 16, 6, 0);
const SOON = '2026-12-20';
const LIVE = { live: true };
const FAST = { ...WEATHER_LIMITS, callMs: 30, totalMs: 200 };

const eventOn = (date: string, extra: object = {}) =>
  eventDetailsSchema.parse({
    eventType: 'birthday_party',
    date,
    budget: 25_000,
    guests: 30,
    venue: 'outdoor',
    notes: 'Call 9876543210 for the cake.',
    ...extra,
  });

type Reply = Response | Error | ((signal: AbortSignal) => Promise<Response>);

/** A fetch that answers from a list (the last reply repeats) and records every request. */
function scripted(...replies: readonly Reply[]) {
  const seen: { url: URL; init: RequestInit | undefined }[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    seen.push({ url: new URL(requestUrl(input)), init });
    const reply = replies[Math.min(seen.length, replies.length) - 1] ?? new Response('{}');
    if (reply instanceof Error) return Promise.reject(reply);
    if (typeof reply === 'function') return reply(init?.signal ?? new AbortController().signal);
    return Promise.resolve(reply.clone());
  };
  return { seen, fetchFn };
}

const json = (body: object, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const delhiForecast = (day = SOON) =>
  json(forecastReply(day, day, { low: 8, high: 19, temp: delhiWinterTemp, rain: () => 20 }));
const week = (days: { start: string; end: string }) =>
  json(archiveReply(days.start, days.end, { low: 7, high: 19, rainMm: () => 0, temp: () => 11 }));

describe('the live weather client', () => {
  it('asks the forecast for a listed city within 15 days: one pinned GET, coordinates only', async () => {
    const { seen, fetchFn } = scripted(delhiForecast());
    const lookup = createWeatherClient(LIVE, fetchFn, () => NOW);
    const report = await lookup({ event: eventOn(SOON), city: 'Dilli' });
    expect(report.facts).toMatchObject({ basis: 'forecast', place: 'Delhi', rainChance: 20 });
    expect(report.offline).toBeUndefined();
    const [call] = seen;
    expect(`${call?.url.origin ?? ''}${call?.url.pathname ?? ''}`).toBe(
      'https://api.open-meteo.com/v1/forecast',
    );
    expect(Object.fromEntries(call?.url.searchParams ?? [])).toEqual({
      latitude: '28.61',
      longitude: '77.21',
      timezone: 'Asia/Kolkata',
      start_date: SOON,
      end_date: SOON,
      hourly: 'temperature_2m,precipitation_probability,weather_code,visibility',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    });
    expect(call?.init).toMatchObject({ method: 'GET', redirect: 'error', credentials: 'omit' });
    expect(call?.url.href).not.toContain('9876543210');
  });

  it('takes the same week in the past five years for 6 Jan 2027, asked on 16 Dec 2026', async () => {
    const { seen, fetchFn } = scripted(week({ start: '2026-01-03', end: '2026-01-09' }));
    const lookup = createWeatherClient(LIVE, fetchFn, () => NOW);
    const report = await lookup({ event: eventOn('2027-01-06', { city: 'Delhi' }) });
    expect(report.facts).toMatchObject({ basis: 'past_years', years: 5, lowC: 7, fog: true });
    expect(seen.map((s) => s.url.host)).toEqual(Array(5).fill('archive-api.open-meteo.com'));
    expect(seen.map((s) => s.url.searchParams.get('start_date'))).toEqual(
      [2026, 2025, 2024, 2023, 2022].map((year) => `${String(year)}-01-03`),
    );
  });

  it('searches an unlisted town in India and uses the nearest listed city’s region', async () => {
    const bikaner = { name: 'Bikaner', latitude: 28.0229, longitude: 73.3119 };
    const { seen, fetchFn } = scripted(json(placeReply(bikaner)), delhiForecast());
    const lookup = createWeatherClient(LIVE, fetchFn, () => NOW);
    const report = await lookup({ event: eventOn(SOON), city: 'Bikaner' });
    expect(report.facts).toMatchObject({ basis: 'forecast', place: 'Bikaner' });
    expect(Object.fromEntries(seen[0]?.url.searchParams ?? [])).toEqual({
      name: 'Bikaner',
      count: '1',
      language: 'en',
      format: 'json',
      countryCode: 'IN',
    });
    expect(seen[1]?.url.searchParams.get('latitude')).toBe('28.02');
    await lookup({ event: eventOn(SOON), city: 'bikaner' });
    expect(seen).toHaveLength(2);
  });

  it('asks for the city when the town is not found or none is named, and remembers a miss', async () => {
    const { seen, fetchFn } = scripted(json(placeReply()));
    const lookup = createWeatherClient(LIVE, fetchFn, () => NOW);
    const missing = await lookup({ event: eventOn(SOON), city: 'Nowhereabad' });
    expect(missing).toMatchObject({
      askCity: true,
      facts: { basis: 'normals', place: 'north India' },
    });
    await lookup({ event: eventOn(SOON), city: 'Nowhereabad' });
    const none = await lookup({ event: eventOn(SOON) });
    expect(none.askCity).toBe(true);
    expect(await lookup({ event: eventOn(SOON), city: 'Rs. 500 <b>' })).toMatchObject({
      askCity: true,
    });
    expect(seen).toHaveLength(1);
  });

  it.each([
    ['a server error', json({ error: true }, 500)],
    ['a rate limit', json({ reason: 'Too many requests' }, 429)],
    ['no network', new TypeError('fetch failed')],
    ['a body that is not JSON', new Response('<html>')],
    ['a body off the contract', json({ daily: {} })],
    ['a body over 256 KB', new Response('x'.repeat(300_000))],
    [
      'a declared size over 256 KB',
      new Response('{}', { headers: { 'content-length': '900000' } }),
    ],
    [
      'a reply slower than the call’s time limit',
      (signal: AbortSignal) =>
        new Promise<Response>((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    ],
  ] as const)('answers %s with the city’s offline averages', async (_case, reply) => {
    const lookup = createWeatherClient(LIVE, scripted(reply).fetchFn, () => NOW, FAST);
    const report = await lookup({ event: eventOn(SOON, { city: 'Mumbai' }) });
    expect(report).toMatchObject({
      offline: 'unreachable',
      facts: { basis: 'normals', place: 'Mumbai' },
    });
  });

  it('stops when the caller leaves', async () => {
    const caller = new AbortController();
    caller.abort();
    const { fetchFn } = scripted((signal) =>
      signal.aborted ? Promise.reject(new Error('aborted')) : Promise.resolve(delhiForecast()),
    );
    const lookup = createWeatherClient(LIVE, fetchFn, () => NOW);
    const report = await lookup({ event: eventOn(SOON, { city: 'Delhi' }), signal: caller.signal });
    expect(report.offline).toBe('unreachable');
  });

  it('shares one call between two lookups, keeps the answer, and stops at the daily allowance', async () => {
    const { seen, fetchFn } = scripted(delhiForecast(), delhiForecast(addDaysIso(SOON, 1)));
    const lookup = createWeatherClient(LIVE, fetchFn, () => NOW, {
      ...WEATHER_LIMITS,
      dailyCalls: 2,
    });
    const event = eventOn(SOON, { city: 'Delhi' });
    const both = await Promise.all([lookup({ event }), lookup({ event })]);
    expect(both.map((r) => r.facts?.basis)).toEqual(['forecast', 'forecast']);
    await lookup({ event });
    expect(seen).toHaveLength(1);
    await lookup({ event: { ...event, date: addDaysIso(SOON, 1) } });
    const spent = await lookup({ event: { ...event, date: addDaysIso(SOON, 2) } });
    expect(spent).toMatchObject({ offline: 'budget', facts: { basis: 'normals', place: 'Delhi' } });
    expect(seen).toHaveLength(2);
  });

  it('never calls out when the config says offline', async () => {
    const { seen, fetchFn } = scripted(delhiForecast());
    const lookup = createWeatherClient({ live: false }, fetchFn, () => NOW);
    const report = await lookup({ event: eventOn(SOON, { city: 'Jaipur' }) });
    expect(report).toMatchObject({ offline: 'off', facts: { basis: 'normals', place: 'Jaipur' } });
    expect(seen).toHaveLength(0);
  });
});

describe('getOpenMeteo', () => {
  it('refuses any host but the pinned three before fetching', async () => {
    const { seen, fetchFn } = scripted(delhiForecast());
    const signal = new AbortController().signal;
    for (const url of [
      'https://open-meteo.evil.example/v1/forecast',
      'http://api.open-meteo.com/v1',
    ]) {
      const result = await getOpenMeteo(fetchFn, new URL(url), forecastSeriesSchema, signal, 100);
      expect(result).toEqual({ ok: false, error: 'unreachable' });
    }
    expect(seen).toHaveLength(0);
  });
});
