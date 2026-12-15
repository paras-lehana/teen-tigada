/**
 * One task on the board: what, who, when, after what, and what the reader can do with it.
 *
 * Responsibility: the task's id, title, owner, due date in Indian format and the tasks it waits
 * on; a "Needs approval" mark (words and a flag) for a booking or payment; a labelled status
 * select; an "Approved by the host" checkbox on approval tasks, with the reason shown when "Done"
 * is refused before approval; a WhatsApp reminder link and a calendar file for the due date.
 * Boundary: display and wiring; the rule and the state are task-board.ts's, the words core's.
 */
import { type ChangeEvent, type ReactElement, useId, useState } from 'react';
import { whatsappShareLink } from '../../../core/integrations/google-links.js';
import { PRODUCT } from '../../../core/product.js';
import type { EventDetails } from '../../../core/schemas/index.js';
import { type EventTask, TASK_STATUSES, reminderText } from '../../../core/tools/tasks.js';
import { WhatsAppLogo } from '../../components/WhatsAppLogo.js';
import { formatDueDay } from '../../lib/day-format.js';
import { NewTabLink } from './KitActions.js';
import { taskCalendarLink } from './share-text.js';
import {
  APPROVE_FIRST_WORDS,
  TASK_STATUS_WORDS,
  type TaskBoard,
  statusFrom,
} from './task-board.js';

export interface TaskCardProps {
  readonly task: EventTask;
  /** The tasks this one waits on. */
  readonly after: readonly EventTask[];
  readonly event: EventDetails;
  readonly today: string;
  /** When the calendar file is stamped as made. */
  readonly now: Date;
  readonly board: Pick<TaskBoard, 'isApproved' | 'setStatus' | 'toggleApproval'>;
  readonly onNotice: (message: string) => void;
}

export function TaskCard(props: TaskCardProps): ReactElement {
  const { task, after, event, today, board, onNotice } = props;
  const statusId = useId();
  const whyId = useId();
  const [refused, setRefused] = useState(false);
  const approved = board.isApproved(task);
  const waitsForYou = task.needsApproval && !approved;

  function changeStatus(change: ChangeEvent<HTMLSelectElement>): void {
    const status = statusFrom(change.target.value);
    if (status === undefined) return;
    const outcome = board.setStatus(task, status);
    setRefused(!outcome.ok);
    onNotice(outcome.words);
  }

  function toggleApproval(): void {
    setRefused(false);
    onNotice(board.toggleApproval(task));
  }

  return (
    <li className={`task task--${task.status}`}>
      <p className="task__head">
        <span className="tag task__id">{task.id}</span>{' '}
        <strong className="task__title">{task.title}</strong>
      </p>
      <p className="task__meta">
        {task.owner} · Due {formatDueDay(task.due, today)}
      </p>
      {after.length === 0 ? null : (
        <p className="task__after">
          After {after.map((other) => `${other.id} (${other.title})`).join(', ')}
        </p>
      )}
      {task.needsApproval ? (
        <p className="task__approval">
          <span aria-hidden="true">⚑ </span>Needs approval: it books or pays for something
        </p>
      ) : null}
      <div className="task__controls">
        <div className="field">
          <label className="field__label" htmlFor={statusId}>
            Status<span className="visually-hidden"> of “{task.title}”</span>
          </label>
          <select
            id={statusId}
            className="field__control"
            value={task.status}
            aria-describedby={waitsForYou ? whyId : undefined}
            aria-invalid={refused && waitsForYou ? true : undefined}
            onChange={changeStatus}
          >
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TASK_STATUS_WORDS[status]}
              </option>
            ))}
          </select>
          {waitsForYou ? (
            <p id={whyId} className={refused ? 'field__error' : 'field__hint'}>
              {refused ? APPROVE_FIRST_WORDS : 'It can be marked done once the host approves it.'}
            </p>
          ) : null}
        </div>
        {task.needsApproval ? (
          <label className="task__approve">
            <input type="checkbox" checked={approved} onChange={toggleApproval} />
            Approved by the host<span className="visually-hidden">: “{task.title}”</span>
          </label>
        ) : null}
      </div>
      <div className="button-row">
        <NewTabLink href={whatsappShareLink(reminderText(task, event))}>
          <WhatsAppLogo />
          Remind on WhatsApp<span className="visually-hidden">: “{task.title}”</span>
        </NewTabLink>
        <a
          className="button button--secondary"
          href={taskCalendarLink(task, event, props.now)}
          download={`${PRODUCT.slug}-${task.id}.ics`}
          onClick={() => {
            onNotice(`Calendar file for “${task.title}” downloaded.`);
          }}
        >
          Add to calendar<span className="visually-hidden">: “{task.title}”</span>
        </a>
      </div>
    </li>
  );
}
