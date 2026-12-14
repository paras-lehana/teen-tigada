/**
 * The event form's fields: type, date, budget, guests, venue, start time and notes.
 *
 * Responsibility: one visible label per field, its hint and its problem tied to it (Field), 44 px
 * targets, and the date's `min` set to today in India. Boundary: the values, the checks and the
 * submit are EventForm's and form-model.ts's; this file only draws the fields.
 */
import type { ChangeEvent, ReactElement } from 'react';
import { EVENT_TYPES, MAX_NOTES_CHARS } from '../../../core/schemas/index.js';
import { Field, type FieldProps } from '../../components/Field.js';
import { EVENT_TYPE_LABELS } from '../labels.js';
import {
  BUDGET_HINT,
  type FieldErrors,
  type FieldName,
  type FormValues,
  notesHint,
} from './form-model.js';
import { VenueChoice } from './VenueChoice.js';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

interface WholeNumberFieldProps extends Omit<FieldProps, 'children'> {
  readonly value: string;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}

/** Text with the numeric keypad, so the commas and rupee sign form-model.ts accepts can be typed. */
function WholeNumberField({ value, onChange, ...field }: WholeNumberFieldProps): ReactElement {
  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={onChange}
        />
      )}
    </Field>
  );
}

export interface EventFieldsProps {
  readonly values: FormValues;
  readonly errors: FieldErrors;
  /** India's date today: the earliest date the picker offers (absent while a prerendered page hydrates). */
  readonly today?: string;
  /** The element id for a field (also what focus goes to when it has a problem). */
  readonly idOf: (name: FieldName | 'venue') => string;
  readonly onChange: (name: keyof FormValues, value: string) => void;
}

export function EventFields({
  values,
  errors,
  today,
  idOf,
  onChange,
}: EventFieldsProps): ReactElement {
  function bind(name: keyof FormValues): (event: ChangeEvent<Control>) => void {
    return (event) => {
      onChange(name, event.target.value);
    };
  }

  return (
    <>
      <Field id={idOf('eventType')} label="Event type" error={errors.eventType}>
        {(control) => (
          <select {...control} value={values.eventType} onChange={bind('eventType')}>
            <option value="">Choose the kind of event</option>
            {EVENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {EVENT_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="field-pair">
        <Field id={idOf('date')} label="Event date" error={errors.date}>
          {(control) => (
            <input
              {...control}
              type="date"
              {...(today === undefined ? {} : { min: today })}
              value={values.date}
              onChange={bind('date')}
            />
          )}
        </Field>
        <Field id={idOf('startTime')} label="Start time (optional)" error={errors.startTime}>
          {(control) => (
            <input {...control} type="time" value={values.startTime} onChange={bind('startTime')} />
          )}
        </Field>
      </div>
      <div className="field-pair">
        <WholeNumberField
          id={idOf('budget')}
          label="Budget in ₹"
          hint={BUDGET_HINT}
          error={errors.budget}
          value={values.budget}
          onChange={bind('budget')}
        />
        <WholeNumberField
          id={idOf('guests')}
          label="Number of guests"
          error={errors.guests}
          value={values.guests}
          onChange={bind('guests')}
        />
      </div>
      <VenueChoice
        name={idOf('venue')}
        value={values.venue}
        onChange={(value) => {
          onChange('venue', value);
        }}
      />
      <Field
        id={idOf('notes')}
        label="Notes (optional)"
        hint={notesHint(values.notes.length)}
        error={errors.notes}
      >
        {(control) => (
          <textarea
            {...control}
            rows={3}
            maxLength={MAX_NOTES_CHARS}
            value={values.notes}
            onChange={bind('notes')}
          />
        )}
      </Field>
    </>
  );
}
