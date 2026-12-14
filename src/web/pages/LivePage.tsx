/**
 * The event-day dashboard page (/live), reached from the guest QR section of the Event kit.
 *
 * Responsibility: show the dashboard for the plan on this page (the planner session), or, when
 * there is none yet, say so and link to the planner. Boundary: the session holds the plan and its
 * edits for the open tab only, so a reload starts from the planner again; the dashboard itself
 * is src/web/live/EventDayBoard.tsx.
 */
import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { usePageTitle } from '../lib/use-page-title.js';
import { EventDayBoard } from '../live/EventDayBoard.js';
import { usePlannerSession } from '../planner/planner-session.js';

export function LivePage(): ReactElement {
  usePageTitle('Event-day dashboard', '/live');
  const { state, applyEdit, undo, canUndo, lastEdit, locks } = usePlannerSession();
  if (state.result === undefined) {
    return (
      <div className="stack reading">
        <h1>Event-day dashboard</h1>
        <p>
          There is no plan on this page yet. Plan your event first; this dashboard then follows its
          clock, gives a Plan B when something goes wrong and shows what guests report.
        </p>
        <p>
          <Link className="button button--primary" to={`/#${ELEMENT_IDS.planner}`}>
            Plan my event
          </Link>
        </p>
      </div>
    );
  }
  return (
    <EventDayBoard result={state.result} edits={{ applyEdit, undo, canUndo, lastEdit, locks }} />
  );
}
