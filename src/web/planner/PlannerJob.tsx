/**
 * The planner as one block for the home page: the form, the team room and the finished plan.
 *
 * Responsibility: wire the form to the run, put the form beside the team room (stacked on a
 * phone) with the plan, its toolkit and the plan menu below once it exists, offer the device's
 * last plan while there is none and a box for a plan ID, and own the page's one polite live
 * region (which agent is working, "Your plan is ready.", a sample filling the form, or what Copy
 * or a toolkit tool did).
 * The toolkit's code loads only once a run starts (a first visit never needs it) and shows a
 * small loading line below the plan if the plan arrives first.
 * Boundary: composition only; the run and the typed values live in planner-session.tsx (above
 * the routes, so they outlast this page), markup in the parts.
 */
import { type ReactElement, Suspense, lazy, useEffect, useState } from 'react';
import type { EventDetails } from '../../core/schemas/index.js';
import { Card } from '../components/Card.js';
import { LiveRegion } from '../components/LiveRegion.js';
import { LoadingState } from '../components/LoadingState.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { useHydrated } from '../lib/use-hydrated.js';
import { EventForm } from './form/EventForm.js';
import type { Sample } from './form/samples.js';
import { AGENTS, SUBMIT_LABEL } from './labels.js';
import { PlanView } from './plan/PlanView.js';
import { usePlannerSession } from './planner-session.js';
import { TeamRoom } from './team/TeamRoom.js';
import type { TrioState } from './use-trio.js';
import { SavedPlanOffer } from './SavedPlanOffer.js';
import { OpenPlanBox } from '../plans/OpenPlanBox.js';
import { Workspace } from '../workspace/Workspace.js';
import { tourTarget } from '../tour/tour-targets.js';

/** The eight tools under a finished plan. */
function loadToolkit() {
  return import('../toolkit/Toolkit.js');
}

// Efficiency: the tools are the biggest part of the app and need a plan, so they stay out of the
// first download; fetching starts with the run, so they are usually there when the plan arrives.
const Toolkit = lazy(async () => ({ default: (await loadToolkit()).Toolkit }));

/** What the live region says when no note (a sample, an action's outcome) is showing. */
function statusWords(state: TrioState): string {
  if (state.status === 'running' && state.active !== null) return AGENTS[state.active].busy;
  return state.status === 'done' ? 'Your plan is ready.' : '';
}

export function PlannerJob(): ReactElement {
  const { state, run, retry, open, values, setValues } = usePlannerSession();
  const hydrated = useHydrated();
  const [note, setNote] = useState('');

  useEffect(() => {
    // A failed fetch here only means the tools load when the plan shows them instead.
    if (state.status === 'running') loadToolkit().catch(() => undefined);
  }, [state.status]);

  function submit(event: EventDetails): void {
    setNote('');
    run(event);
  }

  function sampleFilled(sample: Sample): void {
    setNote(`Sample “${sample.label}” filled in. Press ${SUBMIT_LABEL} to run it.`);
  }

  return (
    <div className="planner-job">
      <div className="plan-doors no-print">
        {hydrated && state.status === 'idle' ? <SavedPlanOffer onOpen={open} /> : null}
        <OpenPlanBox />
      </div>
      <div className="planner" id={ELEMENT_IDS.planner}>
        <div className="planner__form no-print" {...tourTarget('form')}>
          <Card title="Your event">
            <EventForm
              busy={state.status === 'running'}
              values={values}
              onValuesChange={setValues}
              onSubmit={submit}
              onSample={sampleFilled}
            />
          </Card>
        </div>
        <div className="planner__team no-print" {...tourTarget('team')}>
          <TeamRoom state={state} onRetry={retry} />
        </div>
        {state.result === undefined ? null : (
          <div className="planner__plan">
            <Workspace page="plan">
              <PlanView result={state.result} onNotice={setNote} />
              <Suspense fallback={<LoadingState label="Loading the tools for this plan…" />}>
                <Toolkit result={state.result} turns={state.turns} onNotice={setNote} />
              </Suspense>
            </Workspace>
          </div>
        )}
        <LiveRegion message={note === '' ? statusWords(state) : note} />
      </div>
    </div>
  );
}
