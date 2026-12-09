/**
 * Tests for the barrels and the product identity.
 *
 * Responsibility: the root barrel exposes every module the server imports, the schemas barrel
 * carries the contracts the web needs without the prompt builders, the GenAI barrel carries the
 * prompt helpers, and the product identity is filled. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import * as root from '../index.js';
import * as genai from '../genai/index.js';
import * as schemas from '../schemas/index.js';
import { PRODUCT } from '../product.js';

describe('barrels', () => {
  it.each([
    'ok',
    'appError',
    'sanitizeUserText',
    'formatInr',
    'addDaysIso',
    'redactPii',
    'calendarTemplateLink',
    'healthResponseSchema',
    'wrapUntrusted',
    'PRODUCT',
  ])('the root barrel exports %s', (name) => expect(name in root).toBe(true));

  it('keeps prompt builders out of the schemas barrel', () => {
    expect('healthResponseSchema' in schemas).toBe(true);
    expect('buildPrompt' in schemas).toBe(false);
    expect('buildPrompt' in genai).toBe(true);
  });

  it('names the product', () => {
    for (const value of Object.values(PRODUCT)) expect(value.length).toBeGreaterThan(0);
  });
});
