/**
 * What if, as the tab needs it: the outcome of one typed change and the example sentences.
 *
 * Responsibility: read one sentence with core's parseChange (with this event, so "50 more guests"
 * works) and apply it with applyChange; an empty, unclear or refused change becomes one plain
 * message for the field. The examples are built from this plan so each one changes something:
 * more guests, a smaller budget, a meal moved, another start time, the other side of indoors.
 * Boundary: pure; the engine is core's what-if.ts, the words of a refusal are its own.
 */
import { clockOf, minutesOfDay } from '../../../core/dates.js';
import { clockWords, findBlock } from '../../../core/tools/plan-words.js';
import {
  type ChangeImpact,
  applyChange,
  parseChange,
} from '../../../core/tools/what-if/what-if.js';
import type { BudgetLocks } from '../../../core/tools/edits/budget-edit.js';
import type { TrioResult } from '../../planner/orchestrate.js';

export type WhatIfOutcome =
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'impact'; readonly impact: ChangeImpact };

export const WHAT_IF_EMPTY = 'Type one change first, such as “make it 300 guests”.';
export const WHAT_IF_UNCLEAR =
  'I could not read that as one change. Try “budget 2 lakh”, “venue costs 40,000”, “cut décor by 20%”, “extend dinner to 9 PM”, “start at 6 PM” or “make it outdoor”.';

/** Meals a person would move, most likely first ("tea" is left out: it is often part of a title). */
const MOVABLE_MEALS = ['lunch', 'dinner', 'snacks', 'breakfast'] as const;
/** The meal example moves the meal half an hour later. */
const MEAL_SHIFT_MINUTES = 30;
/** The start example asks for 6 PM, or 4 PM when the event already starts at 6. */
const EVENING_START = '18:00';

/**
 * What one typed change does to the plan, or why it does nothing.
 * @example
 * whatIfOutcome(result, 'make it 300 guests').kind; // 'impact'
 * whatIfOutcome(result, 'purple elephants').kind; // 'error'
 */
export function whatIfOutcome(
  result: TrioResult,
  sentence: string,
  locks: BudgetLocks = new Set(),
): WhatIfOutcome {
  if (sentence.trim() === '') return { kind: 'error', message: WHAT_IF_EMPTY };
  const change = parseChange(sentence, result.today, result.event, result.plan);
  if (change === undefined) return { kind: 'error', message: WHAT_IF_UNCLEAR };
  const impact = applyChange(result.event, result.plan, change, result.today, locks);
  if (impact.applied) return { kind: 'impact', impact };
  return { kind: 'error', message: impact.lines[0] ?? WHAT_IF_UNCLEAR };
}

/** "move lunch to 1:30 PM" for the plan's first proper meal; nothing when it has none. */
function mealExample(result: TrioResult): string[] {
  const { schedule } = result.plan;
  const meal = MOVABLE_MEALS.find((word) =>
    schedule.some((item) => item.title.toLowerCase().includes(word)),
  );
  const block = meal === undefined ? undefined : schedule[findBlock(schedule, meal)];
  if (meal === undefined || block === undefined) return [];
  const later = clockOf(minutesOfDay(block.start) + MEAL_SHIFT_MINUTES);
  return [`move ${meal} to ${clockWords(later)}`];
}

/**
 * Four or five example changes that each move something in this plan.
 * @example
 * whatIfExamples(result); // ['50 more guests', 'cut the budget by 20%', 'move lunch to 1:30 PM', …]
 */
export function whatIfExamples(result: TrioResult): string[] {
  const { event } = result;
  const start = event.startTime === EVENING_START ? 'start at 4 PM' : 'start at 6 PM';
  const venue = event.venue === 'outdoor' ? 'make it indoors' : 'make it outdoor';
  const decor = result.plan.budget.some((line) => line.category === 'decor' && line.amount > 0);
  const line = decor ? ['cut décor by 20%'] : [];
  return ['50 more guests', 'cut the budget by 20%', ...line, ...mealExample(result), start, venue];
}
