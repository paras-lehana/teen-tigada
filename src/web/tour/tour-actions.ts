/**
 * What a tour step does to the page: fill a sample, press "Plan my event", open a toolkit tab.
 *
 * Responsibility: drive the real app the way a visitor would, through the same paths the samples
 * and the assistant use (the planner session's values, the form's own submit, the toolkit's open
 * event), so the tour shows the live product rather than a recording. A plan already on the page
 * is never overwritten. Boundary: DOM and planner-session effects only; the steps are
 * tour-steps.ts and when they run is TourLayer.tsx's.
 */
import { openToolkitTab, submitPlanner } from '../assistant/page-actions.js';
import { indiaToday } from '../lib/india-time.js';
import type { FormValues } from '../planner/form/form-model.js';
import { buildSamples } from '../planner/form/samples.js';
import type { TrioState } from '../planner/use-trio.js';
import type { TourAction } from './tour-steps.js';

export interface TourActionDeps {
  readonly setValues: (values: FormValues) => void;
  readonly status: TrioState['status'];
  readonly hasPlan: boolean;
}

/** The sample the tour plans: the first one, the college fest, dated from today in India. */
export function tourSample(today: string = indiaToday()): FormValues | undefined {
  return buildSamples(today)[0]?.values;
}

/**
 * Carries out one step's action; a fill or a run is skipped while a plan is on the page or the
 * agents are working, so the tour never replaces someone's plan or starts a second run.
 * @example
 * runTourAction({ kind: 'open_tool', tool: 'drill' }, deps); // the Plan B drill tab opens
 */
export function runTourAction(action: TourAction, deps: TourActionDeps): void {
  const free = !deps.hasPlan && deps.status !== 'running';
  switch (action.kind) {
    case 'fill_sample': {
      const sample = tourSample();
      if (free && sample !== undefined) deps.setValues(sample);
      return;
    }
    case 'run_plan':
      if (free) submitPlanner();
      return;
    case 'open_tool':
      openToolkitTab(action.tool);
      return;
  }
}
