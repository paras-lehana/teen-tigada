/**
 * The day's schedule with the block on now marked.
 *
 * Responsibility: one row per block (its times in 12-hour words and its title), the block on now
 * marked by aria-current="time", a "Now" tag and a thicker edge, and the next one by a "Next"
 * tag, so the mark never rests on colour alone. Boundary: display only; which block is on is
 * core's live-clock.ts, worked out by the caller.
 */
import type { ReactElement } from 'react';
import type { LiveMoment, TimedBlock } from '../../core/live/live-clock.js';
import { clockWords } from '../../core/tools/plan-words.js';

export interface LiveScheduleProps {
  readonly schedule: readonly TimedBlock[];
  readonly moment: LiveMoment;
  /** Names the list for screen readers ("The day's plan"). */
  readonly label: string;
}

function tagOf(index: number, moment: LiveMoment): string | undefined {
  if (index === moment.current) return 'Now';
  return index === moment.next && moment.day === 'today' ? 'Next' : undefined;
}

export function LiveSchedule({ schedule, moment, label }: LiveScheduleProps): ReactElement {
  return (
    <ol className="live-schedule plain-list" role="list" aria-label={label}>
      {schedule.map((block, index) => {
        const tag = tagOf(index, moment);
        const current = index === moment.current;
        return (
          <li
            key={`${block.start}-${block.title}`}
            className={`live-schedule__item${current ? ' live-schedule__item--now' : ''}`}
            aria-current={current ? 'time' : undefined}
          >
            <span className="live-schedule__time">
              {clockWords(block.start)} to {clockWords(block.end)}
            </span>
            <span className="live-schedule__title">{block.title}</span>
            {tag === undefined ? null : <span className="live-schedule__tag">{tag}</span>}
          </li>
        );
      })}
    </ol>
  );
}
