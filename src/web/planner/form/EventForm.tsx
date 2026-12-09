/**
 * The event form: opens empty, sample buttons that fill it without running, and the submit.
 *
 * Responsibility: hold what the reader typed, check it with form-model.ts before sending, show
 * each problem next to its field and move focus (which scrolls) to the first one, and hand a
 * valid `EventDetails` to the page. Boundary: the request is the page's; while busy the submit
 * button stays focusable (Button's aria-disabled guard) and a second submit is ignored.
 */
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import type { EventDetails } from '../../../core/schemas/index.js';
import { Button } from '../../components/Button.js';
import { indiaToday } from '../../lib/india-time.js';
import { EventFields } from './EventFields.js';
import {
  EMPTY_FORM,
  FIELD_ORDER,
  type FieldErrors,
  type FieldName,
  type FormValues,
  validateForm,
} from './form-model.js';
import { buildSamples, type Sample } from './samples.js';

export interface EventFormProps {
  readonly busy: boolean;
  readonly onSubmit: (event: EventDetails) => void;
  /** Told which sample filled the form, so the page can announce it. */
  readonly onSample: (sample: Sample) => void;
}

function errorsOf(values: FormValues, today: string): FieldErrors {
  const checked = validateForm(values, today);
  return checked.ok ? {} : checked.errors;
}

export function EventForm({ busy, onSubmit, onSample }: EventFormProps): ReactElement {
  const base = useId();
  const [today] = useState(() => indiaToday());
  const [samples] = useState(() => buildSamples(today));
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});

  const idOf = (name: FieldName | 'venue'): string => `${base}-${name}`;

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy) return;
    const checked = validateForm(values, today);
    if (checked.ok) {
      setErrors({});
      onSubmit(checked.event);
      return;
    }
    setErrors(checked.errors);
    const first = FIELD_ORDER.find((name) => checked.errors[name] !== undefined);
    // Focus scrolls the field into view, clear of the sticky header (scroll-padding-top).
    if (first !== undefined) document.getElementById(idOf(first))?.focus();
  }

  function change(name: keyof FormValues, value: string): void {
    const next = { ...values, [name]: value };
    setValues(next);
    // Checked on submit first; once problems show, re-check as the reader fixes them.
    if (Object.keys(errors).length > 0) setErrors(errorsOf(next, today));
  }

  function fill(sample: Sample): void {
    setValues(sample.values);
    setErrors({});
    onSample(sample);
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <fieldset className="button-row">
        <legend>Try a sample</legend>
        {samples.map((sample) => (
          <Button
            key={sample.label}
            onClick={() => {
              fill(sample);
            }}
          >
            {sample.label}
          </Button>
        ))}
      </fieldset>
      <EventFields values={values} errors={errors} today={today} idOf={idOf} onChange={change} />
      <div>
        <Button type="submit" variant="primary" busy={busy}>
          Plan my event
        </Button>
      </div>
    </form>
  );
}
