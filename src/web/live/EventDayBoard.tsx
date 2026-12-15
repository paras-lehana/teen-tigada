/**
 * The event-day dashboard for a plan: the clock, help when something happens, guest messages.
 *
 * Responsibility: name the event and its day (and say when it is the sample), and lay out the
 * event clock, "Something happened?", the plan's ID and the guest messages, with one polite live region for what
 * they announce; a guest's message the plan can act on goes into the box, and focus with it.
 * Boundary: composition; the plan and its edits are the planner session's, passed in by
 * pages/LivePage.tsx.
 */
import { type ReactElement, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import { indianDate } from '../../core/tools/plan-words.js';
import { LiveRegion } from '../components/LiveRegion.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { PlanIdBar } from '../plans/PlanIdBar.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { answerDay } from './day-help.js';
import { DayDrill } from './DayDrill.js';
import { EventClock } from './EventClock.js';
import { ReportsFeed } from './ReportsFeed.js';
import { type DayEdits, useDayHelp } from './use-day-help.js';

export interface EventDayBoardProps {
  readonly result: TrioResult;
  readonly edits: DayEdits;
}

export function EventDayBoard({ result, edits }: EventDayBoardProps): ReactElement {
  const [notice, setNotice] = useState('');
  const helpHeading = useRef<HTMLHeadingElement>(null);
  const help = useDayHelp(result, edits, setNotice);
  const { event, plan } = result;

  function act(words: string): void {
    help.ask(words);
    helpHeading.current?.focus();
  }

  return (
    <div className="live-board stack">
      <h1>Event-day dashboard</h1>
      <p className="lead">
        {EVENT_TYPE_LABELS[event.eventType]} on {indianDate(event.date)}, for{' '}
        {event.guests.toLocaleString('en-IN')} guests.
      </p>
      {result.sample === true ? (
        <p className="live-board__sample">
          This is a sample event, so try anything.{' '}
          <Link to={`/#${ELEMENT_IDS.planner}`}>Plan your own event</Link>
        </p>
      ) : null}
      <EventClock event={event} plan={plan} />
      <DayDrill help={help} edits={edits} onNotice={setNotice} headingRef={helpHeading} />
      <PlanIdBar headingLevel={2} onNotice={setNotice} />
      <ReportsFeed
        event={event}
        onNotice={setNotice}
        actsOn={(words) => answerDay(result, words, edits.locks).kind !== 'error'}
        onAct={act}
      />
      <LiveRegion message={notice} />
    </div>
  );
}
