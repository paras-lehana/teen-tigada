/**
 * What the dashboard answers to "what happened?": a Plan B, a change to the plan, or why neither.
 *
 * Responsibility: read the organiser's words once with both of core's readers and pick the one
 * that fits. Something going wrong (rain, a late speaker, drinks running out) is a Plan B drill;
 * a plain instruction about the programme ("extend the games to 8 pm", "guests want dinner at 9")
 * is that change, even when the same sentence says what went wrong; so is any other plan change
 * ("budget 2 lakh"). Boundary: pure; the engines are core's, use-day-help.ts holds the state.
 */
import { type DrillResult, matchDisruption, runDrill } from '../../core/tools/drills/drills.js';
import type { BudgetLocks } from '../../core/tools/edits/budget-edit.js';
import type { ChangeImpact, PlanChange } from '../../core/tools/what-if/what-if.js';
import type { EventPlan } from '../../core/schemas/index.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { WHAT_IF_UNCLEAR, whatIfOutcome } from '../toolkit/a/what-if-model.js';

export const DAY_NOT_READ =
  'I could not tell what happened. Say it another way, for example “speaker is 30 minutes late” or “extend the games to 8 PM”, or pick a quick choice.';

export type DayAnswer =
  | { readonly kind: 'drill'; readonly drill: DrillResult }
  /** `before` is the plan the change was worked out on, so the answer still reads once applied. */
  | { readonly kind: 'change'; readonly impact: ChangeImpact; readonly before: EventPlan }
  | { readonly kind: 'error'; readonly message: string };

/** The changes that name a time in the programme. */
const PROGRAMME_CHANGES: ReadonlySet<PlanChange['kind']> = new Set([
  'start',
  'move_block',
  'end_block',
]);

/**
 * The answer to the organiser's words, on the plan as it stands (locked lines stay put).
 * @example
 * answerDay(result, 'extend games time to 8pm from 7:30pm', new Set()).kind; // 'change'
 * answerDay(result, 'juice is running out', new Set()).kind; // 'drill'
 */
export function answerDay(result: TrioResult, words: string, locks: BudgetLocks): DayAnswer {
  if (words.trim() === '') return { kind: 'error', message: DAY_NOT_READ };
  const { event, plan, today } = result;
  const outcome = whatIfOutcome(result, words, locks);
  const disruption = matchDisruption(words);
  const change = outcome.kind === 'impact' ? outcome.impact.change : undefined;
  const parts = change?.kind === 'several' ? change.changes : change === undefined ? [] : [change];
  const instructed = parts.some((part) => PROGRAMME_CHANGES.has(part.kind));
  if (disruption !== undefined && !instructed) {
    return { kind: 'drill', drill: runDrill(event, plan, disruption, today, locks) };
  }
  if (outcome.kind === 'impact') return { kind: 'change', impact: outcome.impact, before: plan };
  const unread = outcome.message === WHAT_IF_UNCLEAR;
  return { kind: 'error', message: unread ? DAY_NOT_READ : outcome.message };
}
