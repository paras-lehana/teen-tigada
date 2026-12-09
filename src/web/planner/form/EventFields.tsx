/**
 * The event form's fields: type, date, budget, guests, venue, start time and notes.
 *
 * Responsibility: one visible label per field, its hint and its problem tied to it (Field), 44 px
 * targets, and the date's `min` set to today in India. Boundary: the values, the checks and the
 * submit are EventForm's and form-model.ts's; this file only draws the fields.
 */
import type { ChangeEvent, ReactElement } from 'react';
import { formatInr } from '../../../core/format.js';
import {
  EVENT_TYPES,
  MAX_BUDGET_INR,
  MAX_NOTES_CHARS,
  MIN_BUDGET_INR,
} from '../../../core/schemas/index.js';
import { Field } from '../../components/Field.js';
import { EVENT_TYPE_LABELS } from '../labels.js';
import type { FieldErrors, FieldName, FormValues } from './form-model.js';
import { VenueChoice } from './VenueChoice.js';

const BUDGET_HINT = `${formatInr(MIN_BUDGET_INR)} to ${formatInr(MAX_BUDGET_INR)}`;

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export interface EventFieldsProps {
  readonly values: FormValues;
  readonly errors: FieldErrors;
  /** India's date today: the earliest date the picker offers. */
  readonly today: string;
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
  /** One change handler per form control, reading the value from its change event. */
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
              min={today}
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
        <Field id={idOf('budget')} label="Budget in ₹" hint={BUDGET_HINT} error={errors.budget}>
          {(control) => (
            <input
              {...control}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={values.budget}
              onChange={bind('budget')}
            />
          )}
        </Field>
        <Field id={idOf('guests')} label="Number of guests" error={errors.guests}>
          {(control) => (
            <input
              {...control}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={values.guests}
              onChange={bind('guests')}
            />
          )}
        </Field>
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
        hint={`Anything the team must respect, like “vegetarian food, ends by 9 PM”. ${String(values.notes.length)} of ${String(MAX_NOTES_CHARS)} characters.`}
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
