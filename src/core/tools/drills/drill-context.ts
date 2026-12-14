/**
 * What every Plan B drill shares: its context, the parts a drill case returns, and the moves.
 *
 * Responsibility: the context one drill reads (event, plan, the schedule as minute spans, rupees
 * per budget line, the venue's last minute, the delay, extra guests, which vendor), the parts a
 * case returns, and the steps several cases take: find the block a disruption hits (the main
 * block, the meal), name its owner in a sentence, spend spare contingency on a line, say how the
 * day's end moved, and tell the caterer about a moved meal. Boundary: pure; a late block's
 * recovery is drill-recover.ts, the cases are the other drill-*.ts files, assembly is drills.ts.
 */
import { clockOf } from '../../dates.js';
import { formatInr } from '../../format.js';
import { EVENT_PROFILES } from '../../planner/event-types.js';
import { type BudgetAmounts, QUIET_FROM_12H, minContingency } from '../../planner/plan-math.js';
import type { BudgetCategory, EventDetails, EventPlan } from '../../schemas/planner.js';
import type { VendorLine } from './drill-data.js';
import { clockWords, isMealBlock } from '../plan-words.js';
import { type Span, lengthOf } from '../schedule-ops.js';

/** Everything one drill case reads. */
export interface DrillContext {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly spans: readonly Span[];
  readonly amounts: Readonly<BudgetAmounts>;
  /** The last minute the programme may run to at this venue. */
  readonly limit: number;
  readonly delay: number;
  readonly extraGuests: number;
  readonly vendor: VendorLine;
  /** The event type in a sentence, e.g. "birthday party". */
  readonly label: string;
}

/** Money moved between two budget lines: one entry per line, its total before and after. */
export interface BudgetMove {
  readonly category: BudgetCategory;
  readonly from: number;
  readonly to: number;
  readonly note: string;
}

/** A short message a coordinator can copy into WhatsApp. */
export interface DrillMessage {
  readonly to: string;
  readonly text: string;
}

/** What a drill case works out before the plan is re-checked. */
export interface DrillCase {
  readonly title: string;
  readonly cascade: string[];
  readonly recovery: [string, string, string];
  readonly spans: readonly Span[];
  readonly moves: BudgetMove[];
  /** Guests after the disruption (more only in a surge). */
  readonly guests: number;
  readonly messages: DrillMessage[];
}

/** Shown only for a schedule with no blocks, which the plan contract never allows. */
const NO_BLOCK: Span = { title: 'The programme', owner: 'Host', from: 0, to: 0 };
/** A proper meal, which a food drill is about (tea at registration is only a snack). */
const MAIN_MEAL = /lunch|dinner|meal|breakfast|buffet/i;
/** Every owner the event tables use is a role ("Speaker", "Caterer"), not a person's name. */
const ROLE_OWNERS: ReadonlySet<string> = new Set(
  Object.values(EVENT_PROFILES).flatMap((profile) => [
    ...profile.blocks.map((block) => block.owner.toLowerCase()),
    ...profile.tasks.map((task) => task.owner.toLowerCase()),
  ]),
);

/**
 * A minute of the day as "2:30 PM".
 * @example
 * at(870); // '2:30 PM'
 */
export function at(minute: number): string {
  return clockWords(clockOf(minute));
}

/**
 * The block at `index`, or the first block.
 * @example
 * blockAt(spans, 99).title; // the first block's title
 */
export function blockAt(spans: readonly Span[], index: number): Span {
  return spans[index] ?? spans[0] ?? NO_BLOCK;
}

/**
 * The longest block that is not a meal: where a disruption hurts most (first one on a tie).
 * @example
 * mainIndex(spans); // e.g. the index of "Hands-on session"
 */
