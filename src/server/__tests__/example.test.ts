/**
 * POST /api/example/summarise end to end on the real `buildApp` with a fake gateway and clock:
 * offline output equals a direct core call, live answers carry provenance, the guard decides,
 * validation never echoes input, and cache, single flight, 429
 * handling and the daily budget work through the route. Expected summaries come from core.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { summariseOffline } from '../../core/example/summarise.js';
import { summariseRequestSchema, summariseResponseSchema } from '../../core/schemas/api.js';
import { redactionsIn } from '../routes/example.js';
import {
  AI_ENV,
  type GatewayScript,
  HOUR_MS,
  TEST_MODELS,
  completion,
  failure,
  makeApp,
} from './helpers.js';

const ROUTE = '/api/example/summarise';
/** Pinned input: two figures to keep, one phone number to redact. */
const TEXT =
  'The library opens at 9 on Monday. Members can borrow 3 books. Call 9876543210 to renew.';
const OTHER_TEXT = 'The pool closes at 8. Lessons cost 200 rupees.';
const MODEL_MS = 1_200;

/** What the offline twin, and so a faithful model, returns for `text`. */
const expectedSummary = (text: string) =>
  summariseOffline(summariseRequestSchema.parse({ text }).text);

/** The user text inside the prompt's nonce fence. */
const FENCED_TEXT = /<<<TEXT_[a-f0-9]+>>>\n([\s\S]*?)\n<<<END_TEXT_/;

/** A gateway whose model replies with the offline twin's JSON for the fenced text it was sent. */
const echoModel =
  (advance: (ms: number) => void = () => undefined): GatewayScript =>
  (body) => {
    advance(MODEL_MS);
    const user = body.messages.find((message) => message.role === 'user')?.content;
    const text = typeof user === 'string' ? user : '';
    return completion(JSON.stringify(summariseOffline(FENCED_TEXT.exec(text)?.[1] ?? '')));
  };

describe('offline (no gateway configured)', () => {
  it('answers with the labelled offline twin, equal to a direct core call', async () => {
    const { app, gateway } = makeApp();
    const res = await request(app).post(ROUTE).send({ text: TEXT });
    expect(res.status).toBe(200);
    expect(summariseResponseSchema.parse(res.body)).toEqual({
      summary: expectedSummary(TEXT),
      provenance: { source: 'offline' },
      redactions: redactionsIn({ text: TEXT }),
    });
    expect(res.body.redactions).toEqual([{ type: 'phone', count: 1 }]);
    expect(gateway.calls).toHaveLength(0);
  });
});

describe('live (fake gateway)', () => {
  it('sends a redacted, fenced prompt and returns the model answer with provenance', async () => {
    const test = makeApp({ env: AI_ENV, script: echoModel((ms) => test.clock.advance(ms)) });
    const res = await request(test.app).post(ROUTE).send({ text: TEXT });
    expect(summariseResponseSchema.parse(res.body).provenance).toEqual({
      source: 'gemini',
      model: TEST_MODELS[0],
      latencyMs: MODEL_MS,
    });
    expect(res.body.summary).toEqual(expectedSummary(TEXT));
    const [call] = test.gateway.calls;
    const sent = JSON.stringify(call?.body.messages);
    expect(sent).not.toContain('9876543210');
    expect(sent).toContain('[PHONE]');
    expect(sent).toContain('a1b2c3d4e5f60718');
  });

  it('serves a repeat from the cache, without a model call or a latency', async () => {
    const { app, gateway } = makeApp({ env: AI_ENV, script: echoModel() });
    await request(app).post(ROUTE).send({ text: TEXT });
    const again = await request(app).post(ROUTE).send({ text: TEXT });
    expect(again.body.provenance).toEqual({ source: 'gemini', model: TEST_MODELS[0] });
    expect(gateway.calls).toHaveLength(1);
  });

  it('makes one model call for equal concurrent requests', async () => {
    const { app, gateway } = makeApp({ env: AI_ENV, script: echoModel() });
    const both = await Promise.all([
      request(app).post(ROUTE).send({ text: TEXT }),
      request(app).post(ROUTE).send({ text: TEXT }),
    ]);
    expect(both.map((res) => res.body.provenance.source)).toEqual(['gemini', 'gemini']);
    expect(gateway.calls).toHaveLength(1);
  });

  it('falls back offline when the summary states a figure the text does not (code decides)', async () => {
    const unfaithful = { headline: 'Opens at 10', points: ['Borrow 5 books'] };
    const { app, logs } = makeApp({
      env: AI_ENV,
      script: () => completion(JSON.stringify(unfaithful)),
    });
    const res = await request(app).post(ROUTE).send({ text: TEXT });
    expect(res.body.summary).toEqual(expectedSummary(TEXT));
    expect(res.body.provenance).toEqual({ source: 'offline' });
    expect(logs.lines.join('\n')).toContain('"reason":"guard_rejected"');
  });

  it('answers offline, never with an error page, when every model fails', async () => {
    const { app, gateway, logs } = makeApp({ env: AI_ENV, script: () => failure(503) });
    const res = await request(app).post(ROUTE).send({ text: TEXT });
    expect(res.status).toBe(200);
    expect(res.body.provenance).toEqual({ source: 'offline' });
    expect(gateway.calls.map((call) => call.body.model)).toEqual([...TEST_MODELS]);
    expect(logs.lines.join('\n')).toContain('"reason":"upstream_error"');
  });
});

describe('quota handling through the route', () => {
  it('skips a model whose daily quota is gone until midnight Pacific', async () => {
    const perDay = 'quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier';
    const test = makeApp({
      env: AI_ENV,
      script: (body, index) =>
        body.model === TEST_MODELS[0] && index === 0
          ? failure(429, perDay)
          : echoModel()(body, index),
    });
    const first = await request(test.app).post(ROUTE).send({ text: TEXT });
    expect(first.body.provenance.model).toBe(TEST_MODELS[1]);
    await request(test.app).post(ROUTE).send({ text: OTHER_TEXT });
    expect(test.gateway.calls.map((call) => call.body.model)).toEqual([
      TEST_MODELS[0],
      TEST_MODELS[1],
      TEST_MODELS[1],
    ]);
  });

  it('stops calling models once the daily limit is spent, and resumes the next quota day', async () => {
    const test = makeApp({ env: { ...AI_ENV, LLM_DAILY_LIMIT: '1' }, script: echoModel() });
    const send = (text: string) => request(test.app).post(ROUTE).send({ text });
    expect((await send(TEXT)).body.provenance.model).toBe(TEST_MODELS[0]);
    expect((await send(OTHER_TEXT)).body.provenance.model).toBe(TEST_MODELS[1]);
    expect((await send('A third text. It has 1 figure.')).body.provenance.source).toBe('offline');
    expect(test.logs.lines.join('\n')).toContain('"reason":"daily_quota"');
    test.clock.advance(5 * HOUR_MS);
    expect((await send('A fourth text. It has 2 figures.')).body.provenance.source).not.toBe(
      'offline',
    );
  });
});

describe('request guards', () => {
  const { app } = makeApp();

  it.each([
    ['a missing text', {}],
    ['an unknown field', { text: TEXT, extra: 'x' }],
    ['text that is empty after cleaning', { text: '\u{200B}\u{0007}' }],
    ['an unsupported language', { text: TEXT, language: 'xx-evil' }],
  ])('refuses %s with 400 and never echoes the input', async (_label, body) => {
    const res = await request(app).post(ROUTE).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.text).not.toContain('xx-evil');
    expect(res.text).not.toContain('extra');
  });
});
