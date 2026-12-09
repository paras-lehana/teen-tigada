/**
 * Tests for text.ts: the hidden-character sanitiser, digit folding and word-boundary clipping.
 *
 * Responsibility: every bidi embedding, override and isolate (U+202A–U+202E, U+2066–U+2069),
 * control, zero-width and tag character is removed while tab and newline survive; whitespace
 * collapses; the cap counts code points; digits from any script read as ASCII; a clip never
 * exceeds its bound. Hidden characters are built with `cp` so the source carries none.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { asciiDigits, clipText, sanitizeUserText } from '../text.js';
import { cp } from './helpers.js';

const BIDI_CONTROLS = [
  0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f,
];
const OTHER_HIDDEN = [0x0000, 0x0007, 0x001b, 0x007f, 0x0085, 0x00ad, 0x200b, 0x200d, 0xfeff];
const TAG_SPACE = 0xe0020;
const VARIATION_SELECTOR = 0xfe0f;

describe('sanitizeUserText', () => {
  it.each([...BIDI_CONTROLS, ...OTHER_HIDDEN, TAG_SPACE, VARIATION_SELECTOR])(
    'removes U+%s',
    (codePoint) => expect(sanitizeUserText(`ab${cp(codePoint)}cd`, 100)).toBe('abcd'),
  );

  it.each([
    ['keeps tab-free newlines and collapses spaces', 'a   b\n\n\n\nc', 'a b\n\nc'],
    ['turns a tab into a space', 'a\tb', 'a b'],
    ['normalises carriage returns', 'a\r\nb\rc', 'a\nb\nc'],
    [
      'turns line and paragraph separators into newlines',
      `a${cp(0x2028)}b${cp(0x2029)}c`,
      'a\nb\nc',
    ],
    ['trims the ends', '  hi  ', 'hi'],
    ['keeps Devanagari and emoji', 'नमस्ते 🙏', 'नमस्ते 🙏'],
  ])('%s', (_name, input, expected) => expect(sanitizeUserText(input, 100)).toBe(expected));

  it('caps by code points, never splitting an emoji, and treats a negative cap as zero', () => {
    expect(sanitizeUserText('😀😀😀', 2)).toBe('😀😀');
    expect(sanitizeUserText('abc', -5)).toBe('');
    expect(sanitizeUserText('abcdef', 3.9)).toBe('abc');
  });
});

describe('asciiDigits', () => {
  it.each([
    ['Devanagari', '९८७६५४३२१०', '9876543210'],
    ['Bengali', '৫', '5'],
    ['full width', '９８', '98'],
    ['mathematical bold', cp(0x1d7d7, 0x1d7ce), '90'],
    ['ASCII is unchanged', 'A1 b2', 'A1 b2'],
    ['mixed', '₹२,५०० total', '₹2,500 total'],
  ])('%s', (_name, input, expected) => expect(asciiDigits(input)).toBe(expected));
});

describe('clipText', () => {
  it.each([
    ['clips on a word boundary', 'one two three', 9, 'one two…'],
    ['trims text that fits', '  short  ', 20, 'short'],
    ['cuts an unbroken word', 'unbroken-word-without-spaces', 10, 'unbroken-…'],
    ['returns nothing for a zero bound', 'abc', 0, ''],
    ['keeps an exact fit', 'abc', 3, 'abc'],
  ])('%s', (_name, text, max, expected) => expect(clipText(text, max)).toBe(expected));

  it.each([1, 5, 12, 40])('never exceeds a bound of %i', (max) =>
    expect(clipText('a long sentence of several short words', max).length).toBeLessThanOrEqual(max),
  );
});
