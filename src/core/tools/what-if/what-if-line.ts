/**
 * Which budget line a sentence names, and the amount it gives that line.
 *
 * Responsibility: the words for each budget line in English and Hinglish ("venue", "hall",
 * "catering", "khana", "décor", "DJ", "transport", "gifts", "buffer"), and the first number after
 * that word that is money, skipping times ("6 PM", "6 baje") and head counts ("300 guests").
 * Boundary: pure reading; what-if-parse.ts turns it into a change, budget-edit.ts applies it.
 */
import type { BudgetCategory } from '../../schemas/planner.js';

/** Line words, most specific first; each list is matched as whole words. */
const LINE_WORDS: readonly (readonly [BudgetCategory, RegExp])[] = [
  ['contingency', /\b(?:contingency|buffer|spare|reserve|emergency fund)\b/],
  [
    'printing_gifts',
    /\b(?:printing|prints?|invites?|invitations?|cards?|gifts?|trophies|certificates|merch|t-?shirts)\b/,
  ],
  [
    'entertainment',
    /\b(?:entertainment|dj|music|band|performers?|singers?|artists?|anchor|emcee)\b/,
  ],
  ['logistics', /\b(?:logistics|transport|travel|sound|mics?|generator|security|cleaning|av)\b/],
  [
    'decor',
    /\b(?:d[eé]cor|decoration|decorations|flowers|lighting|lights|stage|sajawat|sajavat)\b/,
  ],
  [
    'food',
    /\b(?:food|catering|caterer|khana|meals?|snacks?|drinks?|juice|beverages?|lunch|dinner|breakfast)\b/,
  ],
  ['venue', /\b(?:venue|hall|ground|auditorium|lawn|banquet|jagah|rent|rental)\b/],
];

/** A whole number with optional Indian commas or decimals, then an optional lakh/k/crore unit. */
const AMOUNT_AFTER =
  /(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l|k|thousand|hazaa?r|crores?|cr)?(?![\d,])(?!\s*(?:am|pm|baje|o'?clock|:\d|guests?|people|persons?|log|pax|students|kids|days?|hours?|hrs?|minutes?|mins?|%))/g;

/** The line a sentence names, and where its name ends. */
export interface NamedLine {
  readonly category: BudgetCategory;
  readonly end: number;
}

/**
 * The budget line a sentence names, or undefined when it names none.
 * @example
 * namedLine('venue costs 4000 rs'); // { category: 'venue', end: 5 }
 */
export function namedLine(text: string): NamedLine | undefined {
  for (const [category, words] of LINE_WORDS) {
    const found = words.exec(text);
    if (found !== null) return { category, end: found.index + found[0].length };
  }
  return undefined;
}

/** Lakh and lac are 1,00,000; crore 1,00,00,000; k, thousand and hazaar 1,000. */
export function unitValue(unit: string | undefined): number {
  if (unit === undefined) return 1;
  if (unit.startsWith('c')) return 10_000_000;
  return unit.startsWith('l') ? 100_000 : 1_000;
}

/**
 * The first money figure after position `from`, skipping times and counts of people.
 * @example
 * amountAfterLine('venue for 300 guests costs 4000', 5); // 4000
 */
export function amountAfterLine(text: string, from: number): number | undefined {
  AMOUNT_AFTER.lastIndex = from;
  const found = AMOUNT_AFTER.exec(text);
  if (found === null) return undefined;
  const [, figure = '', unit] = found;
  return Math.round(Number(figure.replaceAll(',', '')) * unitValue(unit));
}
