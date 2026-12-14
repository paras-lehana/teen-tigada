/**
 * The event-day dashboard for a plan: the clock, Plan B when something happens, guest reports.
 *
 * Responsibility: name the event and its day, point to Tigada (the chat at the bottom right)
 * for other changes, and lay out the event clock, "Something happened?" and the guest reports,
 * with one polite live region for what they announce. Boundary: composition; the plan and its
 * edits are the planner session's, passed in by pages/LivePage.tsx.
 */
import { type ReactElement, useState } from 'react';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import { indianDate } from '../../core/tools/plan-words.js';
import { LiveRegion } from '../components/LiveRegion.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { DayDrill, type DayDrillEdits } from './DayDrill.js';
import { EventClock } from './EventClock.js';
import { ReportsFeed } from './ReportsFeed.js';

export interface EventDayBoardProps {
  readonly result: TrioResult;
  readonly edits: DayDrillEdits;
}

export function EventDayBoard({ result, edits }: EventDayBoardProps): ReactElement {
  const [notice, setNotice] = useState('');
  const { event, plan } = result;
  return (
    <div className="live-board stack">
      <h1>Event-day dashboard</h1>
      <p className="lead">
        {EVENT_TYPE_LABELS[event.eventType]} on {indianDate(event.date)}, for{' '}
        {event.guests.toLocaleString('en-IN')} guests.
      </p>
      <p>
        Tigada, the chat at the bottom right, can also change the plan: tell it “move lunch to 2 PM”
        or “50 more guests are coming”.
      </p>
      <EventClock event={event} plan={plan} />
      <DayDrill result={result} edits={edits} onNotice={setNotice} />
      <ReportsFeed event={event} onNotice={setNotice} />
      <LiveRegion message={notice} />
    </div>
  );
}
