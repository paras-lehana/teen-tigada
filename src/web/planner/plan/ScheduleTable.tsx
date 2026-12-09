/**
 * The event-day schedule as a timeline table: time, what happens, who.
 *
 * Responsibility: one row per block in time order, with the time as the row header so a screen
 * reader says it with each cell; plan-schedule.css draws the timeline (time chips, line and
 * dots) on the same table. Boundary: display only; the three columns are short enough to wrap
 * inside a 390 px screen, so the table never needs a scroll region.
 */
import type { ReactElement } from 'react';
import type { EventPlan } from '../../../core/schemas/index.js';
import { sortedSchedule } from './plan-view-model.js';

export interface ScheduleTableProps {
  readonly plan: EventPlan;
}

export function ScheduleTable({ plan }: ScheduleTableProps): ReactElement {
  return (
    <table className="table">
      <caption className="visually-hidden">Event-day schedule in time order</caption>
      <thead>
        <tr>
          <th scope="col">Time</th>
          <th scope="col">What happens</th>
          <th scope="col">Who</th>
        </tr>
      </thead>
      <tbody>
        {sortedSchedule(plan).map((item, index) => (
          <tr key={`${item.start}:${String(index)}`}>
            <th scope="row" className="table__time">
              <span className="time-chip">
                {item.start}–{item.end}
              </span>
            </th>
            <td>{item.title}</td>
            <td>{item.owner}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
