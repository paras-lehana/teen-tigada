/**
 * A schedule after a change, against the schedule before it.
 *
 * Responsibility: the new schedule in time order with 12-hour times; a block whose time changed
 * says "Moved" and its old time, a new block says "New", and blocks that are gone are listed as
 * "Dropped", each with an icon and a highlight, so the change never rests on colour alone.
 * Blocks are matched by title, as core's scheduleChanges does. Boundary: display only.
 */
import type { ReactElement } from 'react';
import { minutesOfDay } from '../../../core/dates.js';
import type { ScheduleItem } from '../../../core/schemas/index.js';
import { clockWords } from '../../../core/tools/plan-words.js';
import { ToolIcon } from '../ToolIcon.js';

interface DiffRow {
  readonly item: ScheduleItem;
  /** The same block's old times; undefined for a new block. */
  readonly old: ScheduleItem | undefined;
}

function span(item: ScheduleItem): string {
  return `${clockWords(item.start)} – ${clockWords(item.end)}`;
}

/** Each new block beside its namesake before; the old blocks no new one took are "dropped". */
function scheduleDiffRows(before: readonly ScheduleItem[], after: readonly ScheduleItem[]) {
  const unused = [...before];
  const rows: DiffRow[] = [...after]
    .sort((a, b) => minutesOfDay(a.start) - minutesOfDay(b.start))
    .map((item) => {
      const index = unused.findIndex((old) => old.title === item.title);
      const [old] = index < 0 ? [] : unused.splice(index, 1);
      return { item, old };
    });
  return { rows, dropped: unused };
}

function ChangeTag({ row }: { readonly row: DiffRow }): ReactElement | null {
  const { item, old } = row;
  if (old === undefined) {
    return (
      <span className="diff-tag">
        <ToolIcon name="plus" />
        New
      </span>
    );
  }
  if (old.start === item.start && old.end === item.end) return null;
  return (
    <span className="diff-tag">
      <ToolIcon name="moved" />
      Moved, was {span(old)}
    </span>
  );
}

export interface ScheduleDiffProps {
  readonly before: readonly ScheduleItem[];
  readonly after: readonly ScheduleItem[];
}

export function ScheduleDiff({ before, after }: ScheduleDiffProps): ReactElement {
  const { rows, dropped } = scheduleDiffRows(before, after);
  return (
    <ol className="schedule-diff plain-list" role="list">
      {rows.map((row, index) => {
        const changed = row.old?.start !== row.item.start || row.old.end !== row.item.end;
        return (
          <li
            key={`${row.item.title}:${String(index)}`}
            className={
              changed ? 'schedule-diff__row schedule-diff__row--changed' : 'schedule-diff__row'
            }
          >
            <span className="time-chip">{span(row.item)}</span>
            <span className="schedule-diff__what">
              {row.item.title} <span className="schedule-diff__who">· {row.item.owner}</span>
            </span>
            <ChangeTag row={row} />
          </li>
        );
      })}
      {dropped.map((item, index) => (
        <li
          key={`dropped:${item.title}:${String(index)}`}
          className="schedule-diff__row schedule-diff__row--changed"
        >
          <span className="diff-tag">
            <ToolIcon name="minus" />
            Dropped
          </span>
          <span className="schedule-diff__what">
            {item.title} <span className="schedule-diff__who">(was {span(item)})</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
