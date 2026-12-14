/**
 * Reads one plan change from what someone typed or said, in English or Hinglish.
 *
 * Responsibility: turn one short sentence ("make it 300 guests", "300 log aayenge", "budget
 * ₹1.5L", "move lunch to 1 PM", "shaam 6 baje start", "bahar", "shift to 20 Jan 2027", "venue
 * costs 4000 rs", "cut décor by 20%") into one typed `PlanChange`, or nothing when the sentence is
 * unclear. A date without a year is the next such day on or after today; "50 more guests",
 * "budget up by 20k" or "cut the budget by 10%" needs the current event, a step on one line the
 * current split. Readers run in a fixed order (date, block move, start, budget line, budget,
 * guests, venue) and the first that understands the sentence wins. Boundary: pure reading (clock times and dates are read in
 * what-if-when.ts); what-if.ts applies and judges the change.
 */
import type { BudgetCategory, BudgetLine, EventDetails, VenueKind } from '../../schemas/planner.js';
import { asciiDigits, sanitizeUserText } from '../../text.js';
import { amountAfterLine, namedLine, unitValue } from './what-if-line.js';
import { parseClock, parseDay } from './what-if-when.js';

/** One change to an event or its plan. */
export type PlanChange =
  | { readonly kind: 'guests'; readonly guests: number }
  | { readonly kind: 'budget'; readonly budget: number }
  | { readonly kind: 'date'; readonly date: string }
  | { readonly kind: 'start'; readonly startTime: string }
  | { readonly kind: 'move_block'; readonly match: string; readonly start: string }
  | { readonly kind: 'venue'; readonly venue: VenueKind }
  | { readonly kind: 'line'; readonly category: BudgetCategory; readonly amount: number };

/** What a reader may lean on besides the words. */
interface ParseContext {
  readonly today: string | undefined;
  readonly event: Pick<EventDetails, 'guests' | 'budget'> | undefined;
  readonly lines: readonly BudgetLine[] | undefined;
}

/** A change request is one short sentence; anything longer is cut before reading. */
const MAX_CHANGE_CHARS = 300;

const NUMBER = '(\\d[\\d,]*(?:\\.\\d+)?)';
const UNIT = '(lakhs?|lacs?|l|k|thousand|hazaa?r|crores?|cr)';
/** "₹4,000", "rs 2 lakh", "50k", or rupees after the figure: "600rs", "600 rupees", "600/-". */
const MARKED_AMOUNT = new RegExp(
  `(?:₹|\\brs\\.?|\\binr)\\s*${NUMBER}(?:\\s*${UNIT}\\b)?|${NUMBER}\\s*${UNIT}\\b|${NUMBER}\\s*(?:rs\\.?|rupees?|inr|\\/-)(?![a-z])`,
);
const BUDGET_WORD = /\b(?:budget|bajat|kharcha|kharch|spend|spending)\b/;
const AMOUNT_AFTER_BUDGET = new RegExp(`${BUDGET_WORD.source}\\D{0,20}?${NUMBER}`);

const GUEST_WORD =
  '(?:guests?|people|persons?|pax|attendees|participants|log|logon|logo|mehmaan|mehman|members|students|employees|heads|kids|children|bachche|bacche|friends|colleagues|delegates)';
const COUNT_FIRST = new RegExp(
  `\\b(\\d[\\d,]*)\\s*(?:%\\s*|percent\\s+)?(?:(?:more|extra|additional|aur|zyada|fewer|kam)\\s+)?${GUEST_WORD}\\b`,
);
/** "10%", "10 percent", "10 per cent": a share of the current figure, never rupees or people. */
const PERCENT_SHARE = /(\d+(?:\.\d+)?)\s*(?:%|percent\b|per\s+cent\b|pratishat\b)/;
const WORD_FIRST =
  /\b(?:guests?|guest count|headcount|head count|attendees|people)\b\D{0,24}?(\d[\d,]*)/;

/** "to 300" names the new figure; "by", "more", "extra" or "add" name a step from the current one. */
const ABSOLUTE_TARGET = /\bto\s+(?:₹|rs\.?\s*)?\d/;
/** "kam se kam" means "at least", so neither "kam" in it is a cut. */
const CUT_WORD = /\b(?:cut|reduce|lower|less|fewer|down|minus|(?<!se\s)kam(?!\s+se)|ghata\w*)\b/;
const RAISE_WORD =
  /\b(?:add|more|extra|additional|increase|raise|plus|zyada|badha\w*)\b|\bby\s+\S*\d/;

const START_WORD = /\b(?:start|starts|starting|begin|begins|kick\s?off|shuru)\b/;
const MOVE_EN =
  /\b(?:move|shift|push|pull|reschedule|change|put|prepone|postpone)\s+(.{1,40}?)\s+(?:to|at|till|until)\s+(.+)$/;
/** Hinglish: "lunch ko dopahar 1 baje kar do". */
const MOVE_HI = /^(.{1,40}?)\s+ko\s+(.+)$/;
const LEADING_ARTICLE = /^(?:the|our|my)\s+/;
const WHOLE_EVENT =
  /^(?:it|event|whole event|everything|programme|program|party|day|start|start time|sab|sab kuch)$/;
const FIELD_SUBJECT = /\b(?:budget|guests?|guest count|people|log|date|venue|headcount)\b/;

const OUTDOOR =
  /\b(?:outdoors?|outside|open[- ]air|bahar|baahar|khule\s+mein|lawn|terrace|rooftop|garden)\b/;
