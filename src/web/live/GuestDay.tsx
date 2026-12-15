/**
 * A guest's view of the event day: what it is, what is on now and next, the plan, the chat and
 * the problem report.
 *
 * Responsibility: the event's name (or kind), date, place and start; "Now" and "Next" by India's
 * clock, refreshed every half minute and announced politely when they change; on another day,
 * when the event is (or was) and the day's plan; then the guest chat and "Tell the organisers".
 * Boundary: composition; the clock's reading is core's live-clock.ts, the facts are the link's.
 */
import { type ReactElement, useId, useMemo } from 'react';
import type { GuestFacts } from '../../core/live/guest-facts.js';
import { liveMoment, momentLines } from '../../core/live/live-clock.js';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import { clockWords, indianDate } from '../../core/tools/plan-words.js';
import { usePageTitle } from '../lib/use-page-title.js';
import { GuestChat } from './GuestChat.js';
import { GuestReport } from './GuestReport.js';
import { LiveSchedule } from './LiveSchedule.js';
import { useIndiaClock } from './use-india-clock.js';

export interface GuestDayProps {
  readonly facts: GuestFacts;
  /** The live event's id; without it, problems cannot be sent to the organisers. */
  readonly guestId: string | undefined;
}

const PLAN_LABEL = 'The day’s plan';

export function GuestDay({ facts, guestId }: GuestDayProps): ReactElement {
  const nowId = useId();
  const planId = useId();
  const { date: today, clock } = useIndiaClock();
  const moment = useMemo(
    () => liveMoment(facts.schedule, facts.date, today, clock),
    [facts, today, clock],
  );
  const lines = momentLines(facts.schedule, moment, facts.date);
  const kind = EVENT_TYPE_LABELS[facts.kind];
  const title = facts.name ?? kind;
  const onTheDay = moment.day === 'today';
  usePageTitle(`${title} · event day`);

  return (
    <div className="guest-day stack">
      <div className="guest-day__head">
        <p className="guest-day__kicker">
          {kind} · {facts.venue === 'outdoor' ? 'Outdoors' : 'Indoors'}
        </p>
        <h1>{title}</h1>
        <p>
          {indianDate(facts.date)} · starts at {clockWords(facts.start)}
        </p>
      </div>
      <section className="card guest-now" aria-labelledby={nowId}>
        <h2 id={nowId}>{onTheDay ? 'Right now' : 'When it is'}</h2>
        <div className="guest-now__lines" aria-live="polite" aria-atomic="true">
          <p className="guest-now__line">
            {onTheDay ? <strong className="guest-now__label">Now</strong> : null} {lines.now}
          </p>
          <p className="guest-now__line">
            {onTheDay ? <strong className="guest-now__label">Next</strong> : null} {lines.next}
          </p>
        </div>
        <p className="guest-now__clock">
          India time {clockWords(clock)}, {indianDate(today)}.
        </p>
      </section>
      <section className="card guest-plan" aria-labelledby={planId}>
        <h2 id={planId}>{PLAN_LABEL}</h2>
        <LiveSchedule schedule={facts.schedule} moment={moment} label={PLAN_LABEL} />
      </section>
      <GuestChat facts={facts} guestId={guestId} />
      <GuestReport guestId={guestId} />
    </div>
  );
}
