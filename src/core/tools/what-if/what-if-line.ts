/**
 * Which budget line a sentence names, and the amount it gives that line.
 *
 * Responsibility: the words for each budget line in English and Hinglish ("venue", "hall",
 * "catering", "khana", "décor", "DJ", "transport", "gifts", "buffer"), and the first number after
 * that word that is money, skipping times ("6 PM", "6 baje") and head counts ("300 guests"); and
 * a vendor's quote for a line, read at its total ("… + 18% GST = 56,640").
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
  return rupees(figure, unit);
}

/** "42,000" with its unit ("k", "lakh") in whole rupees. */
function rupees(figure: string, unit: string | undefined): number {
  return Math.round(Number(figure.replaceAll(',', '')) * unitValue(unit));
}

/** A vendor's figure: "quoted", "quotation", "estimate", "bill", "invoice". */
const QUOTE_WORD = /\b(?:quot\w*|estimate\w*|bill(?:ed)?|invoice\w*)\b/;
/** The quote's total: the figure after "=" or "total" (or "comes to", "all-in"). */
const QUOTE_TOTAL =
  /(?:=|\btotal(?:\s+(?:is|of))?|\bcomes\s+to|\ball[\s-]in)\s*:?\s*(?:₹|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)(?:\s*(lakhs?|lacs?|l|k|thousand)\b)?/g;

/**
 * A vendor's quote for one line, set to the quote's last total (taxes and extras included):
 * "sound & truss vendor quoted rs 42,000 + rs 6,000 generator + 18% gst = 56,640" is the
 * logistics line (sound, as the line's own note says) at ₹56,640. Without a total it is nothing.
 * @example
 * quoteLine('dj quoted 30k + gst = 35,400'); // { kind: 'line', category: 'entertainment', amount: 35400 }
 */
export function quoteLine(
  text: string,
):
  | { readonly kind: 'line'; readonly category: BudgetCategory; readonly amount: number }
  | undefined {
  const named = namedLine(text);
  const total = QUOTE_WORD.test(text) ? [...text.matchAll(QUOTE_TOTAL)].at(-1) : undefined;
  if (named === undefined || total === undefined) return undefined;
  const [, figure = '', unit] = total;
  return { kind: 'line', category: named.category, amount: rupees(figure, unit) };
}
