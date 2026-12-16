/**
 * Reading a figure in a change sentence: how much, and whether it is the new figure or a step.
 *
 * Responsibility: amounts in rupees ("₹4,000", "18k", "2 lakh", "600 rs"), shares ("10%"), and the
 * direction of a clause, strongest sign first: "to 18k" names the new figure; "by 5k" and a number
 * beside "more" or "kam" are steps; an old figure named ("from 25k", "25k se ghata ke 18k"),
 * "is now 18k", "make it 18k" and "18k kar do" make the remaining figure the new one; then "add" or
 * "cut" are steps; anything else ("total budget 30k") is the new figure. The old figure itself is
 * taken out before reading, so "make the budget 18k from 25k" is 18k.
 * Boundary: pure reading of one clause; what-if-parse.ts splits a message into clauses.
 */
import { unitValue } from './what-if-line.js';

const NUMBER = '(\\d[\\d,]*(?:\\.\\d+)?)';
const UNIT = '(lakhs?|lacs?|l|k|thousand|hazaa?r|crores?|cr)';
/** "₹4,000", "rs 2 lakh", "50k", or rupees after the figure: "600rs", "600 rupees", "600/-". */
const MARKED_AMOUNT = new RegExp(
  `(?:₹|\\brs\\.?|\\binr)\\s*${NUMBER}(?:\\s*${UNIT}\\b)?|${NUMBER}\\s*${UNIT}\\b|${NUMBER}\\s*(?:rs\\.?|rupees?|inr|\\/-)(?![a-z])`,
);
export const BUDGET_WORD = /\b(?:budget|bajat|kharcha|kharch|spend|spending)\b/;
const AMOUNT_AFTER_BUDGET = new RegExp(`${BUDGET_WORD.source}\\D{0,20}?${NUMBER}`);
/** "10%", "10 percent", "10 per cent": a share of the current figure, never rupees or people. */
export const PERCENT_SHARE = /(\d+(?:\.\d+)?)\s*(?:%|percent\b|per\s+cent\b|pratishat\b)/;

/** A figure with its unit, as it may follow "from" or come before "se". */
const FIGURE_WITH_UNIT =
  '(?:₹|rs\\.?\\s*)?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:lakhs?|lacs?|l|k|thousand|hazaa?r|crores?|cr)?';
/** The old figure in "from 25k", "25k se 18k" or "25k se ghata ke 18k": what the sentence leaves. */
const OLD_FIGURE = new RegExp(
  `\\bfrom\\s+${FIGURE_WITH_UNIT}\\b|${FIGURE_WITH_UNIT}\\s+se\\s+(?=(?:[a-z]+\\s+){0,3}(?:₹|rs\\.?\\s*)?\\d)`,
  'g',
);
/** "from the current budget": an old figure without a number. */
const OLD_WORDS = /\bfrom\s+(?:the\s+)?(?:current|old|earlier)\b/g;
/** Left where an old figure was: the figure that remains is then the new one. */
const OLD_MARK = 'oldfigure';

/** "to 300", or Hinglish "18k tak": the new figure itself. */
const TO_FIGURE =
  /\bto\s+(?:₹|rs\.?\s*)?\d|\d[\d,]*(?:\.\d+)?\s*(?:k|l|lakhs?|thousand|hazaa?r)?\s+tak\b/;
/** "by 20k", "by 10%": a step. */
const BY_FIGURE = /\bby\s+(?:₹|rs\.?\s*)?\d/;
/** A number right beside "more", "extra" or "kam" ("50 more", "5k kam", "another 20"): a step. */
const BESIDE_STEP =
  /\d[\d,]*(?:\.\d+)?\s*(?:%|k|l|lakhs?|thousand|hazaa?r)?\s*(?:more|extra|additional|zyada|aur|kam|less|fewer)\b|\b(?:more|extra|additional|another)\s+(?:₹|rs\.?\s*)?\d/;
