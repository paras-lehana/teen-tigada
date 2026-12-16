/**
 * What if, as the tab needs it: the outcome of one typed change and the example sentences.
 *
 * Responsibility: read and apply one sentence with core's what-if report (with this event, so "50
 * more guests" works), with the season's checks and what the plan cannot hold ("Not changed: the
 * menu") as notes; an empty, unclear or refused change becomes one plain message for the field.
 * The examples are built from this plan so each one changes something: more guests, a smaller
 * budget, a meal moved, another start time, the other side of indoors. Boundary: pure; the engine
 * is core's (what-if.ts, what-if-report.ts), the words of a refusal are its own; the weather is
 * India's monthly averages, as on every device.
 */
import { clockOf, minutesOfDay } from '../../../core/dates.js';
import { eventStart } from '../../../core/planner/plan-math.js';
import { clockWords, findBlock } from '../../../core/tools/plan-words.js';
import type { ChangeImpact } from '../../../core/tools/what-if/what-if.js';
import {
  emptyReport,
  whatIfNotes,
  whatIfReply,
  whatIfReport,
} from '../../../core/tools/what-if/what-if-report.js';
import type { BudgetLocks } from '../../../core/tools/edits/budget-edit.js';
import type { TrioResult } from '../../planner/orchestrate.js';

/** The outcome, with the season's checks and "Not changed" lines as notes (often none). */
export type WhatIfOutcome =
  | { readonly kind: 'error'; readonly message: string; readonly notes: readonly string[] }
  | { readonly kind: 'impact'; readonly impact: ChangeImpact; readonly notes: readonly string[] };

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
  if (sentence.trim() === '') return { kind: 'error', message: WHAT_IF_EMPTY, notes: [] };
  const { event, plan, today } = result;
  const report = whatIfReport({ said: sentence, event, plan, today, locks });
  const notes = whatIfNotes(report);
  if (emptyReport(report)) return { kind: 'error', message: WHAT_IF_UNCLEAR, notes };
  const { impact } = report;
  if (impact?.applied === true) return { kind: 'impact', impact, notes };
  return { kind: 'error', message: impact?.lines[0] ?? whatIfReply(report), notes };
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
  const starts = result.plan.schedule[0]?.start ?? eventStart(event);
  const start = starts === EVENING_START ? 'start at 4 PM' : 'start at 6 PM';
  const venue = event.venue === 'outdoor' ? 'make it indoors' : 'make it outdoor';
  const decor = result.plan.budget.some((line) => line.category === 'decor' && line.amount > 0);
  const line = decor ? ['cut décor by 20%'] : [];
  return ['50 more guests', 'cut the budget by 20%', ...line, ...mealExample(result), start, venue];
}
