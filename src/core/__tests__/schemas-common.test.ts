/**
 * Tests for schemas/common.ts: ids, dates, clock times, display lines and user-typed text.
 *
 * Responsibility: real dates only (no 31 February), 24-hour clock times, clock arithmetic that
 * round-trips and wraps past midnight, and a user text field that leaves the schema trimmed,
 * stripped of hidden characters and PII-redacted, rejecting a value empty after cleaning.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import {
  MINUTES_PER_DAY,
  clockOf,
  hhmmSchema,
  idSchema,
  isoDateSchema,
  lineSchema,
  minutesOfDay,
  modelIdSchema,
  userTextFieldSchema,
} from '../schemas/common.js';
import { MAX_ID_CHARS, MAX_LINE_CHARS } from '../schemas/limits.js';
import { cp } from './helpers.js';

const valid = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('isoDateSchema', () => {
  it.each([
    ['2026-12-09', true],
    ['2028-02-29', true],
    ['2026-02-29', false],
    ['2026-02-31', false],
    ['2026-04-31', false],
    ['2026-13-01', false],
    ['26-12-09', false],
    ['2026-12-09T10:00', false],
  ])('%s is valid: %s', (date, expected) => expect(valid(isoDateSchema, date)).toBe(expected));
});

describe('hhmmSchema and clock arithmetic', () => {
  it.each([
    ['00:00', true],
    ['23:59', true],
    ['24:00', false],
    ['7:30', false],
    ['12:60', false],
  ])('%s is valid: %s', (time, expected) => expect(valid(hhmmSchema, time)).toBe(expected));

  it.each([0, 5, 450, 735, MINUTES_PER_DAY - 1])('%i minutes round-trips', (minutes) =>
    expect(minutesOfDay(clockOf(minutes))).toBe(minutes),
  );

  it.each([
    [450, '07:30'],
    [MINUTES_PER_DAY + 60, '01:00'],
    [-30, '23:30'],
    [90.7, '01:30'],
  ])('clockOf(%d) is %s', (minutes, expected) => expect(clockOf(minutes)).toBe(expected));
});

describe('bounded strings', () => {
  it.each([
    ['id', idSchema, MAX_ID_CHARS],
    ['line', lineSchema, MAX_LINE_CHARS],
  ] as const)('%s trims, rejects empty text and stops at its bound', (_name, schema, max) => {
    expect(schema.parse('  x  ')).toBe('x');
    expect(valid(schema, '   ')).toBe(false);
    expect(valid(schema, 'x'.repeat(max))).toBe(true);
    expect(valid(schema, 'x'.repeat(max + 1))).toBe(false);
  });

  it('trims a model id', () => {
    expect(modelIdSchema.parse(' gemini-3.5-flash-lite ')).toBe('gemini-3.5-flash-lite');
  });
});

describe('userTextFieldSchema', () => {
  const field = userTextFieldSchema(60);

  it.each([
    ['trims', '  Notes  ', 'Notes'],
    [
      'strips bidi and control characters',
      `Notes${cp(0x202e)} for${cp(0x2066, 0x0007)} today`,
      'Notes for today',
    ],
    [
      'redacts a phone number split by a zero-width space',
      `call 98765${cp(0x200b)}43210`,
      'call [PHONE]',
    ],
    ['redacts an email', 'mail a@b.in', 'mail [EMAIL]'],
    ['keeps Devanagari', 'कल सुबह', 'कल सुबह'],
  ])('%s', (_name, input, expected) => expect(field.parse(input)).toBe(expected));

  it.each([
    ['blank', '   '],
    ['only hidden characters', cp(0x200b, 0x0007, 0x202e)],
    ['longer than the bound', 'x'.repeat(61)],
    ['not a string', 42],
  ])('rejects a value that is %s', (_name, input) => expect(valid(field, input)).toBe(false));

  it('never returns more than the bound, even when a placeholder is longer than its source', () => {
    const tight = userTextFieldSchema(12);
    expect(tight.parse('x 9876543210').length).toBeLessThanOrEqual(12);
  });
});
