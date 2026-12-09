/**
 * The checklist: tick-off tasks, each with its real due date, grouped by how soon.
 *
 * Responsibility: a fieldset per group ("This week", "Next 2 weeks", "Later", "On the day"), a
 * labelled checkbox per task with its due date, owner and budget area, and a running count of what
 * is ticked. Ticks live in this view only (nothing is saved). Boundary: the due dates and groups
 * are checklist-groups.ts's; display only.
 */
import { type ReactElement, useState } from 'react';
import type { EventDetails, EventPlan } from '../../../core/schemas/index.js';
import { formatDay } from '../../lib/day-format.js';
import { groupChecklist } from './checklist-groups.js';
import { BUDGET_LINE_NAMES } from '../labels.js';

export interface ChecklistSectionProps {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  /** India's date when the run started; groups count from it. */
  readonly today: string;
}

export function ChecklistSection({ event, plan, today }: ChecklistSectionProps): ReactElement {
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const groups = groupChecklist(plan.checklist, event.date, today);

  function toggle(index: number): void {
    const next = new Set(ticked);
    if (!next.delete(index)) next.add(index);
    setTicked(next);
  }

  return (
    <div className="stack">
      <p className="checklist__count">
        {String(ticked.size)} of {String(plan.checklist.length)} tasks done
      </p>
      {groups.map((group) => (
        <fieldset key={group.id} className="checklist__group">
          <legend>{group.label}</legend>
          <ul className="plain-list" role="list">
            {group.tasks.map(({ index, task, due }) => (
              <li key={index}>
                <label className="choice choice--task">
                  <input
                    type="checkbox"
                    checked={ticked.has(index)}
                    onChange={() => {
                      toggle(index);
                    }}
                  />
                  <span className="choice__task">{task.task}</span>
                  <span className="choice__meta">
                    <span className="choice__due">Due {formatDay(due, false)}</span> · {task.owner}{' '}
                    · {BUDGET_LINE_NAMES[task.category]}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}
