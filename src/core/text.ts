/**
 * Text hygiene for everything a person types and everything a model writes back.
 *
 * Responsibility: remove every invisible or reordering character ("Trojan Source",
 * CVE-2021-42574, and "ASCII smuggling" through the Tags block): C0 and C1 controls (tab and
 * newline survive), the bidi embeddings and overrides U+202A–U+202E, the isolates U+2066–U+2069,
 * zero-width characters, tags and every default-ignorable code point; collapse whitespace and cap
 * the length by code points; spell every decimal digit in ASCII so number patterns see "९८७६"
 * as digits; and clip display text at a word boundary.
 * Boundary: pure and lossy on purpose; it never interprets the text. Redaction and prompt fencing
 * are separate steps (privacy/redact.ts, genai/prompt-boundary.ts).
 */

/**
 * Hidden characters, chosen by Unicode property rather than a hand-kept range list, so a code
 * point the list forgot cannot hide an instruction from the prompt guards or split a phone number
 * past the redactor. `Cc` = controls (the lookahead keeps tab and newline), `Cf` = format
 * characters (bidi marks, embeddings, overrides, isolates, zero-width, tags), `Cs` = lone
 * surrogates, plus default-ignorables (variation selectors, Hangul fillers). The ES2024 `v` flag
 * could subtract tab and newline directly, but the compile target is ES2023.
 */
const HIDDEN_CHARACTERS = /(?![\t\n])[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]/gu;
/** Carriage returns and the line and paragraph separators become newlines. */
const LINE_BREAKS = /\r\n?|[\u{2028}\u{2029}]/gu;
/** Horizontal whitespace runs (anything but a newline) collapse to one space. */
const HORIZONTAL_SPACE_RUN = /[^\S\n]+/g;
/** Spaces hugging a newline add nothing. */
const SPACE_AROUND_NEWLINE = / ?\n ?/g;
/** More than one blank line in a row is padding, not meaning. */
const BLANK_LINE_RUN = /\n{3,}/g;

/** A decimal digit outside ASCII: Devanagari ९, Bengali ৯, full-width ９, mathematical 𝟗. */
const NON_ASCII_DIGIT = /(?![0-9])\p{Nd}/gu;
const ONE_DIGIT = /^\p{Nd}$/u;
/**
 * Unicode encodes every decimal digit set as a contiguous run 0–9 (a stability policy), so a
 * digit's value is its distance from the start of its run, modulo ten. Runs can sit back to back:
 * the longest, the five mathematical digit sets U+1D7CE–U+1D7FF, is fifty code points long.
 */
const DIGITS_PER_RUN = 10;
const LONGEST_DIGIT_RUN = 50;

/** The one character that marks clipped text, shared by every clipper in core. */
export const ELLIPSIS = '…';

/**
 * Drops hidden and reordering characters, collapses whitespace and caps the length. The cap
 * counts code points, so an emoji or an Indic conjunct is never cut in half.
 * @example
 * sanitizeUserText('total\u{202E} 200 rows\u{2066}', 100); // 'total 200 rows'
 * sanitizeUserText('a   b\n\n\n\nc', 100); // 'a b\n\nc'
 */
export function sanitizeUserText(text: string, maxChars: number): string {
  // A fixed chain of linear regex passes; the property class compiles once at module load.
  const collapsed = text
    .replace(LINE_BREAKS, '\n')
    .replace(HIDDEN_CHARACTERS, '')
    .replace(HORIZONTAL_SPACE_RUN, ' ')
    .replace(SPACE_AROUND_NEWLINE, '\n')
    .replace(BLANK_LINE_RUN, '\n\n')
    .trim();
  const limit = Math.max(0, Math.floor(maxChars));
  if (collapsed.length <= limit) return collapsed;
  return Array.from(collapsed).slice(0, limit).join('').trim();
}

/** The ASCII spelling of one decimal digit from any script (its offset within its run). */
function asciiDigit(digit: string): string {
  const codePoint = digit.codePointAt(0) ?? 0;
  let offset = 0;
  while (
    offset < LONGEST_DIGIT_RUN &&
    ONE_DIGIT.test(String.fromCodePoint(codePoint - offset - 1))
  ) {
    offset += 1;
  }
  return String(offset % DIGITS_PER_RUN);
}

/**
 * Spells every decimal digit in ASCII, so one set of number patterns covers every script.
 * @example
 * asciiDigits('२५ km'); // '25 km'
 * asciiDigits('９８'); // '98'
 */
export function asciiDigits(text: string): string {
  // One linear scan; an all-ASCII text never enters the per-digit walk.
  return text.replace(NON_ASCII_DIGIT, (digit) => asciiDigit(digit));
}

/**
 * Shortens text to at most `max` characters on a word boundary, adding an ellipsis, so model and
 * rule text stays inside schema bounds instead of failing validation.
 * @example
 * clipText('one two three', 9); // 'one two…'
 * clipText('  short  ', 20); // 'short'
 */
export function clipText(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  if (max < 1) return '';
  const slice = trimmed.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}${ELLIPSIS}`;
}
