/**
 * The gateway transport: the `/byok` request it sends (free tier only, JSON mode, keys in their
 * places, no redirects, attachments as data-URL parts, reasoning effort only when configured),
 * how it reads a completion, and how it classifies a 429.
 */
import { describe, expect, it } from 'vitest';
import { GEMINI_UPSTREAM_URL, type LlmConfig } from '../config.js';
import { createGatewayTransport, quotaWindowOf, userContent } from '../genai/gateway.js';
import { SECRETS, completion, failure, fakeGateway } from './helpers.js';

const LLM: LlmConfig = {
  serviceUrl: 'https://gateway.example.com/',
  serviceKey: SECRETS.service,
  upstreamUrl: GEMINI_UPSTREAM_URL,
  upstreamKey: SECRETS.upstream,
  models: ['model-a'],
  dailyLimit: 10,
  ref: 'kit-tests',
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

  it('sends attachments as image_url parts before the text', async () => {
    const pdf = 'data:application/pdf;base64,JVBE';
    const gateway = fakeGateway(() => completion('{}'));
    await createGatewayTransport(LLM, gateway.fetch)({ ...call, attachments: [pdf] });
    expect(gateway.calls[0]?.body).toMatchObject({
      messages: [
        { role: 'system', content: 'rules' },
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: pdf } },
            { type: 'text', text: 'text' },
          ],
        },
      ],
    });
    expect(userContent('only text', [])).toBe('only text');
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
