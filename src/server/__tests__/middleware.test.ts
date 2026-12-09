/**
 * The small, pure middleware decisions as tables: the cross-site check, the thrown-value mapping
 * of the error handler (and its log line), validation messages that never echo input, the socket
 * limits and the logger's line shape.
 */
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { serverLimits } from '../http/server-limits.js';
import { createJsonLogger } from '../logger.js';
import { createErrorHandler, toAppError } from '../middleware/error-handler.js';
import { isCrossSite } from '../middleware/same-origin.js';
import { describeIssues } from '../middleware/validate.js';
import { collectLogs } from './helpers.js';

const HOST = 'app.example.com';

describe('isCrossSite', () => {
  it.each([
    ['same-origin fetch metadata', 'same-origin', undefined, false],
    ['a typed URL', 'none', undefined, false],
    ['cross-site fetch metadata', 'cross-site', undefined, true],
    ['same-site but another origin', 'same-site', undefined, true],
    ['no headers at all (curl)', undefined, undefined, false],
    ['our own Origin', undefined, `https://${HOST}`, false],
    ['another Origin', undefined, 'https://evil.example', true],
    ['an unparsable Origin', undefined, 'null', true],
  ])('%s', (_label, fetchSite, origin, expected) => {
    expect(isCrossSite({ fetchSite, origin, host: HOST })).toBe(expected);
  });
});

describe('toAppError', () => {
  it.each([
    [{ type: 'entity.too.large', status: 413 }, 'PAYLOAD_TOO_LARGE'],
    [{ type: 'entity.parse.failed', status: 400 }, 'VALIDATION_FAILED'],
    [{ type: 'charset.unsupported', status: 415 }, 'UNSUPPORTED_MEDIA_TYPE'],
    [{ type: 'encoding.unsupported', status: 400 }, 'VALIDATION_FAILED'],
    [new Error('boom'), 'INTERNAL'],
    ['a thrown string', 'INTERNAL'],
    [{ status: 503 }, 'INTERNAL'],
  ])('maps %j to %s', (thrown, code) => {
    expect(toAppError(thrown).code).toBe(code);
  });
});

describe('createErrorHandler', () => {
  it('answers 500 with the safe envelope and logs only a short hint', async () => {
    const logs = collectLogs();
    const app = express();
    app.get('/', () => {
      throw new Error('database password is hunter2');
    });
    app.use(createErrorHandler(logs.logger));
    const res = await request(app).get('/');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
    expect(res.text).not.toContain('hunter2');
    expect(logs.lines).toHaveLength(1);
    expect(logs.lines[0]).toContain('"severity":"ERROR"');
  });
});

describe('describeIssues', () => {
  const schema = z.strictObject({
    text: z.string().min(2),
    kind: z.enum(['a', 'b']),
    list: z.array(z.string()).max(1),
  });

  it('names paths and bounds but never the input', () => {
    const parsed = schema.safeParse({ text: 'x', kind: '<script>', list: ['p', 'q'], extra: 1 });
    const message = parsed.success ? '' : describeIssues(parsed.error.issues);
    expect(message).toContain('text:');
    expect(message).toContain('kind: is not one of the allowed options');
    expect(message).not.toContain('<script>');
    expect(message).not.toContain('extra');
  });

  it('describes a top-level problem as the request', () => {
    const parsed = schema.safeParse('not an object');
    expect(parsed.success ? '' : describeIssues(parsed.error.issues)).toBe(
      'request: is missing or has the wrong type',
    );
  });
});

describe('serverLimits', () => {
  it('lets the slowest request try every model once, plus a margin', () => {
    const one = serverLimits({ modelTimeoutMs: 1_000, models: 1 });
    const three = serverLimits({ modelTimeoutMs: 1_000, models: 3 });
    expect(three.requestTimeout - one.requestTimeout).toBe(2_000);
    expect(serverLimits({ modelTimeoutMs: 1_000, models: 0 }).requestTimeout).toBe(
      one.requestTimeout,
    );
  });
});

describe('createJsonLogger', () => {
  it('writes one JSON line whose fixed keys a field cannot overwrite', () => {
    const lines: string[] = [];
    createJsonLogger(
      (line) => lines.push(line),
      () => 0,
    ).log('INFO', 'hello', {
      severity: 'forged',
      port: 8080,
    });
    expect(JSON.parse(lines[0] ?? '{}')).toEqual({
      port: 8080,
      time: '1970-01-01T00:00:00.000Z',
      severity: 'INFO',
      message: 'hello',
    });
  });
});
