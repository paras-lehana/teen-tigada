/**
 * Editing the budget split by hand: set one line, lock the lines already paid for.
 *
 * Responsibility: set one line to an amount and let the other unlocked lines absorb the
 * difference in proportion to what they hold, in whole rupees, so the split still adds up to the
 * same total; fit a split to a new total the same way; never move a locked line. When the unlocked
 * lines cannot absorb a change, refuse it and say why. Boundary: pure arithmetic on budget lines;
 * applying an edit to a plan and judging it is plan-edit.ts's.
 */
import { formatInr } from '../../format.js';
import { CATEGORY_NOTES } from '../../planner/event-types.js';
import { BUDGET_LINE_NAMES } from '../../planner/line-names.js';
import { type Result, err, ok } from '../../result.js';
import {
  BUDGET_CATEGORIES,
  type BudgetCategory,
  type BudgetLine,
  MAX_BUDGET_INR,
} from '../../schemas/planner.js';

/** Lines the reader has locked: paid for or fixed, so no edit, what-if or drill moves them. */
export type BudgetLocks = ReadonlySet<BudgetCategory>;

/** One line whose amount an edit changed. */
export interface LineMove {
  readonly category: BudgetCategory;
  readonly from: number;
  readonly to: number;
}

const NO_LOCKS: BudgetLocks = new Set();

/** "Venue", "Food and drinks": the line's name as the plan shows it. */
export function lineLabel(category: BudgetCategory): string {
  return BUDGET_LINE_NAMES[category];
}

/**
 * Shares `amount` rupees across `weights` in proportion (equally when every weight is 0), in
 * whole rupees that add up exactly: the largest remainders get the leftover rupees.
 * @example
 * shareOut(10, [1, 1, 1]); // [4, 3, 3]
 */
export function shareOut(amount: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight) =>
    total === 0 ? amount / weights.length : (amount * weight) / total,
  );
  const floors = shares.map(Math.floor);
  let left = amount - floors.reduce((sum, part) => sum + part, 0);
  const order = shares
    .map((share, index) => ({ index, rest: share - Math.floor(share) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    floors[index] = (floors[index] ?? 0) + 1;
    left -= 1;
  }
  return floors;
}

function sumOf(lines: readonly BudgetLine[]): number {
  return lines.reduce((sum, line) => sum + line.amount, 0);
}

/**
 * Moves `delta` rupees into (positive) or out of (negative) the unlocked lines other than
 * `except`, in proportion to what each holds; err when they hold too little to give it.
 */
function absorb(
  lines: readonly BudgetLine[],
  delta: number,
  locks: BudgetLocks,
  except?: BudgetCategory,
): Result<BudgetLine[], string> {
  const open = lines.filter((line) => line.category !== except && !locks.has(line.category));
  const room = sumOf(open);
  if (delta < 0 && room + delta < 0) {
    const need = formatInr(-delta);
    return err(
      open.length === 0
        ? `Every other line is locked, so ${need} has nowhere to come from. Unlock a line or change the total.`
        : `That needs ${need} from the other unlocked lines, but they hold only ${formatInr(room)}. Unlock a line or change the total.`,
    );
  }
  if (open.length === 0 && delta !== 0) {
    return err(
      `Every other line is locked, so ${formatInr(delta)} has nowhere to go. Unlock a line first.`,
    );
  }
  const parts = shareOut(
    Math.abs(delta),
    open.map((line) => line.amount),
  );
  const sign = delta < 0 ? -1 : 1;
  const next = new Map(
    open.map((line, index) => [line.category, line.amount + sign * (parts[index] ?? 0)]),
  );
  return ok(lines.map((line) => ({ ...line, amount: next.get(line.category) ?? line.amount })));
}

/** The lines in the schema's order, with `category` added (note from the catalogue) if missing. */
function withLine(lines: readonly BudgetLine[], category: BudgetCategory): BudgetLine[] {
  if (lines.some((line) => line.category === category)) return [...lines];
  const added = [...lines, { category, amount: 0, note: CATEGORY_NOTES[category] }];
  return BUDGET_CATEGORIES.flatMap((name) => added.filter((line) => line.category === name));
}

/**
 * The split with `category` set to `amount` and the other unlocked lines absorbing the
 * difference, so the total stays the same.
 * @example
 * setLine(lines, 'venue', 4_000, new Set(['decor'])); // venue ₹4,000; the freed money spread over food, entertainment…
 */
export function setLine(
  lines: readonly BudgetLine[],
  category: BudgetCategory,
  amount: number,
  locks: BudgetLocks = NO_LOCKS,
): Result<BudgetLine[], string> {
  const label = lineLabel(category);
  if (locks.has(category)) return err(`${label} is locked. Unlock it to change it.`);
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_BUDGET_INR) {
    return err(
      `${label} must be a whole number of rupees from ₹0 to ${formatInr(MAX_BUDGET_INR)}.`,
    );
  }
  const all = withLine(lines, category);
  const current = all.find((line) => line.category === category)?.amount ?? 0;
  const set = all.map((line) => (line.category === category ? { ...line, amount } : line));
  return absorb(set, current - amount, locks, category);
}

/**
 * The split fitted to `total`, moving only unlocked lines in proportion.
 * @example
 * fitToTotal(lines, 2_00_000, new Set(['venue'])); // venue as it was, the rest scaled to fit
 */
export function fitToTotal(
  lines: readonly BudgetLine[],
  total: number,
  locks: BudgetLocks = NO_LOCKS,
): Result<BudgetLine[], string> {
  return absorb(lines, total - sumOf(lines), locks);
}

/**
 * The lines whose amounts differ between two splits, in the schema's order.
 * @example
 * lineMoves(before, after); // [{ category: 'venue', from: 212570, to: 4000 }, …]
 */
export function lineMoves(before: readonly BudgetLine[], after: readonly BudgetLine[]): LineMove[] {
  const was = new Map(before.map((line) => [line.category, line.amount]));
  const now = new Map(after.map((line) => [line.category, line.amount]));
  return BUDGET_CATEGORIES.flatMap((category) => {
    const from = was.get(category) ?? 0;
    const to = now.get(category) ?? 0;
    return from === to ? [] : [{ category, from, to }];
  });
}

/**
 * "Venue: ₹2,12,570 → ₹4,000" for each move.
 * @example
 * moveWords({ category: 'decor', from: 18000, to: 14500 }); // 'Decor: ₹18,000 → ₹14,500'
 */
export function moveWords(move: LineMove): string {
  return `${lineLabel(move.category)}: ${formatInr(move.from)} → ${formatInr(move.to)}`;
}
