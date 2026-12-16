/**
 * What every route shares, on the real `buildApp`: health, security headers and CSP, request ids,
 * the JSON 404, the body guards, the static shell and assets, the same-origin guard on every AI
 * route, the rate limits and the error log.
 * Expected values come from the config, core and the app's exported constants.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INDIA_TIME_ZONE, addDaysIso, localDate } from '../../core/dates.js';
import { mastermindOffline, workhorseOffline } from '../../core/planner/offline.js';
import { PAGE_PATHS } from '../../core/product.js';
import { healthResponseSchema } from '../../core/schemas/api.js';
import { eventDetailsSchema } from '../../core/schemas/planner.js';
import { AI_REQUESTS_PER_MINUTE } from '../app.js';
import { SHELL_CACHE } from '../static-web.js';
import { AI_ENV, SECRETS, START_MS, TEST_MODELS, makeApp, webBuild } from './helpers.js';

const MASTERMIND = '/api/trio/mastermind';
/** Just over the 32 kB JSON limit. */
const OVERSIZE_CHARS = 40 * 1024;

describe('GET /api/health', () => {
  it('reports the package version and offline AI, never cached', async () => {
    const { app, config } = makeApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body)).toEqual({
      status: 'ok',
      version: config.appVersion,
      ai: { configured: false, models: [] },
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('names the models, but never the gateway URL or a key, when AI is configured', async () => {
    const res = await request(makeApp({ env: AI_ENV }).app).get('/api/health');
    expect(res.body.ai).toEqual({ configured: true, models: [...TEST_MODELS] });
    for (const secret of [...Object.values(SECRETS), AI_ENV.LLM_SERVICE_URL ?? '']) {
      expect(res.text).not.toContain(secret);
    }
  });
});

describe('security headers', () => {
  it('sends a strict same-origin CSP and the hardening headers on API and page responses', async () => {
    const { app } = makeApp({ webDistDir: webBuild().dir });
    for (const path of ['/api/health', '/']) {
      const res = await request(app).get(path);
      const csp = String(res.headers['content-security-policy']);
      for (const directive of [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "connect-src 'self'",
        "img-src 'self' data:",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ]) {
        expect(csp).toContain(directive);
      }
      expect(csp).not.toContain('unsafe-inline');
      expect(csp).not.toContain('upgrade-insecure-requests');
      expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
      expect(res.headers['cross-origin-resource-policy']).toBe('same-origin');
      expect(res.headers['strict-transport-security']).toContain('max-age=63072000');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(res.headers['permissions-policy']).toContain('camera=()');
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
  });

  it('asks browsers to upgrade insecure requests in production only', async () => {
    const res = await request(makeApp({ env: { NODE_ENV: 'production' } }).app).get('/api/health');
    expect(String(res.headers['content-security-policy'])).toContain('upgrade-insecure-requests');
  });

  it('keeps a safe inbound request id and replaces an unsafe one', async () => {
    const { app } = makeApp();
    const kept = await request(app).get('/api/health').set('X-Request-Id', 'abc-123');
    expect(kept.headers['x-request-id']).toBe('abc-123');
    const replaced = await request(app).get('/api/health').set('X-Request-Id', 'bad id;');
    expect(replaced.headers['x-request-id']).toBe('req-fixed-id');
  });
});

describe('the JSON envelope for unknown paths and bad bodies', () => {
  const { app } = makeApp({ webDistDir: webBuild().dir });

  it.each([
    ['an unknown API path', () => request(app).get('/api/no-such-thing'), 404, 'NOT_FOUND'],
    [
      'a POST to an unknown API path',
      () => request(app).post('/api/nope').send({}),
      404,
      'NOT_FOUND',
    ],
    ['a missing file', () => request(app).get('/missing.png'), 404, 'NOT_FOUND'],
    [
      'a body that is not JSON',
      () => request(app).post(MASTERMIND).set('Content-Type', 'text/plain').send('hello'),
      415,
      'UNSUPPORTED_MEDIA_TYPE',
    ],
    [
      'malformed JSON',
      () => request(app).post(MASTERMIND).set('Content-Type', 'application/json').send('{"text":'),
      400,
      'VALIDATION_FAILED',
    ],
    [
      'an oversized body',
      () =>
        request(app)
          .post(MASTERMIND)
          .send({ text: 'a'.repeat(OVERSIZE_CHARS) }),
      413,
      'PAYLOAD_TOO_LARGE',
    ],
  ])('answers %s with the envelope', async (_label, send, status, code) => {
    const res = await send();
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message']);
  });
});

describe('static web', () => {
  const web = webBuild();
  const { app } = makeApp({ webDistDir: web.dir });

  it('answers client routes with the shell, revalidated and never transformed', async () => {
    for (const path of [...PAGE_PATHS, '/about/']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
      expect(res.text).toBe(web.html);
      expect(res.headers['cache-control']).toBe(SHELL_CACHE);
      expect(String(res.headers.etag)).toMatch(/^W\//);
    }
  });

  it('answers an unknown page with the shell and a real 404 status', async () => {
    for (const path of ['/no-such-page', '/about/team', '/abou']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(404);
      expect(res.text).toBe(web.html);
      expect(res.headers['cache-control']).toBe(SHELL_CACHE);
    }
  });

  it('answers a matching If-None-Match with an empty 304', async () => {
    const first = await request(app).get('/');
    const again = await request(app).get('/').set('If-None-Match', String(first.headers.etag));
    expect(again.status).toBe(304);
    expect(again.text).toBe('');
  });

  it('caches fingerprinted assets for a year', async () => {
    const res = await request(app).get('/assets/app-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('answers 404 JSON for every page when there is no web build', async () => {
    const res = await request(makeApp().app).get('/');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

/** A valid event for the trio routes, after the fake clock's date in India. */
const TRIO_TODAY = localDate(START_MS, INDIA_TIME_ZONE);
const TRIO_EVENT = eventDetailsSchema.parse({
  eventType: 'meetup',
  date: addDaysIso(TRIO_TODAY, 30),
  budget: 50_000,
  guests: 40,
});

/**
 * Every model-backed POST route with a valid body. Add each product AI route here: app.ts hands
 * every AI route the same guards (`aiGuards`), and this table proves each route spreads them.
 */
const AI_ROUTES: readonly (readonly [string, object])[] = [
  ['/api/trio/mastermind', { event: TRIO_EVENT }],
  ['/api/trio/workhorse', { event: TRIO_EVENT, steps: mastermindOffline(TRIO_EVENT, TRIO_TODAY) }],
  ['/api/trio/advocate', { event: TRIO_EVENT, plan: workhorseOffline(TRIO_EVENT, TRIO_TODAY) }],
  ['/api/weather', { event: TRIO_EVENT }],
];

describe.each(AI_ROUTES)('AI route %s', (path, body) => {
  it('refuses a request another site started, and accepts its own', async () => {
    const { app } = makeApp();
    const cross = await request(app).post(path).set('Sec-Fetch-Site', 'cross-site').send(body);
    expect(cross.status).toBe(403);
    const own = await request(app).post(path).set('Sec-Fetch-Site', 'same-origin').send(body);
    expect(own.status).toBe(200);
  });
});

describe('AI rate limit', () => {
  it('refuses the request past the per-minute budget with Retry-After, then refills', async () => {
    const { app, clock } = makeApp();
    const send = () => request(app).post(MASTERMIND).send({ event: TRIO_EVENT });
    for (let i = 0; i < AI_REQUESTS_PER_MINUTE; i += 1) expect((await send()).status).toBe(200);
    const limited = await send();
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    clock.advance(60_000);
    expect((await send()).status).toBe(200);
  });
});

describe('request log', () => {
  it('logs one line per request with the route pattern, never the body or the keys', async () => {
    const { app, logs } = makeApp({ env: AI_ENV });
    await request(app)
      .post(MASTERMIND)
      .send({ event: { ...TRIO_EVENT, notes: 'Private words that must stay out of logs.' } });
    const line = logs.lines.find((entry) => entry.includes('"message":"request"'));
    expect(line).toContain(`"route":"${MASTERMIND}"`);
    const all = logs.lines.join('\n');
    for (const secret of [...Object.values(SECRETS), 'Private words']) {
      expect(all).not.toContain(secret);
    }
  });
});