export function mainIndex(spans: readonly Span[]): number {
  const ranked = spans
    .map((span, index) => ({ index, score: isMealBlock(span) ? -1 : lengthOf(span) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return ranked[0]?.index ?? 0;
}

/**
 * The first block whose title or owner fits `pattern`, else the main block.
 * @example
 * blockIndex(spans, /speaker/i); // the first speaker's block
 */
export function blockIndex(spans: readonly Span[], pattern: RegExp): number {
  const index = spans.findIndex((span) => pattern.test(`${span.title} ${span.owner}`));
  return index >= 0 ? index : mainIndex(spans);
}

/**
 * The meal block: the first proper meal (lunch, dinner), else the first snack or tea block;
 * -1 when the day has none.
 * @example
 * mealIndex(spans); // the index of "Lunch", not of "Registration and tea"
 */
export function mealIndex(spans: readonly Span[]): number {
  const meal = spans.findIndex((span) => MAIN_MEAL.test(`${span.title} ${span.owner}`));
  return meal >= 0 ? meal : spans.findIndex(isMealBlock);
}

/**
 * A block owner as a sentence names them: a role from the event tables reads "the speaker"
 * (acronyms such as DJ kept; a plural role names the one who is late), anything else (a person's
 * name) stays as written.
 * @example
 * personWords('Speakers'); // 'the speaker'
 * personWords('DJ'); // 'the DJ'
 * personWords('Asha'); // 'Asha'
 */
export function personWords(owner: string): string {
  if (!ROLE_OWNERS.has(owner.toLowerCase())) return owner;
  const words = owner
    .split(' ')
    .map((word) => (word === word.toUpperCase() ? word : word.toLowerCase()));
  return `the ${words.join(' ').replace(/(?<!s)s$/, '')}`;
}

/**
 * Contingency a drill may spend: what sits above the 5% floor, or half the line when nothing does.
 * @example
 * spareContingency(context); // 6000 for ₹16,000 kept on a ₹2,00,000 budget
 */
export function spareContingency(context: DrillContext): number {
  const spare = context.amounts.contingency - minContingency(context.event.budget);
  return spare > 0 ? spare : Math.floor(context.amounts.contingency / 2);
}

/**
 * Two budget moves: `amount` out of contingency and into `category`; none for nothing.
 * @example
 * fromContingency(context, 'logistics', 6000, 'generator hire'); // contingency down, logistics up
 */
export function fromContingency(
  context: DrillContext,
  category: BudgetCategory,
  amount: number,
  note: string,
): BudgetMove[] {
  if (amount <= 0) return [];
  const { amounts } = context;
  return [
    {
      category: 'contingency',
      from: amounts.contingency,
      to: amounts.contingency - amount,
      note: `Spent on ${note}.`,
    },
    { category, from: amounts[category], to: amounts[category] + amount, note: `For ${note}.` },
  ];
}

function lastEnd(spans: readonly Span[]): number {
  return Math.max(...spans.map((span) => span.to));
}

/**
 * How the day's end moved, with what that means at this venue.
 * @example
 * endLine(context, pushed); // 'The day now ends at 10:00 PM instead of 9:30 PM. …'
 */
export function endLine(context: DrillContext, after: readonly Span[]): string {
  const old = lastEnd(context.spans);
  const now = lastEnd(after);
  if (now <= old) return `The day still ends by ${at(old)}, so later blocks get shorter.`;
  const venue =
    context.event.venue === 'outdoor'
      ? `In the open, loudspeakers must stop by ${QUIET_FROM_12H}.`
      : 'Ask the venue about overtime charges.';
  return `The day now ends at ${at(now)} instead of ${at(old)}. ${venue}`;
}

/**
 * A message for the caterer about the first meal: its new time, or that nothing changes. With
 * no meal block, the message goes to the stage team instead.
 * @example
 * mealNotice(context, after, 'the programme is running late').to; // 'Caterer'
 */
export function mealNotice(
  context: DrillContext,
  after: readonly Span[],
  reason: string,
): DrillMessage {
  const meal = context.spans[mealIndex(context.spans)];
  if (meal === undefined) {
    return {
      to: 'Stage and sound team',
      text: `Heads up: ${reason}. Keep the stage and mics ready; we will call each block.`,
    };
  }
  const moved = after.find((span) => span.title === meal.title) ?? meal;
  const text =
    moved.from === meal.from
      ? `Heads up: ${reason}. No change for you: please serve "${meal.title}" at ${at(meal.from)} as planned.`
      : `Heads up: ${reason}. Please serve "${meal.title}" at ${at(moved.from)} instead of ${at(meal.from)}.`;
  return { to: 'Caterer', text };
}

/**
 * The budget words for a sum moved out of contingency.
 * @example
 * spendWords(6000, 'a stand-in caterer'); // 'spend up to ₹6,000 of the contingency on a stand-in caterer'
 */
export function spendWords(amount: number, what: string): string {
  return amount > 0
    ? `spend up to ${formatInr(amount)} of the contingency on ${what}`
    : `pay for ${what} only after asking the host, as no contingency is left`;
}