const BESIDE_CUT = /\d\s*(?:%|k|l|lakhs?|thousand|hazaa?r)?\s*(?:kam|less|fewer)\b/;
/** Words that name the new figure: "is now 18k", "make it", "set", "only 18k", "18k kar do", "60 ho gaye". */
const SET_FIGURE =
  /\b(?:is|are|was|becomes?|=)\s+(?:now\s+)?(?:only\s+)?(?:₹|rs\.?\s*)?\d|\bmake\s+(?:it|the|our)\b|\bset\b|\bonly\s+(?:₹|rs\.?\s*)?\d|\d\s*(?:k|l|lakhs?|thousand|hazaa?r)?\s*(?:kar\s*do|kardo|kar\s*dijiye|karo|ho\s+ga\w*|hai\b|hain\b|rakho|rakh\s*do)/;
/** "kam se kam" means "at least", so neither "kam" in it is a cut. */
const CUT_WORD =
  /\b(?:cut|reduce|lower|less|fewer|down|minus|drop\w*|subtract|deduct|(?<!se\s)kam(?!\s+se)|ghata\w*|remove|take\s+off|knock\s+off|slash\w*|(?:won['’]?t|will\s+not|can['’]?t|cannot)\s+come|not\s+coming|cancel\w*|backed\s+out)\b/;
const RAISE_WORD = /\b(?:add|more|extra|additional|increase|raise|plus|up|zyada|badha\w*|aur)\b/;
/** The clause with any old figure taken out ("from 25k", "25k se"). */
export function withoutOldFigure(text: string): string {
  return text.replace(OLD_FIGURE, ` ${OLD_MARK} `).replace(OLD_WORDS, ' ');
}

/**
 * -1 for a cut, +1 for a rise, 0 when the clause names the new figure itself.
 * @example
 * stepSign('overall budget is now 18k'); // 0
 * stepSign('cut the budget by 5k'); // -1
 * stepSign('50 more guests'); // 1
 */
export function stepSign(text: string): number {
  if (TO_FIGURE.test(text)) return 0;
  if (BY_FIGURE.test(text)) return CUT_WORD.test(text) ? -1 : 1;
  if (BESIDE_STEP.test(text)) return BESIDE_CUT.test(text) ? -1 : 1;
  if (text.includes(OLD_MARK) || SET_FIGURE.test(text)) return 0;
  if (CUT_WORD.test(text)) return -1;
  return RAISE_WORD.test(text) ? 1 : 0;
}

/**
 * The first amount of money in a clause, in rupees.
 * @example
 * amountIn('cut the budget to 18k'); // 18000
 */
export function amountIn(text: string): number | undefined {
  const marked = MARKED_AMOUNT.exec(text);
  if (marked !== null) {
    const [, signed, signedUnit, bare, bareUnit, trailing = ''] = marked;
    const value = Number((signed ?? bare ?? trailing).replaceAll(',', ''));
    const unit = signed === undefined ? bareUnit : signedUnit;
    return Math.round(value * unitValue(unit));
  }
  const plain = AMOUNT_AFTER_BUDGET.exec(text);
  return plain === null ? undefined : Number((plain[1] ?? '').replaceAll(',', ''));
}

/**
 * A figure, or a step from the current one when the clause says "more", "by" or "cut"; a
 * percentage is always a step, and unclear without a direction.
 * @example
 * figure('budget up by 5k', 5000, 25000); // 30000
 */
export function figure(
  text: string,
  amount: number,
  current: number | undefined,
): number | undefined {
  const sign = stepSign(text);
  const [, share] = PERCENT_SHARE.exec(text) ?? [];
  if (share !== undefined) {
    if (sign === 0 || current === undefined) return undefined;
    return Math.round(current * (1 + (sign * Number(share)) / 100));
  }
  if (sign === 0) return amount;
  return current === undefined ? undefined : current + sign * amount;
}