const INDOOR = /\b(?:indoors?|inside|andar|under\s+a\s+roof|banquet|hall)\b/;

function parseDate(text: string, { today }: ParseContext): PlanChange | undefined {
  const date = parseDay(text, today);
  return date === undefined ? undefined : { kind: 'date', date };
}

function parseMove(text: string): PlanChange | undefined {
  const [, subject = '', rest = ''] = MOVE_EN.exec(text) ?? MOVE_HI.exec(text) ?? [];
  const start = parseClock(rest);
  const match = subject.replace(LEADING_ARTICLE, '').trim();
  if (start === undefined || match === '' || FIELD_SUBJECT.test(match)) return undefined;
  return WHOLE_EVENT.test(match)
    ? { kind: 'start', startTime: start }
    : { kind: 'move_block', match, start };
}

function parseStart(text: string): PlanChange | undefined {
  if (!START_WORD.test(text)) return undefined;
  const startTime = parseClock(text);
  return startTime === undefined ? undefined : { kind: 'start', startTime };
}

/** -1 for a cut, +1 for a rise, 0 when the sentence names the new figure itself. */
function stepSign(text: string): number {
  if (ABSOLUTE_TARGET.test(text)) return 0;
  if (CUT_WORD.test(text)) return -1;
  return RAISE_WORD.test(text) ? 1 : 0;
}

function amountIn(text: string): number | undefined {
  const marked = MARKED_AMOUNT.exec(text);
  if (marked !== null) {
    const [, signed, signedUnit, bare, bareUnit, trailing = ''] = marked;
    const figure = Number((signed ?? bare ?? trailing).replaceAll(',', ''));
    const unit = signed === undefined ? bareUnit : signedUnit;
    return Math.round(figure * unitValue(unit));
  }
  const plain = AMOUNT_AFTER_BUDGET.exec(text);
  return plain === null ? undefined : Number((plain[1] ?? '').replaceAll(',', ''));
}

/**
 * A figure, or a step from the current one when the sentence says "more", "by" or "cut"; a
 * percentage is always a step, and unclear without a direction.
 */
function figure(text: string, amount: number, current: number | undefined): number | undefined {
  const sign = stepSign(text);
  const [, share] = PERCENT_SHARE.exec(text) ?? [];
  if (share !== undefined) {
    if (sign === 0 || current === undefined) return undefined;
    return Math.round(current * (1 + (sign * Number(share)) / 100));
  }
  if (sign === 0) return amount;
  return current === undefined ? undefined : current + sign * amount;
}

/** One budget line set or stepped: "venue costs 4000 rs", "food 2 lakh", "cut décor by 20%". */
function parseLine(text: string, { lines }: ParseContext): PlanChange | undefined {
  const named = namedLine(text);
  if (named === undefined) return undefined;
  const amount = amountIn(text) ?? amountAfterLine(text, named.end);
  if (amount === undefined && !PERCENT_SHARE.test(text)) return undefined;
  const current = lines?.find((line) => line.category === named.category)?.amount;
  const value = figure(text, amount ?? 0, current);
  if (value === undefined || value < 0) return undefined;
  return { kind: 'line', category: named.category, amount: value };
}

function parseBudget(text: string, { event }: ParseContext): PlanChange | undefined {
  const amount = amountIn(text);
  if (amount === undefined || amount <= 0) return undefined;
  const budget = figure(text, amount, event?.budget);
  return budget === undefined ? undefined : { kind: 'budget', budget };
}

function parseGuests(text: string, { event }: ParseContext): PlanChange | undefined {
  const [, count] = COUNT_FIRST.exec(text) ?? WORD_FIRST.exec(text) ?? [];
  if (count === undefined) return undefined;
  const guests = figure(text, Number(count.replaceAll(',', '')), event?.guests);
  return guests === undefined ? undefined : { kind: 'guests', guests };
}

function parseVenue(text: string): PlanChange | undefined {
  const outdoor = OUTDOOR.test(text);
  if (outdoor === INDOOR.test(text)) return undefined;
  return { kind: 'venue', venue: outdoor ? 'outdoor' : 'indoor' };
}

/** The readers, most specific first: a date or a block move beats a bare number. */
const READERS: readonly ((text: string, context: ParseContext) => PlanChange | undefined)[] = [
  parseDate,
  parseMove,
  parseStart,
  parseLine,
  parseBudget,
  parseGuests,
  parseVenue,
];

/**
 * One plan change from a sentence, or undefined when it is unclear. `today` (YYYY-MM-DD) places a
 * date typed without a year; `event` turns "50 more guests" or "budget up by 20k" into a figure,
 * and `lines` (the current split) turns "cut décor by 20%" into one.
 * @example
 * parseChange('300 log aayenge'); // { kind: 'guests', guests: 300 }
 * parseChange('budget ₹1.5L'); // { kind: 'budget', budget: 150000 }
 * parseChange('change date to 5 March', '2026-12-14'); // { kind: 'date', date: '2027-03-05' }
 */
export function parseChange(
  text: string,
  today?: string,
  event?: Pick<EventDetails, 'guests' | 'budget'>,
  lines?: readonly BudgetLine[],
): PlanChange | undefined {
  const clean = asciiDigits(sanitizeUserText(text, MAX_CHANGE_CHARS)).toLowerCase();
  const context: ParseContext = { today, event, lines };
  for (const read of READERS) {
    const change = read(clean, context);
    if (change !== undefined) return change;
  }
  return undefined;
}
