/**
 * Tests for genai/model-output.ts: zod → JSON Schema for the prompt, and reply text → value.
 *
 * Responsibility: the generated schema loses the keys Gemini rejects at every depth and keeps the
 * rest; fences and surrounding prose are stripped; every string is cleaned of hidden characters;
 * a blank optional field is rescued by the second parse and a blank required one fails; a failure
 * is UPSTREAM_FAILURE with a fixed hint that never quotes the reply. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  cleanModelStrings,
  dropBlankStrings,
  parseModelJson,
  stripCodeFences,
  toModelJsonSchema,
} from '../genai/model-output.js';
import { cp, must } from './helpers.js';

const REPLY = z.object({ answer: z.string().min(1), note: z.string().min(1).optional() });

describe('toModelJsonSchema', () => {
  it('drops the unsupported keys at every depth and keeps types and string bounds', () => {
    const schema = z.strictObject({
      items: z
        .array(z.strictObject({ name: z.string().max(10) }))
        .min(1)
        .max(3),
    });
    const json = JSON.stringify(toModelJsonSchema(schema));
    for (const key of ['$schema', 'additionalProperties', 'minItems', 'maxItems']) {
      expect(json).not.toContain(`"${key}"`);
    }
    expect(json).toContain('"maxLength":10');
    expect(toModelJsonSchema(schema)).toMatchObject({ type: 'object', required: ['items'] });
  });
});

describe('stripCodeFences', () => {
  it.each([
    ['a json fence', '```json\n{"a":1}\n```', '{"a":1}'],
    ['a bare fence', '```\n{"a":1}\n```', '{"a":1}'],
    ['surrounding prose', 'Here you go: {"a":{"b":2}} Thanks!', '{"a":{"b":2}}'],
    ['an array', ' [1, 2] ', '[1, 2]'],
    ['text with no object', 'no json here', 'no json here'],
    ['a closing brace before the opening one', '} oops {', '} oops {'],
  ])('handles %s', (_name, input, expected) => expect(stripCodeFences(input)).toBe(expected));
});

describe('dropBlankStrings and cleanModelStrings', () => {
  it('removes blank properties and items, recursively', () => {
    expect(dropBlankStrings({ a: '', b: [' ', 'x', { c: '' }], d: 1, e: null })).toEqual({
      b: ['x', {}],
      d: 1,
      e: null,
    });
  });

  it('cleans every string like user text, at any depth', () => {
    const hidden = { points: [`Ship${cp(0x202e)} today`], meta: { by: `a${cp(0x200b)}b` }, n: 2 };
    expect(cleanModelStrings(hidden)).toEqual({ points: ['Ship today'], meta: { by: 'ab' }, n: 2 });
  });
});

describe('parseModelJson', () => {
  it.each([
    ['a plain reply', '{"answer":"yes"}', { answer: 'yes' }],
    ['a fenced reply', '```json\n{"answer":"yes"}\n```', { answer: 'yes' }],
    ['a blank optional field', '{"answer":"yes","note":"  "}', { answer: 'yes' }],
    ['an extra key', '{"answer":"yes","extra":1}', { answer: 'yes' }],
  ])('accepts %s', (_name, text, expected) =>
    expect(must(parseModelJson(text, REPLY))).toEqual(expected),
  );

  it.each([
    ['text that is not JSON', 'Sorry, I cannot help', 'model output is not JSON'],
    ['a blank required field', '{"answer":""}', 'model output failed schema validation'],
    ['a wrong type', '{"answer":42}', 'model output failed schema validation'],
  ])('rejects %s with a fixed hint', (_name, text, hint) => {
    const result = parseModelJson(text, REPLY);
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'UPSTREAM_FAILURE', internalHint: hint },
    });
    expect(JSON.stringify(result)).not.toContain(text);
  });
});
