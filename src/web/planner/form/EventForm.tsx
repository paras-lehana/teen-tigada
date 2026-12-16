/**
 * The event form: opens empty, sample buttons that fill it without running, and the submit.
 *
 * Responsibility: show what the reader typed, check it with form-model.ts before sending, show
 * each problem next to its field and move focus (which scrolls) to the first one, and hand a
 * valid `EventDetails` to the page. Boundary: the values live in the planner session (so they
 * survive a visit to another page) and the request is the page's; while busy the submit button
 * stays focusable (Button's aria-disabled guard) and a second submit is ignored.
 */
import { type ReactElement, type SubmitEvent, useId, useState } from 'react';
import type { EventDetails } from '../../../core/schemas/index.js';
import { Button } from '../../components/Button.js';
import { indiaNow, indiaToday } from '../../lib/india-time.js';
import { useHydrated } from '../../lib/use-hydrated.js';
import { SUBMIT_LABEL } from '../labels.js';
import { CityField } from './CityField.js';
import { EventFields } from './EventFields.js';
import {
  FIELD_ORDER,
  type FieldErrors,
  type FieldName,
  type FormValues,
  type Validation,
  validateForm,
} from './form-model.js';
import { buildSamples, type Sample } from './samples.js';

export interface EventFormProps {
  readonly busy: boolean;
  /** What the reader has typed, kept by the caller. */
  readonly values: FormValues;
  readonly onValuesChange: (values: FormValues) => void;
  readonly onSubmit: (event: EventDetails) => void;
  /** Told which sample filled the form, so the page can announce it. */
  readonly onSample: (sample: Sample) => void;
}

/** The form checked against India's clock now, so a start time that just passed is caught. */
function checkNow(values: FormValues, today: string): Validation {
  return validateForm(values, today, indiaNow().clock);
}

function errorsOf(values: FormValues, today: string): FieldErrors {
  const checked = checkNow(values, today);
  return checked.ok ? {} : checked.errors;
}

export function EventForm({
  busy,
  values,
  onValuesChange,
  onSubmit,
  onSample,
}: EventFormProps): ReactElement {
  const base = useId();
  const [today] = useState(() => indiaToday());
  const [samples] = useState(() => buildSamples(today));
  // The prerendered form has no date limit; the browser adds today's once it owns the page.
  const hydrated = useHydrated();
  const [errors, setErrors] = useState<FieldErrors>({});

  const idOf = (name: FieldName | 'venue'): string => `${base}-${name}`;

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy) return;
    const checked = checkNow(values, today);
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
    onValuesChange(next);
    // Checked on submit first; once problems show, re-check as the reader fixes them.
    if (Object.keys(errors).length > 0) setErrors(errorsOf(next, today));
  }

  function fill(sample: Sample): void {
    onValuesChange(sample.values);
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
      <EventFields
        values={values}
        errors={errors}
        {...(hydrated ? { today } : {})}
        idOf={idOf}
        onChange={change}
      />
      <CityField value={values.city} onChange={(event) => change('city', event.target.value)} />
      <div>
        <Button type="submit" variant="primary" busy={busy}>
          {SUBMIT_LABEL}
        </Button>
      </div>
    </form>
  );
}
