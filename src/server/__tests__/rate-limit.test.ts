/**
 * The token-bucket limiter on a tiny app: burst, refusal with Retry-After, refill, separate
 * clients, and the cap on tracked clients.
 */
import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../middleware/rate-limit.js';
import { fakeClock } from './helpers.js';

const PER_MINUTE = 2;

function limitedApp(maxBuckets?: number): { app: Express; advance: (ms: number) => void } {
  const clock = fakeClock();
  const app = express();
  const keyOf = (req: express.Request): string => req.get('x-client') ?? 'anon';
  app.use(
    createRateLimiter({
      perMinute: PER_MINUTE,
      now: clock.now,
      keyOf,
      ...(maxBuckets === undefined ? {} : { maxBuckets }),
    }),
  );
  app.get('/', (_req, res) => {
    res.send('ok');
  });
  return { app, advance: clock.advance };
}

const hit = (app: Express, client = 'a') => request(app).get('/').set('x-client', client);

describe('createRateLimiter', () => {
  it('allows the burst, then refuses with a whole-second Retry-After', async () => {
    const { app } = limitedApp();
    for (let i = 0; i < PER_MINUTE; i += 1) expect((await hit(app)).status).toBe(200);
    const refused = await hit(app);
    expect(refused.status).toBe(429);
    expect(refused.headers['retry-after']).toBe('30');
    expect(refused.body.error.code).toBe('RATE_LIMITED');
  });

  it('refills smoothly and keeps clients apart', async () => {
    const { app, advance } = limitedApp();
    await hit(app);
    await hit(app);
    expect((await hit(app, 'b')).status).toBe(200);
    advance(30_000);
    expect((await hit(app)).status).toBe(200);
    expect((await hit(app)).status).toBe(429);
  });

  it('makes a new client wait when the tracked-client cap is full, until idle buckets go', async () => {
    const { app, advance } = limitedApp(1);
    expect((await hit(app, 'a')).status).toBe(200);
    expect((await hit(app, 'b')).status).toBe(429);
    advance(60_000);
    expect((await hit(app, 'b')).status).toBe(200);
  });
});
