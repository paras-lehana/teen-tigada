/**
 * LLM client: the server's only doorway to a generative model.
 *
 * Responsibility: answer one structured-output request with a validated value. Equal requests
 * hit an LRU cache keyed by a SHA-256 of the (already redacted) input, and equal concurrent ones
 * share one call (single flight). Otherwise the client tries the configured models in turn, the
 * last good one first: it skips any model whose daily budget is spent, bounds each attempt with a
 * timeout, stops when the client disconnects, marks a model spent for the day on a per-day 429,
 * fails over at once on a per-minute 429 or a transient error, and says why no model answered.
 * Boundary: the transport is injected (gateway.ts in production, a fake in tests); a failure
 * carries a reason and a fixed hint, never a key, a prompt or upstream text.
 */
import { createHash } from 'node:crypto';
import type { z } from 'zod';
import { parseModelJson } from '../../core/genai/model-output.js';
import { type Result, err, ok } from '../../core/result.js';
import type { DailyBudget } from './daily-budget.js';
import {
  type ModelCall,
  type ModelTransport,
  TOO_MANY_REQUESTS,
  type TransportReply,
} from './gateway.js';
import { createLruCache } from './lru-cache.js';
import { createSingleFlight } from './single-flight.js';

/** Answers kept: a demo day's worth of distinct inputs, a few hundred kilobytes at most. */
const CACHE_MAX_ENTRIES = 200;
/** Thirty minutes: long enough for a judge to re-run a sample, short enough to pick up a fix. */
const CACHE_TTL_MS = 30 * 60_000;
/**
 * Worth trying the next model: 400 (a model rejecting an option), 404 (model not offered to this
 * key), 408 and 429 (quota, overload) and 5xx. 401 and 403 are key problems no model fixes.
 */
const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([400, 404, 408, 429, 500, 502, 503, 504]);

/** Why no model answered; the job runner logs it and serves the offline twin. */
export type LlmFailureReason =
  'not_configured' | 'daily_quota' | 'upstream_error' | 'upstream_timeout' | 'client_gone';

export interface LlmFailure {
  readonly reason: LlmFailureReason;
  /** Fixed text for the log ("gemini-x: status 503"); never model or user text. */
  readonly hint: string;
}

export interface JsonRequest<T> {
  /** Canonical, already redacted input; equal keys share one cached answer. */
  readonly cacheKey: string;
  readonly system: string;
  readonly user: string;
  /** Photos or PDFs as data URLs, already validated; part of `cacheKey` when present. */
  readonly attachments?: readonly string[];
  readonly schema: z.ZodType<T>;
  readonly maxOutputTokens: number;
  /** Fires when the client disconnects. */
  readonly signal?: AbortSignal;
}

/** A validated answer and where it came from. */
export interface ModelAnswer<T> {
  readonly value: T;
  readonly model: string;
  /** Wall time of the model call; absent for a cache hit. */
  readonly latencyMs?: number;
  readonly cached: boolean;
}

export type LlmResult<T> = Result<ModelAnswer<T>, LlmFailure>;

export interface LlmClient {
  readonly configured: boolean;
  readonly models: readonly string[];
  generateJson<T>(req: JsonRequest<T>): Promise<LlmResult<T>>;
}

export interface LlmClientOptions {
  readonly transport: ModelTransport;
  readonly models: readonly string[];
  readonly timeoutMs: number;
  readonly now: () => number;
  readonly budget: DailyBudget;
}

/** The reply text that passed the schema, before each caller parses it into its own value. */
interface RawAnswer {
  readonly text: string;
  readonly model: string;
  readonly latencyMs: number;
}

/** One model's failure inside a failover run. */
interface AttemptFailure {
  readonly retryable: boolean;
  readonly reason: LlmFailureReason;
  readonly hint: string;
}

/**
 * Models in failover order: the last one that worked first, then the configured order.
 * @example
 * failoverOrder(['a', 'b', 'c'], 'c'); // ['c', 'a', 'b']
 */
export function failoverOrder(models: readonly string[], preferred: string | undefined): string[] {
  return [...models.filter((m) => m === preferred), ...models.filter((m) => m !== preferred)];
}

/** A promise that rejects when `signal` aborts, so a transport that ignores it cannot hang. */
function abortion(signal: AbortSignal): Promise<never> {
  return new Promise<never>((_resolve, reject) => {
    if (signal.aborted) reject(new Error('aborted'));
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });
}

