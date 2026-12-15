/**
 * A saved plan as the page's plan.
 *
 * Responsibility: turn what the server kept into the result the planner shows, checked again for
 * today, with the reference that keeps its edits under the same ID. Boundary: pure.
 */
import type { SavedPlan } from '../../core/plans/plan-contracts.js';
import { reviewEdited } from '../../core/tools/edits/plan-edit.js';
import type { TrioResult } from '../planner/orchestrate.js';

/**
 * The page's result for a saved plan.
 * @example
 * open(resultOfSaved(saved, indiaToday()));
 */
export function resultOfSaved({ id, rev, shared }: SavedPlan, today: string): TrioResult {
  const { event, plan, review, locks } = shared;
  return {
    event,
    plan,
    review: reviewEdited(event, plan, review, today),
    today,
    saved: { id, rev, locks },
  };
}
