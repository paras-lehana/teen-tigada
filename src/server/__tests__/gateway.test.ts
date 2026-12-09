/**
 * The gateway transport: the `/byok` request it sends (free tier only, JSON mode, keys in their
 * places, no redirects, plain-text messages, reasoning effort only when configured), the exact
 * bodies the agents send, how it reads a completion, and how it classifies a 429.
 */
import { createHash } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INDIA_TIME_ZONE, addDaysIso, localDate } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { eventDetailsSchema } from '../../core/schemas/planner.js';
import { GEMINI_UPSTREAM_URL, type LlmConfig } from '../config.js';
import { createGatewayTransport, quotaWindowOf } from '../genai/gateway.js';
import { AI_ENV, SECRETS, START_MS, completion, failure, fakeGateway, makeApp } from './helpers.js';

const LLM: LlmConfig = {
  serviceUrl: 'https://gateway.example.com/',
  serviceKey: SECRETS.service,
  upstreamUrl: GEMINI_UPSTREAM_URL,
  upstreamKey: SECRETS.upstream,
  models: ['model-a'],
  dailyLimit: 10,
  ref: 'teen-tigada-tests',
};

const call = {
  model: 'model-a',
  system: 'rules',
  user: 'text',
  maxOutputTokens: 64,
  signal: new AbortController().signal,
};

describe('createGatewayTransport', () => {
  it('posts a free-tier JSON-mode request with the internal key in a header', async () => {
    const gateway = fakeGateway(() => completion('{"a":1}'));
    const reply = await createGatewayTransport(LLM, gateway.fetch)(call);
    expect(reply).toEqual({ ok: true, value: '{"a":1}' });
    const [sent] = gateway.calls;
    expect(sent?.url).toBe('https://gateway.example.com/byok');
    expect(sent?.init.redirect).toBe('error');
    expect(new Headers(sent?.init.headers).get('X-Internal-Key')).toBe(SECRETS.service);
    expect(sent?.body).toMatchObject({
      provider: 'custom',
      base_url: GEMINI_UPSTREAM_URL,
      api_key: SECRETS.upstream,
      model: 'model-a',
      json_mode: true,
      messages: [
        { role: 'system', content: 'rules' },
        { role: 'user', content: 'text' },
      ],
    });
  });

  it('sends no reasoning_effort unless configured, then the configured value', async () => {
    const plain = fakeGateway(() => completion('{}'));
    await createGatewayTransport(LLM, plain.fetch)(call);
    expect(plain.calls[0]?.body).not.toHaveProperty('reasoning_effort');
    const tuned = fakeGateway(() => completion('{}'));
    await createGatewayTransport({ ...LLM, reasoningEffort: 'low' }, tuned.fetch)(call);
    expect(tuned.calls[0]?.body).toMatchObject({ reasoning_effort: 'low' });
  });

  it('returns no text for a completion without choices', async () => {
    const gateway = fakeGateway(() => Response.json({ choices: [] }));
    expect(await createGatewayTransport(LLM, gateway.fetch)(call)).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it.each([
    [failure(503, 'upstream detail that must not travel'), { status: 503 }],
    [
      failure(429, 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'),
      { status: 429, quota: 'day' },
    ],
    [failure(429, 'Too many requests, slow down'), { status: 429, quota: 'minute' }],
  ])('keeps only the status and quota window of a failure (%#)', async (response, expected) => {
    const gateway = fakeGateway(() => response);
    expect(await createGatewayTransport(LLM, gateway.fetch)(call)).toEqual({
      ok: false,
      error: expected,
    });
  });
});

describe('the /byok bodies the agents send', () => {
  it('stay byte-identical to the ones recorded at e75e7d2', async () => {
    const today = localDate(START_MS, INDIA_TIME_ZONE);
    const event = {
      eventType: 'family_function',
      date: addDaysIso(today, 45),
      budget: 300_000,
      guests: 250,
      venue: 'outdoor',
    } as const;
    const plan = workhorseOffline(eventDetailsSchema.parse(event), today);
    const { app, gateway } = makeApp({ env: AI_ENV });
    await request(app).post('/api/trio/mastermind').send({ event });
    await request(app).post('/api/trio/advocate').send({ event, plan });
    const sent = gateway.calls.map(({ init }) => (typeof init.body === 'string' ? init.body : ''));
    expect(sent).toHaveLength(4);
    expect(createHash('sha256').update(sent.join('\n')).digest('hex')).toBe(
      '16119725916db6e428e067ef5fcaad44bd081b7d3fb9e60eb6d7e564d3be8bbf',
    );
  });
});

describe('quotaWindowOf', () => {
  it.each([
    ['GenerateRequestsPerDayPerProjectPerModel', 'day'],
    ['daily limit reached', 'day'],
    ['quota per_day exceeded', 'day'],
    ['GenerateRequestsPerMinutePerProjectPerModel', 'minute'],
    ['', 'minute'],
  ])('reads %j as the %s window', (body, window) => {
    expect(quotaWindowOf(body)).toBe(window);
  });
});
