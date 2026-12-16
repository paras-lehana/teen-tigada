/**
 * Reads one plan change from what someone typed or said, in English or Hinglish.
 *
 * Responsibility: turn one short sentence ("make it 300 guests", "300 log aayenge", "budget
 * ₹1.5L", "move lunch to 1 PM", "shaam 6 baje start", "bahar", "shift to 20 Jan 2027", "venue
 * costs 4000 rs", "cut décor by 20%", "extend the games to 8 pm") into one typed `PlanChange`, or nothing when the sentence is
 * unclear. A date without a year is the next such day on or after today; "50 more guests",
 * "budget up by 20k" or "cut the budget by 10%" needs the current event, a step on one line the
 * current split, and a block's new end or start the current schedule (what-if-block.ts).
 * A message is read clause by clause ("overall budget is now 18k and 50 more guests are coming" is
 * two changes, each with its own direction), and in each clause the readers run in a fixed order
 * (date, one block, start, budget line, budget, guests, venue): the first that understands it wins.
 * Boundary: pure reading (amounts and directions in what-if-amount.ts, clock times and dates in
 * what-if-when.ts); what-if.ts applies and judges the change.
 */
import type { BudgetCategory, EventDetails, EventPlan, VenueKind } from '../../schemas/planner.js';
import { MAX_CHANGES_PER_MESSAGE } from '../../schemas/plan-change.js';
import { asciiDigits, sanitizeUserText } from '../../text.js';
import { type BlockChange, parseBlockChange } from './what-if-block.js';
import { PERCENT_SHARE, amountIn, figure, withoutOldFigure } from './what-if-amount.js';
import { amountAfterLine, namedLine } from './what-if-line.js';
import { parseClock, parseDay } from './what-if-when.js';

/** One change to an event or its plan. */
export type SingleChange =
  | { readonly kind: 'guests'; readonly guests: number }
  | { readonly kind: 'budget'; readonly budget: number }
  | { readonly kind: 'date'; readonly date: string }
  | BlockChange
  | { readonly kind: 'venue'; readonly venue: VenueKind }
  | { readonly kind: 'line'; readonly category: BudgetCategory; readonly amount: number };

/** One message may ask for several changes at once ("budget 18k and 50 more guests"). */
export type PlanChange =
  SingleChange | { readonly kind: 'several'; readonly changes: readonly SingleChange[] };

/** The plan's facts a reader needs: the split for a step on one line, the blocks for their times. */
type PlanFacts = Pick<EventPlan, 'budget' | 'schedule'>;

/** What a reader may lean on besides the words. */
interface ParseContext {
  readonly today: string | undefined;
  readonly event: Pick<EventDetails, 'guests' | 'budget'> | undefined;
  readonly plan: PlanFacts | undefined;
}

/** A change request is one short sentence; anything longer is cut before reading. */
const MAX_CHANGE_CHARS = 300;

const GUEST_WORD =
  '(?:guests?|people|persons?|pax|attendees|participants|log|logon|logo|mehmaan|mehman|members|students|employees|heads|kids|children|bachche|bacche|friends|colleagues|delegates)';
const COUNT_FIRST = new RegExp(
  `\\b(\\d[\\d,]*)\\s*(?:%\\s*|percent\\s+)?(?:(?:more|extra|additional|aur|zyada|fewer|kam)\\s+)?${GUEST_WORD}\\b`,
);
/** "guests are 60", never "guests are arriving 30min late": a number of minutes or a clock time. */
const WORD_FIRST =
  /\b(?:guests?|guest count|headcount|head count|attendees|people)\b\D{0,24}?(\d[\d,]*)(?![\d,]|\s*(?:min|hour|hr|baje|am\b|pm\b|[:.]\d))/;

const START_WORD = /\b(?:start|starts|starting|begin|begins|kick\s?off|shuru)\b/;
const OUTDOOR =
  /\b(?:outdoors?|outside|open[- ]air|bahar|baahar|khule\s+mein|lawn|terrace|rooftop|garden)\b/;
const INDOOR = /\b(?:indoors?|inside|andar|under\s+a\s+roof|banquet|hall)\b/;

function parseDate(text: string, { today }: ParseContext): SingleChange | undefined {
  const date = parseDay(text, today);
  return date === undefined ? undefined : { kind: 'date', date };
}

function parseBlock(text: string, { plan }: ParseContext): SingleChange | undefined {
  return parseBlockChange(text, plan?.schedule);
}

function parseStart(text: string): SingleChange | undefined {
  if (!START_WORD.test(text)) return undefined;
  const startTime = parseClock(text);
  return startTime === undefined ? undefined : { kind: 'start', startTime };
}

/** One budget line set or stepped: "venue costs 4000 rs", "food 2 lakh", "cut décor by 20%". */
function parseLine(said: string, { plan }: ParseContext): SingleChange | undefined {
  const text = withoutOldFigure(said);
  const named = namedLine(text);
  if (named === undefined) return undefined;
  const amount = amountIn(text) ?? amountAfterLine(text, named.end);
  if (amount === undefined && !PERCENT_SHARE.test(text)) return undefined;
  const current = plan?.budget.find((line) => line.category === named.category)?.amount;
  const value = figure(text, amount ?? 0, current);
  if (value === undefined || value < 0) return undefined;
  return { kind: 'line', category: named.category, amount: value };
}

