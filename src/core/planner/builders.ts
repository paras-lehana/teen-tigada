/**
 * Plan builders shared by the offline Workhorse and the repair step.
 *
 * Responsibility: a budget split that always meets the rules (exact total, food floor, 5%
 * contingency) for any weights, budget lines with notes, and checklist helpers that pull late
 * tasks into the days left, give every funded budget line a task and keep the list within the
 * contract's cap. Boundary: pure; these build plan parts, the checks decide if a plan is right.
 */
import { formatInr } from '../format.js';
import {
  BUDGET_CATEGORIES,
  type BudgetCategory,
  type BudgetLine,
  type ChecklistItem,
  type EventDetails,
  MAX_CHECKLIST_ITEMS,
  MAX_PLAN_TEXT_CHARS,
} from '../schemas/planner.js';
import { clipText } from '../text.js';
import { type BudgetWeights, CATEGORY_LABELS, CATEGORY_NOTES } from './event-types.js';
import { foodFloorTotal, minContingency, splitByWeights } from './plan-math.js';

type Amounts = Record<BudgetCategory, number>;

/** A task added for an uncovered budget line is due within this many days (or today if sooner). */
const COVER_TASK_DAYS_BEFORE = 3;
/** Who owns a task the planner adds itself: the person organising the event. */
export const DEFAULT_OWNER = 'Host';

/**
 * The budget split by `weights`, adjusted so food reaches its floor and contingency keeps 5%
 * whenever the budget allows; what is left after those two goes to the other lines by weight.
 * The parts always add up to the budget exactly.
 * @example
 * balanceBudget(event, EVENT_PROFILES[event.eventType].weights); // sums to event.budget
 */
export function balanceBudget(
  event: Pick<EventDetails, 'eventType' | 'guests' | 'budget'>,
  weights: BudgetWeights,
): Amounts {
  const plain = splitByWeights(event.budget, weights);
  const reserve = minContingency(event.budget);
  const floor = foodFloorTotal(event);
  if (plain.food >= floor && plain.contingency >= reserve) return plain;
  const food = Math.min(Math.max(plain.food, floor), event.budget - reserve);
  const contingency = Math.min(Math.max(plain.contingency, reserve), event.budget - food);
  const others = splitByWeights(event.budget - food - contingency, {
    ...weights,
    food: 0,
    contingency: 0,
  });
  return { ...others, food, contingency: contingency + others.contingency };
}

/**
 * Budget lines for every category with money, in the contract's order. A note the plan already
 * had is kept; otherwise the usual note, with food's share per guest.
 * @example
 * budgetLines(amounts, 40, {}); // [{ category: 'venue', amount: …, note: 'Hall or ground hire…' }, …]
 */
export function budgetLines(
  amounts: Readonly<Amounts>,
  guests: number,
  notes: Partial<Record<BudgetCategory, string>>,
): BudgetLine[] {
  return BUDGET_CATEGORIES.filter((category) => amounts[category] > 0).map((category) => {
    const usual =
      category === 'food'
        ? `${CATEGORY_NOTES.food} About ${formatInr(amounts.food / guests)} a guest.`
        : CATEGORY_NOTES[category];
    const note = clipText(notes[category] ?? usual, MAX_PLAN_TEXT_CHARS);
    return { category, amount: amounts[category], note };
  });
}

/**
 * Tasks with no due date earlier than today: anything later than the days left is due today.
 * @example
 * clampTasks([{ task: 'Book hall', category: 'venue', daysBefore: 30, owner: 'Host' }], 5)[0].daysBefore; // 5
 */
export function clampTasks(items: readonly ChecklistItem[], daysLeft: number): ChecklistItem[] {
  return items.map((item) => ({ ...item, daysBefore: Math.min(item.daysBefore, daysLeft) }));
}

/**
 * Adds one task for every budget line that has money but no task, so nobody forgets to spend it.
 * @example
 * coverFunded([], { ...amounts, decor: 500 }, 10); // includes a decor task
 */
export function coverFunded(
  items: readonly ChecklistItem[],
  amounts: Readonly<Amounts>,
  daysLeft: number,
): ChecklistItem[] {
  const covered = new Set(items.map((item) => item.category));
  const added = BUDGET_CATEGORIES.filter((c) => amounts[c] > 0 && !covered.has(c)).map(
    (category): ChecklistItem => ({
      task: clipText(
        `Book and pay for the ${CATEGORY_LABELS[category]}: ${CATEGORY_NOTES[category]}`,
        MAX_PLAN_TEXT_CHARS,
      ),
      category,
      daysBefore: Math.min(COVER_TASK_DAYS_BEFORE, daysLeft),
      owner: DEFAULT_OWNER,
    }),
  );
  return [...items, ...added];
}

/**
 * The checklist within the contract's cap, earliest-due first. When it is too long, the first
 * task of each budget line is kept before any second one, so no funded line loses its only task.
 * @example
 * fitChecklist(tasks).length <= MAX_CHECKLIST_ITEMS; // true
 */
export function fitChecklist(items: readonly ChecklistItem[]): ChecklistItem[] {
  let kept: readonly ChecklistItem[] = items;
  if (items.length > MAX_CHECKLIST_ITEMS) {
    const firsts = new Set(
      BUDGET_CATEGORIES.flatMap(
        (category) => items.find((item) => item.category === category) ?? [],
      ),
    );
    const rest = items.filter((item) => !firsts.has(item));
    const room = MAX_CHECKLIST_ITEMS - firsts.size;
    const chosen = new Set([...firsts, ...rest.slice(0, room)]);
    kept = items.filter((item) => chosen.has(item));
  }
  return [...kept].sort((a, b) => b.daysBefore - a.daysBefore);
}
