/**
 * The kit's people: the volunteer crew and the registration form.
 *
 * Responsibility: each volunteer role with how many people, the shift and the tasks; the
 * registration form's fields with their kind, a "Required" or "Optional" mark in words and the
 * choices, the day sign-ups close, and a Copy of the questions ready for Google Forms.
 * Boundary: display only; roles, counts, shifts and fields are core's (event-kit-crew.ts,
 * event-kit-form.ts).
 */
import type { ReactElement } from 'react';
import { countOf } from '../../../core/format.js';
import {
  type EventKit,
  GUESTS_PER_VOLUNTEER,
  type VolunteerRole,
} from '../../../core/tools/event-kit.js';
import { formatDay } from '../../lib/day-format.js';
import { CopyButton } from './KitActions.js';
import { FORM_QUESTION_KINDS, googleFormText } from './share-text.js';

export function CrewPart({
  volunteers,
}: {
  readonly volunteers: readonly VolunteerRole[];
}): ReactElement {
  const total = volunteers.reduce((sum, role) => sum + role.count, 0);
  return (
    <details className="kit-part">
      <summary className="kit-part__title">Volunteers</summary>
      <p>
        {countOf(total, 'volunteer')}: one for about every {GUESTS_PER_VOLUNTEER} guests, split by
        job.
      </p>
      <ul className="kit-crew plain-list" role="list">
        {volunteers.map((role) => (
          <li key={role.role} className="kit-role">
            <p className="kit-role__head">
              <strong>{role.role}</strong> × {role.count}
            </p>
            <p className="kit-role__shift">Shift: {role.shift}</p>
            <ul className="kit-role__tasks">
              {role.tasks.map((task) => (
                <li key={task}>{task}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </details>
  );
}

export interface RegistrationPartProps {
  readonly registration: EventKit['registration'];
  readonly onNotice: (message: string) => void;
}

export function RegistrationPart({ registration, onNotice }: RegistrationPartProps): ReactElement {
  return (
    <details className="kit-part">
      <summary className="kit-part__title">Registration form</summary>
      <p>
        <strong>{registration.title}</strong>. Sign-ups close on {formatDay(registration.closesOn)}.
      </p>
      <ol className="kit-fields">
        {registration.fields.map((field) => (
          <li key={field.label} className="kit-field">
            <span className="kit-field__label">{field.label}</span>{' '}
            <span className={field.required ? 'tag kit-field__need' : 'kit-field__optional'}>
              {field.required ? 'Required' : 'Optional'}
            </span>
            <span className="kit-field__kind">
              {FORM_QUESTION_KINDS[field.type]}
              {field.options === undefined ? '' : `: ${field.options.join(', ')}`}
            </span>
          </li>
        ))}
      </ol>
      <div className="button-row">
        <CopyButton
          text={googleFormText(registration)}
          label="Copy as Google Form questions"
          copied="Form questions copied. Paste them into a new Google Form."
          onNotice={onNotice}
        />
      </div>
    </details>
  );
}
