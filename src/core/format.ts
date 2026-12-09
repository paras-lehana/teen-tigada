/**
 * Reader-facing number formatting.
 *
 * Responsibility: turn numbers into the strings the web, share text and offline writers show:
 * rounding, rupees with Indian digit grouping (₹1,50,000) and percentages. Boundary: formatting
 * only; calculations keep full precision and round once, here, for display. Text clipping lives
 * in text.ts.
 */

/** `en-IN` gives the lakh grouping (1,50,000) Indian readers expect. */
const INDIAN_GROUPING = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const RUPEE_SIGN = '₹';
const PERCENT_SCALE = 100;
/** Shown for a share that is not a finite number, instead of "NaN%". */
const NO_VALUE = '–';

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
