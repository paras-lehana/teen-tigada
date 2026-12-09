/**
 * The planner as one block for the home page: the form, the team room and the finished plan.
 *
 * Responsibility: wire the form to the run, put the form beside the team room (stacked on a
 * phone) with the plan below once it exists, and own the page's one polite live region (which
 * agent is working, "Your plan is ready.", a sample filling the form, or what Copy did).
 * Boundary: composition only; state lives in use-trio.ts, markup in the parts.
 */
import { type ReactElement, useState } from 'react';
import type { EventDetails } from '../../core/schemas/index.js';
import { Card } from '../components/Card.js';
import { LiveRegion } from '../components/LiveRegion.js';
import { EventForm } from './form/EventForm.js';
import { AGENTS } from './labels.js';
import { PlanView } from './plan/PlanView.js';
import type { Sample } from './form/samples.js';
import { TeamRoom } from './team/TeamRoom.js';
import { type TrioState, useTrio } from './use-trio.js';

/** What the live region says when no note (a sample, an action's outcome) is showing. */
function statusWords(state: TrioState): string {
  if (state.status === 'running' && state.active !== null) return AGENTS[state.active].busy;
  return state.status === 'done' ? 'Your plan is ready.' : '';
}

export function PlannerJob(): ReactElement {
  const { state, run, retry } = useTrio();
  const [note, setNote] = useState('');

  function submit(event: EventDetails): void {
    setNote('');
    run(event);
  }

  function sampleFilled(sample: Sample): void {
    setNote(`Sample “${sample.label}” filled in. Press Plan my event to run it.`);
  }

  return (
    <div className="planner">
      <div className="planner__form no-print">
        <Card title="Your event">
          <EventForm busy={state.status === 'running'} onSubmit={submit} onSample={sampleFilled} />
        </Card>
      </div>
      <div className="planner__team no-print">
        <TeamRoom state={state} onRetry={retry} />
      </div>
      {state.result === undefined ? null : (
        <div className="planner__plan">
          <PlanView result={state.result} onNotice={setNote} />
        </div>
      )}
      <LiveRegion message={note === '' ? statusWords(state) : note} />
    </div>
  );
}
