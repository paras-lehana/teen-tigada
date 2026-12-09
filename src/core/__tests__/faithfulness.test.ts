/**
 * Tests for genai/faithfulness.ts: every number a model writes must be in the facts.
 *
 * Responsibility: figures are read the same way however they are written (grouped, padded clock
 * times, trailing zeros, Devanagari digits); an invented figure is reported once; allowed figures
 * and ignored labels work, including a label pattern written without the global flag.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { figuresGrounded, statedFigures, ungroundedFigures } from '../genai/faithfulness.js';

const FACTS = ['62 rows at 18:00', 'Fee ₹1,50,000 (12.5% of the total)'];

describe('statedFigures', () => {
  it.each([
    ['clock times without padding', 'Meet at 07:30', ['7:30']],
    ['Indian and Western grouping', '₹1,50,000 or 150,000', ['150000', '150000']],
    ['trailing zeros', '62.0% and 062', ['62', '62']],
    ['Devanagari digits', '६२ पंक्तियाँ', ['62']],
    ['a list comma, not a group', 'rows 1,2', ['1', '2']],
    ['no figures', 'none at all', []],
  ])('reads %s', (_name, text, expected) => expect(statedFigures(text)).toEqual(expected));

  it('removes labelled digits first', () => {
    expect(statedFigures('Form 16 is due in 62 days', /form ?16/gi)).toEqual(['62']);
  });
});

describe('ungroundedFigures and figuresGrounded', () => {
  it.each([
    ['restated facts', ['About 62 rows by 6 pm, at 18:00'], ['6']],
    ['a grouped number written plainly', ['The fee is 150000'], []],
    ['an invented figure, reported once', ['40 rows, then 40 more'], ['40']],
    ['a percentage from the facts', ['That is 12.5%'], []],
  ])('finds the ungrounded figures in %s', (_name, texts, expected) => {
    expect(ungroundedFigures(texts, FACTS)).toEqual(expected);
    expect(figuresGrounded(texts, FACTS)).toBe(expected.length === 0);
  });

  it('accepts figures the caller allows, written in any form', () => {
    expect(figuresGrounded(['Call 112 now'], FACTS)).toBe(false);
    expect(figuresGrounded(['Call 112 now'], FACTS, { allowed: ['0112'] })).toBe(true);
  });

  it('ignores labelled digits, with or without the global flag on the pattern', () => {
    const texts = ['Form 16 and Form 16A at 18:00'];
    expect(figuresGrounded(texts, FACTS)).toBe(false);
    expect(figuresGrounded(texts, FACTS, { ignore: /form 16a?/gi })).toBe(true);
    expect(figuresGrounded(texts, FACTS, { ignore: /form 16a?/i })).toBe(true);
  });

  it('accepts text with no figures against no facts', () => {
    expect(figuresGrounded(['All clear'], [])).toBe(true);
  });
});
