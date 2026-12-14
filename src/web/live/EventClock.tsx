/**
 * The dashboard's event clock: the block on now, the next one, and the day's plan marked.
 *
 * Responsibility: read India's clock on the event day, or start at the event's start time on any
 * other day so the day can be rehearsed; "Pretend the time is" moves the clock by hand (and "Use
 * the real time" brings it back on the day); "Now" and "Next" are announced politely as they
 * change. Boundary: display and the chosen time only; which block is on is core's live-clock.ts.
 */
import { type ReactElement, useId, useMemo, useState } from 'react';
import { guestFactsFrom } from '../../core/live/guest-facts.js';
import { liveMoment, momentLines } from '../../core/live/live-clock.js';
import type { EventDetails, EventPlan } from '../../core/schemas/index.js';
import { indianDate } from '../../core/tools/plan-words.js';
import { Button } from '../components/Button.js';
import { Field } from '../components/Field.js';
import { LiveSchedule } from './LiveSchedule.js';
import { useIndiaClock } from './use-india-clock.js';

/** What a time field gives: HH:MM. */
const TIME_FIELD = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DAY_PLAN_LABEL = 'The day’s plan, by the event clock';

export interface EventClockProps {
  readonly event: EventDetails;
  readonly plan: EventPlan;
}

export function EventClock({ event, plan }: EventClockProps): ReactElement {
  const headingId = useId();
  const fieldId = useId();
  const real = useIndiaClock();
  const [pretend, setPretend] = useState('');
  const onTheDay = real.date === event.date;
  const start = useMemo(() => guestFactsFrom(event, plan).start, [event, plan]);
  const chosen = TIME_FIELD.test(pretend) ? pretend : undefined;
  const clock = chosen ?? (onTheDay ? real.clock : start);
  // The clock always reads the event's own day, so a rehearsal shows what would be on.
  const moment = liveMoment(plan.schedule, event.date, event.date, clock);
  const lines = momentLines(plan.schedule, moment, event.date);

  return (
    <section className="card live-clock stack" aria-labelledby={headingId}>
      <h2 id={headingId}>Event clock</h2>
      {onTheDay ? null : (
        <p>
          Today is not the event day ({indianDate(event.date)}), so the clock starts at the event’s
          start. Pick any time below to see what would be on.
        </p>
      )}
      <div className="guest-now__lines live-clock__lines" aria-live="polite" aria-atomic="true">
        <p className="guest-now__line">
          <strong className="guest-now__label">Now</strong> {lines.now}
        </p>
        <p className="guest-now__line">
          <strong className="guest-now__label">Next</strong> {lines.next}
        </p>
      </div>
      <div className="live-clock__controls">
        <Field
          id={fieldId}
          label="Pretend the time is"
          hint={onTheDay ? 'It follows India’s clock until you change it.' : undefined}
        >
          {(control) => (
            <input
              {...control}
              type="time"
              value={clock}
              onChange={(change) => setPretend(change.target.value)}
            />
          )}
        </Field>
        {chosen !== undefined && onTheDay ? (
          <Button onClick={() => setPretend('')}>Use the real time</Button>
        ) : null}
      </div>
      <LiveSchedule schedule={plan.schedule} moment={moment} label={DAY_PLAN_LABEL} />
    </section>
  );
}
