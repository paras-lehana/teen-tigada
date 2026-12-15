/**
 * The sample event the dashboard opens with, so anyone can try event day without planning first.
 *
 * Responsibility: the form's birthday party sample, planned by core's offline Workhorse and
 * checked by the rules on this device (no AI call, no waiting), marked as a sample. Boundary:
 * pure; the planner session holds it like any other plan.
 */
import { workhorseOffline } from '../../core/planner/offline.js';
import { reviewPlan, verdictFor } from '../../core/planner/checks.js';
import { validateForm } from './form/form-model.js';
import { buildSamples } from './form/samples.js';
import type { TrioResult } from './orchestrate.js';

/**
 * A planned and checked sample party dated from `today`; undefined only if the sample itself
 * broke the form's rules.
 * @example
 * sampleDay('2026-12-15')?.event.eventType; // 'birthday_party'
 */
export function sampleDay(today: string): TrioResult | undefined {
  const party = buildSamples(today).find(({ values }) => values.eventType === 'birthday_party');
  const checked = party === undefined ? undefined : validateForm(party.values, today);
  if (checked?.ok !== true) return undefined;
  const { event } = checked;
  const plan = workhorseOffline(event, today);
  const issues = reviewPlan(event, plan, today);
  return { event, plan, review: { verdict: verdictFor(issues), issues }, today, sample: true };
}
