/**
 * Reader-facing number formatting.
 *
 * Responsibility: turn numbers into the strings the web, share text and offline writers show:
 * rounding, rupees with Indian digit grouping (₹1,50,000), percentages and the article a number
 * takes when read aloud ("an 8 km trip"). Boundary: formatting only; calculations keep full
 * precision and round once, here, for display. Text clipping lives in text.ts.
 */

/** `en-IN` gives the lakh grouping (1,50,000) Indian readers expect. */
const INDIAN_GROUPING = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const RUPEE_SIGN = '₹';
const PERCENT_SCALE = 100;
/** Shown for a share that is not a finite number, instead of "NaN%". */
const NO_VALUE = '–';

/** Crore, lakh, thousand and hundred: a figure is read aloud from its largest place. */
const PLACE_VALUES = [10_000_000, 100_000, 1_000, 100] as const;
/** Leading numbers under 100 that start with a vowel sound: eight, eleven, eighteen, eighty-x. */
const VOWEL_SOUND_LEAD = /^(?:8\d?|1[18])$/;

/** The number a figure is read aloud from: 18 of 18,500 ("eighteen thousand"). */
function leadingNumber(whole: number): number {
  const place = PLACE_VALUES.find((size) => whole >= size);
  return place === undefined ? whole : leadingNumber(Math.floor(whole / place));
}

/**
 * Rounds to a number of decimals, so tables and sentences agree.
 * @example
 * roundTo(2.345, 1); // 2.3
 */
export function roundTo(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

/**
 * "a" or "an" before a number written in figures, by how it is read aloud.
 * @example
 * articleFor(8); // 'an'
 * articleFor(12); // 'a'
 */
export function articleFor(value: number): 'a' | 'an' {
  const vowel =
    Number.isFinite(value) &&
    value >= 0 &&
    VOWEL_SOUND_LEAD.test(String(leadingNumber(Math.floor(value))));
  return vowel ? 'an' : 'a';
}

/**
 * Rupees with Indian digit grouping, rounded to whole rupees.
 * @example
 * formatInr(150000); // '₹1,50,000'
 * formatInr(-2500); // '-₹2,500'
 */
export function formatInr(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}${RUPEE_SIGN}${INDIAN_GROUPING.format(Math.abs(Math.round(amount)))}`;
}

/**
 * A 0–1 share as a percentage with a fixed number of decimals.
 * @example
 * formatPercent(0.456); // '46%'
 * formatPercent(0.456, 1); // '45.6%'
 */
export function formatPercent(share: number, decimals = 0): string {
  if (!Number.isFinite(share)) return NO_VALUE;
  return `${roundTo(share * PERCENT_SCALE, decimals)}%`;
}
