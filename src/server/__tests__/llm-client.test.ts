/**
 * The LLM client's failover rules with a scripted transport: last-good model first, retryable
 * versus final statuses, per-day versus per-minute 429s, empty and invalid replies, timeouts,
 * client disconnects, the daily budget, the cache key and the offline client.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { err, ok } from '../../core/result.js';
import { createDailyBudget } from '../genai/daily-budget.js';
import type { ModelCall, TransportReply } from '../genai/gateway.js';
import {
  type JsonRequest,
  createLlmClient,
  createOfflineLlmClient,
  failoverOrder,
} from '../genai/llm-client.js';
import { fakeClock } from './helpers.js';

const schema = z.object({ answer: z.string() });
const GOOD = JSON.stringify({ answer: 'yes' });
const MODELS = ['m1', 'm2'] as const;

/** One scripted reply per call, by model; a missing script rejects like a network failure. */
type Replies = Readonly<Record<string, () => Promise<TransportReply>>>;

function setup(replies: Replies, options: { dailyLimit?: number; timeoutMs?: number } = {}) {
  const clock = fakeClock();
  const calls: string[] = [];
  const sent: ModelCall[] = [];
  const budget = createDailyBudget({ dailyLimit: options.dailyLimit ?? 100, now: clock.now });
  const transport = (call: ModelCall): Promise<TransportReply> => {
    calls.push(call.model);
    sent.push(call);
    const reply = replies[call.model];
    return reply === undefined ? Promise.reject(new Error('network down')) : reply();
  };
  const llm = createLlmClient({
    transport,
    models: MODELS,
    timeoutMs: options.timeoutMs ?? 1_000,
    now: clock.now,
    budget,
  });
  return { llm, calls, sent, budget, clock };
}

const req = (cacheKey: string, extra: Partial<JsonRequest<{ answer: string }>> = {}) => ({
  cacheKey,
  system: 'rules',
  user: 'text',
  schema,
  maxOutputTokens: 64,
  ...extra,
});

const answer = (text: string | undefined) => () => Promise.resolve(ok(text));
const status = (code: number, quota?: 'day' | 'minute') => () =>
  Promise.resolve(err(quota === undefined ? { status: code } : { status: code, quota }));

describe('failoverOrder', () => {
  it.each([
    [undefined, ['a', 'b', 'c']],
    ['c', ['c', 'a', 'b']],
    ['zzz', ['a', 'b', 'c']],
  ])('puts the last good model (%s) first', (preferred, expected) => {
    expect(failoverOrder(['a', 'b', 'c'], preferred)).toEqual(expected);
  });
});

describe('createLlmClient failover', () => {
  it.each([
    ['a 503', status(503)],
    ['a per-minute 429', status(429, 'minute')],
    ['an empty reply', answer('  ')],
    ['a missing reply', answer(undefined)],
    ['text that is not JSON', answer('not json')],
    ['JSON that breaks the contract', answer('{"other":1}')],
  ])('fails over to the next model after %s', async (_label, first) => {
    const { llm, calls } = setup({ m1: first, m2: answer(GOOD) });
    const result = await llm.generateJson(req('k'));
    expect(result.ok && result.value).toMatchObject({ value: { answer: 'yes' }, model: 'm2' });
    expect(calls).toEqual(['m1', 'm2']);
  });

  it('passes attachments to the model call, and none when the request has none', async () => {
    const { llm, sent } = setup({ m1: answer(GOOD) });
    await llm.generateJson(req('with', { attachments: ['data:image/png;base64,iVBO'] }));
    await llm.generateJson(req('without'));
    expect(sent.map((call) => call.attachments)).toEqual([
      ['data:image/png;base64,iVBO'],
      undefined,
    ]);
  });

  it('stops at a key problem no other model can fix', async () => {
    const { llm, calls } = setup({ m1: status(401), m2: answer(GOOD) });
    const result = await llm.generateJson(req('k'));
    expect(!result.ok && result.error).toEqual({
      reason: 'upstream_error',
      hint: 'm1: status 401',
    });
    expect(calls).toEqual(['m1']);
  });

  it('tries the last good model first next time', async () => {
    const { llm, calls } = setup({ m1: status(503), m2: answer(GOOD) });
    await llm.generateJson(req('first'));
    await llm.generateJson(req('second'));
    expect(calls).toEqual(['m1', 'm2', 'm2']);
  });

  it('reports a network failure on every model as an upstream error', async () => {
    const { llm } = setup({});
    const result = await llm.generateJson(req('k'));
    expect(!result.ok && result.error.reason).toBe('upstream_error');
  });
});

