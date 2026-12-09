/**
 * Tests for the schemas barrel and the product identity.
 *
 * Responsibility: the schemas barrel carries the contracts the web needs without the prompt
 * builders, and the product identity is filled. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import * as prompt from '../genai/prompt.js';
import * as schemas from '../schemas/index.js';
import { PRODUCT } from '../product.js';

describe('schemas barrel', () => {
  it('keeps prompt builders out of the schemas barrel', () => {
    expect('buildPrompt' in prompt).toBe(true);
    expect('healthResponseSchema' in schemas).toBe(true);
    expect('buildPrompt' in schemas).toBe(false);
  });

  it('names the product', () => {
    for (const value of Object.values(PRODUCT)) expect(value.length).toBeGreaterThan(0);
  });
});
