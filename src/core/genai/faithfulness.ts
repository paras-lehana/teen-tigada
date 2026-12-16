/**
 * Faithfulness: every number a model writes must already be in the facts it was shown.
 *
 * Responsibility: read the figures in a text (counts, decimals, grouped thousands, clock times,
 * in any digit script) and compare them with the figures in the facts, so an answer that invents
 * "40%" or "16:00" is rejected and the offline twin answers instead ("the model proposes, code
 * decides"). Also the whole hours a reply may say without minutes ("lunch is at 1"), shared by
 * every job that checks times. Boundary: pure; it never edits a number, it only says which ones
 * are unsupported.
 */
import { MINUTES_PER_HOUR } from '../dates.js';
import { asciiDigits } from '../text.js';

/** Hours on a 12-hour clock face: 13:00 is also said "1". */
const HOURS_ON_A_CLOCK = 12;

/** Digit groups: 1,234 and the Indian 1,00,000. */
const GROUPED = /\d{1,3}(?:,\d{2,3})+(?!\d)/g;
/** A figure: whole, decimal or a clock time (07:30). */
const FIGURE = /\d+(?::\d{2})?(?:\.\d+)?/g;

/** Options for a job whose text legitimately carries digits that are not figures. */
export interface FaithfulnessOptions {
  /** Figures always allowed, such as an emergency number the rules tell the model to give. */
  readonly allowed?: readonly string[];
  /** Labels whose digits are names, not figures ("Form 16", "N95", "COVID-19"); removed first. */
  readonly ignore?: RegExp;
}

/** Same value, same key: "07:30" and "7:30", "62.0" and "62". */
function canonicalFigure(figure: string): string {
  const [hours = '', minutes] = figure.split(':');
  return minutes === undefined ? String(Number(figure)) : `${Number(hours)}:${minutes}`;
}

/** The ignore pattern as a global regex, so every occurrence is removed. */
function globalPattern(pattern: RegExp): RegExp {
  return pattern.global ? pattern : new RegExp(pattern.source, `${pattern.flags}g`);
}

/**
 * The figures a text states, as canonical keys, in order.
 * @example
 * statedFigures('Meet at 07:30; ₹1,50,000 is 62.0% of it'); // ['7:30', '150000', '62']
 */
export function statedFigures(text: string, ignore?: RegExp): string[] {
  const unlabelled = ignore === undefined ? text : text.replace(globalPattern(ignore), ' ');
  const folded = asciiDigits(unlabelled).replace(GROUPED, (group) => group.replaceAll(',', ''));
  return (folded.match(FIGURE) ?? []).map(canonicalFigure);
}

/**
 * The figures in `texts` that appear in none of the `facts`, in order and without repeats.
 * @example
 * ungroundedFigures(['About 40 rows'], ['62 rows at 18:00']); // ['40']
 */
export function ungroundedFigures(
  texts: readonly string[],
  facts: readonly string[],
  options: FaithfulnessOptions = {},
): string[] {
  // The facts are scanned once into a set; each text is one linear pass.
  const allowed = new Set([
    ...facts.flatMap((fact) => statedFigures(fact, options.ignore)),
    ...(options.allowed ?? []).map(canonicalFigure),
  ]);
  const stated = texts.flatMap((text) => statedFigures(text, options.ignore));
  return [...new Set(stated.filter((figure) => !allowed.has(figure)))];
}

/**
 * True when every figure in the texts occurs in some fact.
 * @example
 * figuresGrounded(['About 62 in the evening'], ['62 rows at 18:00']); // true
 * figuresGrounded(['About 40 in the evening'], ['62 rows at 18:00']); // false
 */
export function figuresGrounded(
  texts: readonly string[],
  facts: readonly string[],
  options: FaithfulnessOptions = {},
): boolean {
  return ungroundedFigures(texts, facts, options).length === 0;
}

/**
 * Whole hours a text may say without minutes ("lunch is at 1", "1 baje"): the hour of every
 * minute of the day that falls on the hour, in 24-hour and 12-hour form, without repeats.
 * @example
 * wholeHourFigures([600, 780, 790]); // ['10', '13', '1']
 */
export function wholeHourFigures(minutes: readonly number[]): string[] {
  return [
    ...new Set(
      minutes
        .filter((minute) => minute % MINUTES_PER_HOUR === 0)
        .flatMap((minute) => {
          const hour = minute / MINUTES_PER_HOUR;
          return [String(hour), String(hour % HOURS_ON_A_CLOCK || HOURS_ON_A_CLOCK)];
        }),
    ),
  ];
}
