/**
 * The event-day dashboard page (/live), linked from the header and the plan menu.
 *
 * Responsibility: show the dashboard, beside the plan menu, for the plan on this page (the
 * planner session); with none yet, open the device's last plan, a sample event or a plan by its
 * ID, or link to the planner. Boundary: the session holds the plan and its edits; the dashboard itself
 * is src/web/live/EventDayBoard.tsx.
 */
import { type ReactElement, useState } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import { Button } from '../components/Button.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { indiaToday } from '../lib/india-time.js';
import { usePageTitle } from '../lib/use-page-title.js';
import { EventDayBoard } from '../live/EventDayBoard.js';
import { sampleDay } from '../planner/sample-day.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { usePlannerSession } from '../planner/planner-session.js';
import { savedPlan } from '../planner/saved-plan.js';
import { OpenPlanBox } from '../plans/OpenPlanBox.js';
import { Workspace } from '../workspace/Workspace.js';

/** The page before there is a plan: four ways to one. */
function NoPlanYet({ onOpen }: { readonly onOpen: (plan: TrioResult) => void }): ReactElement {
  const [choices] = useState(() => {
    const today = indiaToday();
    return { saved: savedPlan(today), sample: sampleDay(today) };
  });
  const { saved, sample } = choices;
  return (
    <div className="stack reading">
      <h1>Event-day dashboard</h1>
      <p className="lead">
        On the day, this page follows your plan’s clock, gives a Plan B when something goes wrong,
        changes the programme when you ask, and shows what guests send from the venue’s QR.
      </p>
      <p>There is no plan on this page yet. Open one:</p>
      <div className="button-row">
        {saved === undefined ? null : (
          <Button variant="primary" onClick={() => onOpen(saved)}>
            Open my last plan: {EVENT_TYPE_LABELS[saved.event.eventType]}
          </Button>
        )}
        {sample === undefined ? null : (
          <Button
            variant={saved === undefined ? 'primary' : 'secondary'}
            onClick={() => onOpen(sample)}
          >
            Try it with a sample party
          </Button>
        )}
        <Link className="button button--secondary" to={`/#${ELEMENT_IDS.planner}`}>
          Plan my event
        </Link>
      </div>
      <OpenPlanBox />
    </div>
  );
}

export function LivePage(): ReactElement {
  usePageTitle('Event-day dashboard', '/live');
  const { state, open, applyEdit, undo, canUndo, lastEdit, locks } = usePlannerSession();
  if (state.result === undefined) return <NoPlanYet onOpen={open} />;
  return (
    <Workspace page="live">
      <EventDayBoard result={state.result} edits={{ applyEdit, undo, canUndo, lastEdit, locks }} />
    </Workspace>
  );
}
