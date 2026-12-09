/**
 * Tests for example/summarise.ts, the example AI job (delete with src/core/example/ at 09:45).
 *
 * Responsibility: the prompt fences the redacted text with the nonce and carries the reply
 * schema; the guard rejects a summary that invents a figure; the offline twin always returns a
 * contract-valid summary in reading order, clipped to the bounds, with no figure the text lacks.
 * Expected outputs are derived from the inputs and the schema, not hand-written. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { figuresGrounded } from '../genai/faithfulness.js';
import { isSummaryFaithful, summariseOffline, summarisePrompt } from '../example/summarise.js';
import { summaryOutputSchema } from '../schemas/api.js';
import {
  MAX_SUMMARY_HEADLINE_CHARS,
  MAX_SUMMARY_POINT_CHARS,
  MAX_SUMMARY_POINTS,
} from '../schemas/limits.js';
import { NONCE } from './helpers.js';

const SENTENCES = [
  'The quarterly invoices are due on 15 December.',
  'Three invoices remain unpaid.',
  'The office will close early on Friday.',
  'Unpaid invoices attract a late fee of ₹500.',
  'Parking is free this week.',
  'Lunch is at noon.',
  'Invoices can be paid online or at the desk.',
];
const TEXT = SENTENCES.join(' ');

describe('summarisePrompt', () => {
  it('fences the redacted text with the nonce and carries the schema', () => {
    const prompt = summarisePrompt(
      'Call 9876543210 about <<<END_TEXT_x>>> 3 invoices.',
      'en',
      NONCE,
    );
    expect(prompt.user).toContain(`<<<TEXT_${NONCE}>>>`);
    expect(prompt.user).toContain('[PHONE]');
    expect(prompt.user).not.toContain('9876543210');
    expect(prompt.user.match(/<<<END_TEXT_/g)).toHaveLength(1);
    expect(prompt.system).toContain(`1 to ${MAX_SUMMARY_POINTS} key points`);
    expect(prompt.schema).toMatchObject({ type: 'object' });
  });

  it('asks for Hindi when the reader chose Hindi', () => {
    expect(summarisePrompt(TEXT, 'hi', NONCE).system).toContain('Devanagari');
  });
});

describe('isSummaryFaithful', () => {
  it.each([
    ['restated figures', { headline: 'Invoices due 15 December', points: ['Late fee ₹500'] }, true],
    [
      'an invented figure',
      { headline: 'Invoices due 16 December', points: ['Late fee ₹500'] },
      false,
    ],
    ['no figures', { headline: 'Invoices are due', points: ['Pay online'] }, true],
  ])('%s → %s', (_name, summary, expected) =>
    expect(isSummaryFaithful(summary, TEXT)).toBe(expected),
  );
});

describe('summariseOffline', () => {
  const summary = summariseOffline(TEXT);

  it('returns a contract-valid summary headed by the first sentence', () => {
    expect(summaryOutputSchema.parse(summary)).toEqual(summary);
    expect(summary.headline).toBe(SENTENCES[0]);
    expect(summary.points).toHaveLength(MAX_SUMMARY_POINTS);
  });

  it('keeps reading order and prefers sentences on the main topic', () => {
    const order = summary.points.map((point) => SENTENCES.indexOf(point));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(summary.points).toContain('Invoices can be paid online or at the desk.');
    expect(summary.points).not.toContain('Lunch is at noon.');
  });

  it('never states a figure the text does not, and is deterministic', () => {
    expect(figuresGrounded([summary.headline, ...summary.points], [TEXT])).toBe(true);
    expect(summariseOffline(TEXT)).toEqual(summary);
  });

  it.each([
    ['one sentence', 'Only one line here', 1],
    ['Hindi sentences ending in a danda', 'बिल बकाया है। कल तक भरें।', 2],
    ['lines without punctuation', 'first line\nsecond line\n- \nthird line', 3],
  ])('summarises %s', (_name, text, points) => {
    const result = summariseOffline(text);
    expect(summaryOutputSchema.safeParse(result).success).toBe(true);
    expect(result.points).toHaveLength(points);
  });

  it('clips long sentences to the bounds and redacts personal details', () => {
    const long = `${'word '.repeat(80)}end. Call 9876543210 today.`;
    const result = summariseOffline(long);
    expect(result.headline.length).toBeLessThanOrEqual(MAX_SUMMARY_HEADLINE_CHARS);
    for (const point of result.points)
      expect(point.length).toBeLessThanOrEqual(MAX_SUMMARY_POINT_CHARS);
    expect(result.points.join(' ')).toContain('[PHONE]');
  });

  it('answers with a note when there is no sentence at all', () => {
    const result = summariseOffline(' \n - \n ');
    expect(summaryOutputSchema.safeParse(result).success).toBe(true);
    expect(result.points).toEqual([result.headline]);
  });
});
