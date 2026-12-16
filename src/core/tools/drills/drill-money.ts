/**
 * Where a Plan B finds money on the day, without breaking the 5% rule.
 *
 * Responsibility: pay for a recovery (a stand-in vendor, a generator, extra drinks) from the
 * contingency above its 5% floor only; when nothing is above it, from the lines guests miss least
 * (decor, then printing and gifts), up to the spare a usual plan keeps; else move nothing and say
 * "No spare money". Every set of moves sums to zero and leaves no line below zero. Also: the
 * budget after the moves, and why locked lines kept the money where it was. Boundary: pure.
 */
import { formatInr, formatPercent } from '../../format.js';
import { CATEGORY_LABELS } from '../../planner/event-types.js';
import { MIN_CONTINGENCY_SHARE, minContingency } from '../../planner/plan-math.js';
import {
  type BudgetCategory,
  type BudgetLine,
  MAX_PLAN_TEXT_CHARS,
} from '../../schemas/planner.js';
import { clipText } from '../../text.js';
import type { BudgetMove, DrillContext } from './drill-context.js';

/** Lines a Plan B may take from once contingency is at its floor, in order. */
const SPARE_LINES: readonly BudgetCategory[] = ['decor', 'printing_gifts'];
/** From those lines a Plan B takes at most this share of the budget (a usual plan's spare). */
const SPARE_SHARE = 0.03;
const FLOOR_WORDS = `its ${formatPercent(MIN_CONTINGENCY_SHARE)} floor`;

/** Money a recovery may spend: the moves, and the step's words (lower case, for any place in a sentence). */
export interface SpareMoney {
  readonly moves: BudgetMove[];
  readonly words: string;
}

/** Up to the usual spare, taken from each spare line in turn, never from `category` itself. */
function takenFrom(context: DrillContext, category: BudgetCategory): [BudgetCategory, number][] {
  let left = Math.round(context.event.budget * SPARE_SHARE);
  const taken: [BudgetCategory, number][] = [];
  for (const line of SPARE_LINES) {
    const take = line === category ? 0 : Math.max(0, Math.min(left, context.amounts[line]));
    if (take > 0) taken.push([line, take]);
    left -= take;
  }
  return taken;
}

/**
 * Money for `what`, moved into `category`: contingency above its floor, else spare lines, else none.
 * @example
 * spareFor(context, 'food', 'extra drinks').words; // 'spend up to ₹6,000 of the contingency above its 5% floor on extra drinks'
 */
export function spareFor(
  context: DrillContext,
  category: BudgetCategory,
  what: string,
): SpareMoney {
  const { amounts } = context;
  const above = amounts.contingency - minContingency(context.event.budget);
  const sources: [BudgetCategory, number][] =
    above > 0 && category !== 'contingency'
      ? [['contingency', above]]
      : takenFrom(context, category);
  const total = sources.reduce((sum, [, amount]) => sum + amount, 0);
  if (total === 0) {
    return {
      moves: [],
      words: `no spare money: the contingency is at ${FLOOR_WORDS} and no other line can spare any, so pay for ${what} only after the host agrees`,
    };
  }
  const moves: BudgetMove[] = [
    ...sources.map(([line, amount]) => ({
      category: line,
      from: amounts[line],
      to: amounts[line] - amount,
      note: `Spent on ${what}.`,
    })),
    { category, from: amounts[category], to: amounts[category] + total, note: `For ${what}.` },
  ];
  const names = sources.map(([line]) => CATEGORY_LABELS[line]).join(' and ');
  const words =
    sources[0]?.[0] === 'contingency'
      ? `spend up to ${formatInr(total)} of the contingency above ${FLOOR_WORDS} on ${what}`
      : `spend up to ${formatInr(total)} from ${names} on ${what}, as the contingency is at ${FLOOR_WORDS}`;
  return { moves, words };
}

/**
 * The budget after the moves: one line per moved category, a new line for a new category.
 * @example
 * movedBudget(plan.budget, moves); // the same lines with the moved amounts
 */
export function movedBudget(
  budget: readonly BudgetLine[],
  moves: readonly BudgetMove[],
): BudgetLine[] {
  const byCategory = new Map(moves.map((move) => [move.category, move]));
  const seen = new Set<BudgetCategory>();
  const kept = budget.flatMap((line) => {
    const move = byCategory.get(line.category);
    if (move === undefined) return [line];
    if (seen.has(line.category)) return [];
    seen.add(line.category);
    return [{ ...line, amount: move.to }];
  });
  const added = moves
    .filter((move) => !seen.has(move.category) && move.to > 0)
    .map((move) => ({
      category: move.category,
      amount: move.to,
      note: clipText(move.note, MAX_PLAN_TEXT_CHARS),
    }));
  return [...kept, ...added];
}

/**
 * Why a drill moved no money: the lines it needed are locked.
 * @example
 * heldBackWords([foodMove]); // 'No money moved: food is locked. …'
 */
export function heldBackWords(locked: readonly BudgetMove[]): string {
  const names = locked.map((move) => CATEGORY_LABELS[move.category]).join(' and ');
  return `No money moved: ${names} ${locked.length === 1 ? 'is' : 'are'} locked. Unlock ${locked.length === 1 ? 'it' : 'them'} to let the drill move money, or cover the cost another way.`;
}