/** What a transport reply means for failover. */
function judgeReply(reply: TransportReply): Result<string, AttemptFailure> {
  if (reply.ok) {
    const text = reply.value ?? '';
    return text.trim() === ''
      ? err({ retryable: true, reason: 'upstream_error', hint: 'empty reply' })
      : ok(text);
  }
  const { status, quota } = reply.error;
  const daily = status === TOO_MANY_REQUESTS && quota === 'day';
  return err({
    retryable: RETRYABLE_STATUSES.has(status),
    reason: daily ? 'daily_quota' : 'upstream_error',
    hint: `status ${String(status)}${quota === undefined ? '' : ` (${quota} quota)`}`,
  });
}

/**
 * A failover client over `options.models`.
 * @example
 * const llm = createLlmClient({ transport, models: ['m1', 'm2'], timeoutMs: 25_000, now: Date.now, budget });
 */
export function createLlmClient(options: LlmClientOptions): LlmClient {
  const { transport, models, timeoutMs, now, budget } = options;
  const cache = createLruCache<RawAnswer>({
    maxEntries: CACHE_MAX_ENTRIES,
    ttlMs: CACHE_TTL_MS,
    now,
  });
  const flights = createSingleFlight<Result<RawAnswer, LlmFailure>>();
  let preferred: string | undefined;

  /** One model's validated reply, or why it gave none. Every attempt counts against its budget. */
  const tryModel = async (
    model: string,
    req: JsonRequest<unknown>,
  ): Promise<Result<RawAnswer, AttemptFailure>> => {
    budget.spend(model);
    const startedAt = now();
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = req.signal === undefined ? timeout : AbortSignal.any([req.signal, timeout]);
    const { system, user, maxOutputTokens, attachments } = req;
    const call: ModelCall = {
      model,
      system,
      user,
      maxOutputTokens,
      signal,
      ...(attachments === undefined ? {} : { attachments }),
    };
    let judged: Result<string, AttemptFailure>;
    try {
      judged = judgeReply(await Promise.race([transport(call), abortion(signal)]));
    } catch {
      // A network failure or an abort has no status; only the timeout is named.
      const reason = timeout.aborted ? 'upstream_timeout' : 'upstream_error';
      return err({ retryable: true, reason, hint: timeout.aborted ? 'timeout' : 'no response' });
    }
    if (!judged.ok) {
      if (judged.error.reason === 'daily_quota') budget.exhaust(model);
      return judged;
    }
    // A reply that breaks the contract is worth another model's try.
    const parsed = parseModelJson(judged.value, req.schema);
    if (!parsed.ok) return err({ retryable: true, reason: 'upstream_error', hint: 'bad output' });
    return ok({ text: judged.value, model, latencyMs: Math.max(0, now() - startedAt) });
  };

  /** Tries each model in budget until one answers, one fails for good, or the client leaves. */
  const failOver = async (req: JsonRequest<unknown>): Promise<Result<RawAnswer, LlmFailure>> => {
    const order = failoverOrder(models, preferred).filter((model) => budget.available(model));
    if (order.length === 0) return err({ reason: 'daily_quota', hint: 'every model spent' });
    let last: LlmFailure = { reason: 'upstream_error', hint: 'no attempt made' };
    for (const model of order) {
      if (req.signal?.aborted === true) return err({ reason: 'client_gone', hint: 'client left' });
      const outcome = await tryModel(model, req);
      if (outcome.ok) {
        preferred = model;
        return outcome;
      }
      last = { reason: outcome.error.reason, hint: `${model}: ${outcome.error.hint}` };
      if (!outcome.error.retryable) break;
    }
    return err(last);
  };

  const generateJson = async <T>(req: JsonRequest<T>): Promise<LlmResult<T>> => {
    const key = createHash('sha256').update(req.cacheKey).digest('hex');
    const hit = cache.get(key);
    // A shared call runs under the first caller's signal: if that client leaves, the others get
    // `client_gone` and their offline twin, which is rarer and cheaper than a second model call.
    const raw = hit === undefined ? await flights(key, () => failOver(req)) : ok(hit);
    if (!raw.ok) return raw;
    if (hit === undefined) cache.set(key, raw.value);
    // The text already passed this schema inside failOver; this parse yields the typed value.
    const parsed = parseModelJson(raw.value.text, req.schema);
    if (!parsed.ok) return err({ reason: 'upstream_error', hint: 'bad output' });
    const { model, latencyMs } = raw.value;
    return ok(
      hit === undefined
        ? { value: parsed.value, model, latencyMs, cached: false }
        : { value: parsed.value, model, cached: true },
    );
  };

  return { configured: true, models, generateJson };
}

/**
 * The client when no gateway is configured: every call fails at once with `not_configured`.
 * @example
 * createOfflineLlmClient().configured; // false
 */
export function createOfflineLlmClient(): LlmClient {
  const failure: LlmFailure = { reason: 'not_configured', hint: 'no AI gateway configured' };
  return { configured: false, models: [], generateJson: () => Promise.resolve(err(failure)) };
}