function parseBudget(said: string, { event }: ParseContext): SingleChange | undefined {
  const text = withoutOldFigure(said);
  const amount = amountIn(text);
  if (amount === undefined || amount <= 0) return undefined;
  const budget = figure(text, amount, event?.budget);
  return budget === undefined ? undefined : { kind: 'budget', budget };
}

function parseGuests(said: string, { event }: ParseContext): SingleChange | undefined {
  const text = withoutOldFigure(said);
  const [, count] = COUNT_FIRST.exec(text) ?? WORD_FIRST.exec(text) ?? [];
  if (count === undefined) return undefined;
  const guests = figure(text, Number(count.replaceAll(',', '')), event?.guests);
  return guests === undefined ? undefined : { kind: 'guests', guests };
}

function parseVenue(text: string): SingleChange | undefined {
  const outdoor = OUTDOOR.test(text);
  if (outdoor === INDOOR.test(text)) return undefined;
  return { kind: 'venue', venue: outdoor ? 'outdoor' : 'indoor' };
}

/** The readers, most specific first: a date or a block move beats a bare number. */
const READERS: readonly ((text: string, context: ParseContext) => SingleChange | undefined)[] = [
  parseDate,
  parseBlock,
  parseStart,
  parseLine,
  parseBudget,
  parseGuests,
  parseVenue,
];

/** Where one clause ends and the next begins: ", ", ";", ". ", "and", "aur", "also", "then", "with". */
const CHANGE_BREAK =
  /\s*(?:,(?!\d)|;|\.\s+|\band\b|\baur\b(?!\s+(?:log|logon|guests?|people|mehmaan))|\balso\b|\bthen\b|\bwith\b)\s*/;

function readOne(text: string, context: ParseContext): SingleChange | undefined {
  for (const read of READERS) {
    const change = read(text, context);
    if (change !== undefined) return change;
  }
  return undefined;
}

/** What a change is about, so a later clause about the same thing replaces an earlier one. */
function subjectOf(change: SingleChange): string {
  if (change.kind === 'line') return `line:${change.category}`;
  if (change.kind === 'move_block' || change.kind === 'end_block') return `block:${change.match}`;
  return change.kind;
}

/**
 * The clauses' changes, one per subject, without the ones that change nothing; two clauses that
 * disagree about one subject ("inside and outside") leave it unclear, so it is dropped.
 */
function changesIn(
  found: readonly (SingleChange | undefined)[],
  { event }: ParseContext,
): SingleChange[] {
  const bySubject = new Map<string, SingleChange>();
  const unclear = new Set<string>();
  for (const change of found) {
    if (change === undefined) continue;
    const same =
      (change.kind === 'guests' && change.guests === event?.guests) ||
      (change.kind === 'budget' && change.budget === event?.budget);
    const subject = subjectOf(change);
    const earlier = bySubject.get(subject);
    if (earlier !== undefined && JSON.stringify(earlier) !== JSON.stringify(change)) {
      unclear.add(subject);
    }
    if (!same) bySubject.set(subject, change);
  }
  const clear = [...bySubject].filter(([subject]) => !unclear.has(subject));
  return clear.map(([, change]) => change).slice(0, MAX_CHANGES_PER_MESSAGE);
}

/**
 * The plan change a message asks for, or undefined when it is unclear; several changes when its
 * clauses ask for more than one. `today` (YYYY-MM-DD) places a date typed without a year; `event`
 * turns "50 more guests" or "budget up by 20k" into a figure, and `plan` turns "cut décor by 20%"
 * into one and lets a block be named ("extend games to 8").
 * @example
 * parseChange('300 log aayenge'); // { kind: 'guests', guests: 300 }
 * parseChange('budget ₹1.5L'); // { kind: 'budget', budget: 150000 }
 * parseChange('change date to 5 March', '2026-12-14'); // { kind: 'date', date: '2027-03-05' }
 * parseChange('budget is now 18k and 50 more guests', undefined, { guests: 40, budget: 25000 });
 * // { kind: 'several', changes: [{ kind: 'budget', budget: 18000 }, { kind: 'guests', guests: 90 }] }
 */
export function parseChange(
  text: string,
  today?: string,
  event?: Pick<EventDetails, 'guests' | 'budget'>,
  plan?: PlanFacts,
): PlanChange | undefined {
  const clean = asciiDigits(sanitizeUserText(text, MAX_CHANGE_CHARS)).toLowerCase();
  const context: ParseContext = { today, event, plan };
  const clauses = clean.split(CHANGE_BREAK).filter((clause) => clause.trim() !== '');
  const read = clauses.map((clause) => readOne(clause, context));
  const found = clauses.length > 1 ? changesIn(read, context) : [];
  const [first, second] = found;
  if (first !== undefined && second !== undefined) return { kind: 'several', changes: found };
  return first ?? readOne(clean, context);
}
