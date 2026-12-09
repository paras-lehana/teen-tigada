/**
 * Tests for schemas/api.ts and schemas/privacy.ts: the shapes that cross the HTTP boundary.
 *
 * Responsibility: the health shape, provenance for both sources, the error envelope for every
 * code (built with the real error helpers, not retyped), the example request's default language
 * and strictness, the model-output shape dropping extra keys, and the redaction counts.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { ERROR_CODES, appError, toPublicError } from '../errors.js';
import {
  errorResponseSchema,
  healthResponseSchema,
  provenanceSchema,
  summariseRequestSchema,
  summariseResponseSchema,
  summaryOutputSchema,
} from '../schemas/api.js';
import {
  MAX_LATENCY_MS,
  MAX_MODELS,
  MAX_SUMMARISE_INPUT_CHARS,
  MAX_SUMMARY_POINTS,
} from '../schemas/limits.js';
import { REDACTION_TYPES, redactionCountSchema } from '../schemas/privacy.js';

const HEALTH = { status: 'ok', version: '0.1.0', ai: { configured: true, models: ['m1'] } };
const SUMMARY = { headline: 'Three invoices are due', points: ['Pay 3 invoices by Friday'] };

describe('healthResponseSchema', () => {
  it.each([
    ['the documented shape', HEALTH, true],
    ['a pre-release version', { ...HEALTH, version: '1.2.3-rc.1' }, true],
    ['offline with no models', { ...HEALTH, ai: { configured: false, models: [] } }, true],
    ['a status other than ok', { ...HEALTH, status: 'down' }, false],
    ['a version that is not semver', { ...HEALTH, version: 'v1' }, false],
    [
      'too many models',
      { ...HEALTH, ai: { configured: true, models: Array(MAX_MODELS + 1).fill('m') } },
      false,
    ],
    ['an extra key', { ...HEALTH, uptime: 3 }, false],
  ])('%s → %s', (_name, body, expected) =>
    expect(healthResponseSchema.safeParse(body).success).toBe(expected),
  );
});

describe('provenanceSchema', () => {
  it.each([
    ['a model answer', { source: 'gemini', model: 'gemini-3.5-flash-lite', latencyMs: 1200 }, true],
    ['an offline answer', { source: 'offline' }, true],
    ['an unknown source', { source: 'other' }, false],
    ['a negative latency', { source: 'gemini', latencyMs: -1 }, false],
    ['a latency past the cap', { source: 'gemini', latencyMs: MAX_LATENCY_MS + 1 }, false],
  ])('%s → %s', (_name, body, expected) =>
    expect(provenanceSchema.safeParse(body).success).toBe(expected),
  );
});

describe('errorResponseSchema', () => {
  it.each(ERROR_CODES)('accepts the envelope the server sends for %s', (code) => {
    const body = { error: toPublicError(appError(code, undefined, 'hint')) };
    expect(errorResponseSchema.parse(body)).toEqual(body);
  });

  it('rejects an envelope that leaks the internal hint', () => {
    expect(
      errorResponseSchema.safeParse({ error: appError('INTERNAL', undefined, 'x') }).success,
    ).toBe(false);
  });
});

describe('example contracts', () => {
  it('defaults the language to English and cleans the text', () => {
    expect(summariseRequestSchema.parse({ text: ' Call 9876543210 ' })).toEqual({
      text: 'Call [PHONE]',
      language: 'en',
    });
  });

  it.each([
    ['an extra key', { text: 'x', debug: true }],
    ['text past the cap', { text: 'x'.repeat(MAX_SUMMARISE_INPUT_CHARS + 1) }],
    ['an unknown language', { text: 'x', language: 'fr' }],
  ])('rejects a request with %s', (_name, body) =>
    expect(summariseRequestSchema.safeParse(body).success).toBe(false),
  );

  it('drops extra model keys, and bounds the number of points', () => {
    expect(summaryOutputSchema.parse({ ...SUMMARY, mood: 'calm' })).toEqual(SUMMARY);
    expect(summaryOutputSchema.safeParse({ ...SUMMARY, points: [] }).success).toBe(false);
    const many = Array(MAX_SUMMARY_POINTS + 1).fill('point');
    expect(summaryOutputSchema.safeParse({ ...SUMMARY, points: many }).success).toBe(false);
  });

  it('accepts a full response with provenance and redaction counts', () => {
    const body = {
      summary: SUMMARY,
      provenance: { source: 'offline' },
      redactions: [{ type: 'phone', count: 1 }],
    };
    expect(summariseResponseSchema.parse(body)).toEqual(body);
  });
});

describe('redactionCountSchema', () => {
  it.each(REDACTION_TYPES)('accepts a count of %s', (type) =>
    expect(redactionCountSchema.parse({ type, count: 2 })).toEqual({ type, count: 2 }),
  );

  it('rejects a zero count and an unknown type', () => {
    expect(redactionCountSchema.safeParse({ type: 'phone', count: 0 }).success).toBe(false);
    expect(redactionCountSchema.safeParse({ type: 'passport', count: 1 }).success).toBe(false);
  });
});
