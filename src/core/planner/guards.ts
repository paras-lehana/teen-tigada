/**
 * Code-side guards on the Mastermind's and the Workhorse's model answers.
 *
 * Responsibility: decide whether a model proposal may be shown. The Mastermind's steps must
 * cover all three plan areas with unique ids. A Workhorse first draft is rejected only when it is
 * structurally broken (a budget line twice); its arithmetic mistakes are left for the Devil's
 * Advocate to catch, which is the product's point. A Workhorse fix must pass the rules, or the
 * offline repair answers instead, so every fix round converges. Boundary: pure; a rejection is
 * an error value the job runner turns into the offline twin.
 */
import { appError } from '../errors.js';
import { err, ok, type Result } from '../result.js';
import {
  type EventDetails,
  type EventPlan,
  type MastermindOutput,
  PLAN_AREAS,
} from '../schemas/planner.js';
import { reviewPlan, verdictFor } from './checks.js';

function reject<T>(hint: string): Result<T> {
  return err(appError('UPSTREAM_FAILURE', undefined, hint));
}

/**
 * Accepts steps that cover the schedule, the budget and the checklist with unique ids.
 * @example
 * guardMastermind(mastermindOffline(event, today)).ok; // true
 */
export function guardMastermind(output: MastermindOutput): Result<MastermindOutput> {
  const areas = new Set(output.steps.map((s) => s.area));
  if (!PLAN_AREAS.every((area) => areas.has(area))) return reject('steps miss a plan area');
  const ids = new Set(output.steps.map((s) => s.id));
  if (ids.size !== output.steps.length) return reject('step ids repeat');
  return ok(output);
}

/**
 * Accepts any first draft whose budget names each line once; mistakes go to the review.
 * @example
 * guardWorkhorseDraft(workhorseOffline(event, today)).ok; // true
 */
export function guardWorkhorseDraft(plan: EventPlan): Result<EventPlan> {
  const categories = new Set(plan.budget.map((line) => line.category));
  if (categories.size !== plan.budget.length) return reject('a budget line repeats');
  return ok(plan);
}

/**
 * Accepts a fix only when it is well formed and no rule would send it back again.
 * @example
 * guardWorkhorseFix(repairPlan(event, plan, issues, today), event, today).ok; // true
 */
export function guardWorkhorseFix(
  plan: EventPlan,
  event: EventDetails,
  today: string,
): Result<EventPlan> {
  const draft = guardWorkhorseDraft(plan);
  if (!draft.ok) return draft;
  if (verdictFor(reviewPlan(event, plan, today)) === 'send_back') {
    return reject('the fix still breaks a rule the Workhorse owns');
  }
  return ok(plan);
}
