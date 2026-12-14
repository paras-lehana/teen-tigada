/**
 * The Tasks tab: the plan's checklist as a task board with live alerts.
 *
 * Responsibility: what needs attention today (overdue, blocked and due-soon counts, the Devil's
 * Advocate's impact lines and the Workhorse's recovery lines from core's taskAlerts, recomputed
 * on every status change against India's date), then the tasks grouped by due week. A new plan
 * gets a fresh board (keyed by the plan). Boundary: composition; the rules and state are
 * task-board.ts's, each task's controls TaskCard's.
 */
import { type ReactElement, useId, useMemo, useState } from 'react';
import { type EventTask, type TaskAlerts, taskAlerts } from '../../../core/tools/tasks.js';
import { formatDueDay } from '../../lib/day-format.js';
import { indiaToday } from '../../lib/india-time.js';
import type { TrioResult } from '../../planner/orchestrate.js';
import type { ToolTabProps } from '../types.js';
import { TaskCard } from './TaskCard.js';
import { boardKey, groupByWeek, useTaskBoard } from './task-board.js';

function isTask(task: EventTask | undefined): task is EventTask {
  return task !== undefined;
}

function AlertLines({
  who,
  lines,
}: {
  readonly who: string;
  readonly lines: readonly string[];
}): ReactElement {
  return (
    <div className="task-alerts__voice">
      <p className="task-alerts__who">{who}</p>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function AlertsPanel({ alerts }: { readonly alerts: TaskAlerts }): ReactElement {
  const counts = [
    { name: 'Overdue', icon: '⚠', count: alerts.overdue.length },
    { name: 'Blocked', icon: '⊘', count: alerts.blocked.length },
    { name: 'Due soon', icon: '→', count: alerts.dueSoon.length },
  ];
  return (
    <div className="task-alerts">
      <ul className="task-alerts__counts plain-list" role="list" aria-label="What needs attention">
        {counts.map(({ name, icon, count }) => (
          <li key={name} className={count > 0 ? 'task-count task-count--on' : 'task-count'}>
            <span aria-hidden="true">{icon} </span>
            {name}: <strong>{count}</strong>
          </li>
        ))}
      </ul>
      <AlertLines who="Devil’s Advocate: what slipping costs" lines={alerts.impact} />
      <AlertLines who="Workhorse: what to do next" lines={alerts.recovery} />
    </div>
  );
}

interface BoardViewProps {
  readonly result: TrioResult;
  readonly storageKey: string;
  readonly onNotice: (message: string) => void;
}

function BoardView({ result, storageKey, onNotice }: BoardViewProps): ReactElement {
  const board = useTaskBoard(result, storageKey);
  const headingId = useId();
  const [now] = useState(() => new Date());
  const today = indiaToday(now);
  const byId = new Map(board.tasks.map((task) => [task.id, task]));
  return (
    <div className="tasks stack">
      <p>
        Your checklist as tasks with owners and due dates. Change a status as the work moves and the
        alerts update at once; your changes stay in this browser tab.
      </p>
      <AlertsPanel alerts={taskAlerts(board.tasks, today)} />
      {groupByWeek(board.tasks).map((week) => (
        <section
          key={week.monday}
          className="task-week"
          aria-labelledby={`${headingId}-${week.monday}`}
        >
          <h4 id={`${headingId}-${week.monday}`} className="task-week__title">
            Week of {formatDueDay(week.monday, today)}
          </h4>
          <ul className="task-list plain-list" role="list">
            {week.tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                after={task.dependsOn.map((id) => byId.get(id)).filter(isTask)}
                event={result.event}
                today={today}
                now={now}
                board={board}
                onNotice={onNotice}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function TasksTab({ result, onNotice }: ToolTabProps): ReactElement {
  const key = useMemo(() => boardKey(result), [result]);
  return <BoardView key={key} result={result} storageKey={key} onNotice={onNotice} />;
}
