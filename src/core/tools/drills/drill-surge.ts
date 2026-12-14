/**
 * The guest-surge Plan B drill: more people turn up than planned.
 *
 * Responsibility: re-check the food floor per guest for the new head count and move just enough
 * money into food to meet it, line by line: contingency above its 5% floor first, then decor,
 * printing and gifts, entertainment, and only then the rest of contingency. Say plainly when even
 * that cannot close the gap (only a bigger budget can), plus the cascade, a three-step recovery
 * and three short messages. Boundary: pure; drills.ts re-checks the new plan for the new count.
 */
import { countOf, formatInr } from '../../format.js';
import { CATEGORY_LABELS } from '../../planner/event-types.js';
import { foodFloorTotal, minContingency } from '../../planner/plan-math.js';
import { type BudgetCategory, MAX_GUESTS } from '../../schemas/planner.js';
import { type BudgetMove, type DrillCase, type DrillContext, blockAt } from './drill-context.js';

/** Where a guest surge takes money for food, in order, and what each line keeps. */
const SURGE_SOURCES: readonly (readonly [BudgetCategory, 'reserve' | 'all'])[] = [
  ['contingency', 'reserve'],
  ['decor', 'all'],
  ['printing_gifts', 'all'],
  ['entertainment', 'all'],
  ['contingency', 'all'],
];

/** Money into food to meet `need`, taken line by line from SURGE_SOURCES. */
function surgeMoves(context: DrillContext, need: number): BudgetMove[] {
  const reserve = minContingency(context.event.budget);
  const taken = new Map<BudgetCategory, number>();
  let left = need;
  for (const [category, keep] of SURGE_SOURCES) {
    const already = taken.get(category) ?? 0;
    const room = context.amounts[category] - already - (keep === 'reserve' ? reserve : 0);
    const take = Math.max(0, Math.min(left, room));
    taken.set(category, already + take);
    left -= take;
  }
  const moved = need - left;
  if (moved === 0) return [];
  const food: BudgetMove = {
    category: 'food',
    from: context.amounts.food,
    to: context.amounts.food + moved,
    note: 'More plates for the extra guests.',
  };
  const sources = [...taken].filter(([, amount]) => amount > 0);
  return [
    food,
    ...sources.map(([category, amount]) => ({
      category,
      from: context.amounts[category],
      to: context.amounts[category] - amount,
      note: 'Moved to food for the extra guests.',
    })),
  ];
}

const BIGGER_BUDGET = 'only a bigger budget closes the gap';

function surgeMoneyStep(moves: readonly BudgetMove[], need: number): string {
  const [food, ...sources] = moves;
  if (need === 0) return 'Food already covers the new floor, so no money needs to move.';
  if (food === undefined) {
    return `Food is ${formatInr(need)} short and no line can spare it: ${BIGGER_BUDGET}.`;
  }
  const moved = food.to - food.from;
  const names = sources.map((move) => CATEGORY_LABELS[move.category]).join(', ');
  const short = need - moved;
  const rest = short > 0 ? `; food is still ${formatInr(short)} short, so ${BIGGER_BUDGET}` : '';
  return `Move ${formatInr(moved)} into food from ${names}${rest}.`;
}

/**
 * More guests turn up than planned: the food floor is re-checked and money moved to meet it.
 * @example
 * guestSurge(context).guests; // the planned guests plus the extra ones
 */
export function guestSurge(context: DrillContext): DrillCase {
  const planned = context.event.guests;
  const guests = Math.min(MAX_GUESTS, planned + context.extraGuests);
  const added = guests - planned;
  const floor = foodFloorTotal({ ...context.event, guests });
  const need = Math.max(0, floor - context.amounts.food);
  const moves = surgeMoves(context, need);
  const first = blockAt(context.spans, 0);
  return {
    title: `Plan B: ${countOf(added, 'extra guest')} turn up`,
    cascade: [
      `${countOf(added, 'extra guest')}: ${guests} in all instead of ${planned}.`,
      `The food floor rises from ${formatInr(foodFloorTotal(context.event))} to ${formatInr(floor)}; food has ${formatInr(context.amounts.food)}.`,
      `Seats, plates and water run short, and the queue at "${first.title}" grows.`,
      "Check the venue's safe capacity before letting more people in.",
    ],
    recovery: [
      `Tell the caterer now: ${guests} plates instead of ${planned}.`,
      surgeMoneyStep(moves, need),
      'Open a second registration line and add chairs; stop entry if the hall reaches its safe limit.',
    ],
    spans: context.spans,
    moves,
    guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: about ${countOf(added, 'extra guest')}. Open a second registration line, add chairs and keep water going.`,
      },
      {
        to: 'Caterer',
        text: `We now expect ${guests} guests instead of ${planned}. Please add ${added} plates and tell us the extra cost.`,
      },
      {
        to: 'Guests',
        text: 'Welcome! More of you came than we planned, so please bear with us at registration and at the food counter.',
      },
    ],
  };
}
