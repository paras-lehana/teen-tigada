/**
 * Per-client token-bucket rate limiter.
 *
 * Responsibility: cap how fast one client calls the API with a smooth refill, keyed by the
 * injected client-key function, and answer 429 RATE_LIMITED with Retry-After when a bucket is
 * empty. AI routes get a stricter limiter of their own (app.ts), because they cost quota.
 * Boundary: in memory, per instance, with a cap on how many clients it tracks at once; the clock
 * is injected for tests.
 */
import type { Request, RequestHandler, Response } from 'express';
import { MS_PER_SECOND } from '../../core/dates.js';
import { appError } from '../../core/errors.js';
import { sendError } from '../http/respond.js';

/** One minute: the unit the limits are expressed in, and how often idle buckets are swept. */
const WINDOW_MS = 60_000;
/** Clients tracked at once: far above real traffic, it bounds memory when keys rotate fast. */
const MAX_BUCKETS = 10_000;

export interface RateLimitOptions {
  /** Requests allowed per minute; also the burst size. */
  readonly perMinute: number;
  readonly now: () => number;
  readonly keyOf: (req: Request) => string;
  /** At most this many clients at once; a new one past it waits for the next sweep. */
  readonly maxBuckets?: number;
}

interface Bucket {
  tokens: number;
  updatedAt: number;
}

/**
 * A limiter that answers 429 with Retry-After (whole seconds) when a bucket is empty.
 * @example
 * api.use(createRateLimiter({ perMinute: 120, now: Date.now, keyOf }));
 */
export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const { perMinute, now, keyOf, maxBuckets = MAX_BUCKETS } = options;
  const refillPerMs = perMinute / WINDOW_MS;
  const buckets = new Map<string, Bucket>();
  let lastSweep = now();

  // A bucket idle for a full window is back at capacity, so forgetting it changes nothing.
  const sweep = (at: number): void => {
    for (const [key, idle] of buckets) if (at - idle.updatedAt >= WINDOW_MS) buckets.delete(key);
    lastSweep = at;
  };

  const refuse = (res: Response, waitMs: number): void => {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil(waitMs / MS_PER_SECOND))));
    sendError(res, appError('RATE_LIMITED'));
  };

  const noRoomFor = (key: string): boolean => !buckets.has(key) && buckets.size >= maxBuckets;

  return (req, res, next) => {
    const at = now();
    if (at - lastSweep >= WINDOW_MS) sweep(at);
    const key = keyOf(req);
    if (noRoomFor(key)) sweep(at);
    if (noRoomFor(key)) {
      // Known clients keep their buckets; only a new one waits for room.
      refuse(res, WINDOW_MS);
      return;
    }
    const bucket = buckets.get(key) ?? { tokens: perMinute, updatedAt: at };
    bucket.tokens = Math.min(perMinute, bucket.tokens + (at - bucket.updatedAt) * refillPerMs);
    bucket.updatedAt = at;
    buckets.set(key, bucket);
    if (bucket.tokens < 1) {
      refuse(res, (1 - bucket.tokens) / refillPerMs);
      return;
    }
    bucket.tokens -= 1;
    next();
  };
}