describe('quota windows and the daily budget', () => {
  it('marks a model spent for the day on a per-day 429, but not on a per-minute one', async () => {
    const perDay = setup({ m1: status(429, 'day'), m2: answer(GOOD) });
    await perDay.llm.generateJson(req('k'));
    expect(perDay.budget.available('m1')).toBe(false);
    const perMinute = setup({ m1: status(429, 'minute'), m2: answer(GOOD) });
    await perMinute.llm.generateJson(req('k'));
    expect(perMinute.budget.available('m1')).toBe(true);
  });

  it('says daily_quota when every model is spent, and calls none', async () => {
    const { llm, calls } = setup({ m1: answer(GOOD), m2: answer(GOOD) }, { dailyLimit: 1 });
    await llm.generateJson(req('a'));
    await llm.generateJson(req('b'));
    const result = await llm.generateJson(req('c'));
    expect(!result.ok && result.error.reason).toBe('daily_quota');
    expect(calls).toEqual(['m1', 'm2']);
  });

  it('names daily_quota when the last model fails with a per-day 429', async () => {
    const { llm } = setup({ m1: status(429, 'day'), m2: status(429, 'day') });
    const result = await llm.generateJson(req('k'));
    expect(!result.ok && result.error.reason).toBe('daily_quota');
  });
});

describe('time limits and disconnects', () => {
  it('times out a hung model and names the timeout', async () => {
    const hang = () => new Promise<TransportReply>(() => undefined);
    const { llm, calls } = setup({ m1: hang, m2: hang }, { timeoutMs: 20 });
    const result = await llm.generateJson(req('k'));
    expect(!result.ok && result.error.reason).toBe('upstream_timeout');
    expect(calls).toEqual(['m1', 'm2']);
  });

  it('makes no call for a client that already left', async () => {
    const { llm, calls } = setup({ m1: answer(GOOD) });
    const result = await llm.generateJson(req('k', { signal: AbortSignal.abort() }));
    expect(!result.ok && result.error.reason).toBe('client_gone');
    expect(calls).toEqual([]);
  });
});

describe('cache', () => {
  it('serves an equal key from the cache, marked cached, until it expires', async () => {
    const { llm, calls, clock } = setup({ m1: answer(GOOD) });
    await llm.generateJson(req('same'));
    const hit = await llm.generateJson(req('same'));
    expect(hit.ok && hit.value).toEqual({ value: { answer: 'yes' }, model: 'm1', cached: true });
    clock.advance(31 * 60_000);
    await llm.generateJson(req('same'));
    expect(calls).toEqual(['m1', 'm1']);
  });

  it('never caches a failure', async () => {
    const { llm, calls } = setup({ m1: status(401) });
    await llm.generateJson(req('k'));
    await llm.generateJson(req('k'));
    expect(calls).toEqual(['m1', 'm1']);
  });
});

describe('createOfflineLlmClient', () => {
  it('is unconfigured and answers not_configured at once', async () => {
    const llm = createOfflineLlmClient();
    expect([llm.configured, llm.models]).toEqual([false, []]);
    const result = await llm.generateJson(req('k'));
    expect(!result.ok && result.error.reason).toBe('not_configured');
  });
});
