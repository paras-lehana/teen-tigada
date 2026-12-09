/**
 * Tests for errors.ts: the closed error taxonomy.
 *
 * Responsibility: every code maps to one error status and one distinct user-safe message, and
 * the internal hint never reaches the public shape. Expected values are read from the tables
 * under test, never retyped. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MESSAGE_BY_CODE,
  ERROR_CODES,
  HTTP_STATUS_BY_CODE,
  appError,
  httpStatusFor,
  toPublicError,
} from '../errors.js';

const MIN_ERROR_STATUS = 400;
const MAX_ERROR_STATUS = 599;

describe('error taxonomy', () => {
  it.each(ERROR_CODES)('%s has an error status and user-safe copy', (code) => {
    expect(httpStatusFor(code)).toBe(HTTP_STATUS_BY_CODE[code]);
    expect(httpStatusFor(code)).toBeGreaterThanOrEqual(MIN_ERROR_STATUS);
    expect(httpStatusFor(code)).toBeLessThanOrEqual(MAX_ERROR_STATUS);
    expect(appError(code)).toEqual({ code, message: DEFAULT_MESSAGE_BY_CODE[code] });
  });

  it('keeps a custom message and an internal hint, and never publishes the hint', () => {
    const error = appError('INTERNAL', 'Custom copy', 'cache down');
    expect(error).toEqual({ code: 'INTERNAL', message: 'Custom copy', internalHint: 'cache down' });
    expect(toPublicError(error)).toEqual({ code: 'INTERNAL', message: 'Custom copy' });
    expect(JSON.stringify(toPublicError(error))).not.toContain('cache down');
  });

  it('writes each default message once, with no placeholder left in it', () => {
    const messages = ERROR_CODES.map((code) => DEFAULT_MESSAGE_BY_CODE[code]);
    expect(new Set(messages).size).toBe(messages.length);
    for (const message of messages) expect(message).not.toMatch(/\{\{|\}\}/);
  });
});
