/**
 * The city field, with India's listed cities offered as the reader types.
 *
 * Responsibility: one labelled text field (60 characters at most) with a hint saying what it is
 * for and a <datalist> of the cities the weather knows without a search; any other town can
 * still be typed. Used on the event form ("City (optional)") and in the toolkit's weather panel.
 * Boundary: the value lives with the caller; this only shows it and reports a change.
 */
import { type ChangeEvent, type ReactElement, useId } from 'react';
import { MAX_CITY_CHARS } from '../../../core/schemas/index.js';
import { INDIA_PLACES } from '../../../core/tools/reality/india-places.js';
import { Field } from '../../components/Field.js';

/** What the field is for, in the form's words. */
export const CITY_HINT = 'For real weather on the date, like “Jaipur”. Leave it empty to skip.';

export interface CityFieldProps {
  readonly value: string;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly label?: string;
  readonly hint?: string;
}

export function CityField({
  value,
  onChange,
  label = 'City (optional)',
  hint = CITY_HINT,
}: CityFieldProps): ReactElement {
  const id = useId();
  const listId = `${id}-places`;
  return (
    <Field id={id} label={label} hint={hint}>
      {(control) => (
        <>
          <input
            {...control}
            type="text"
            list={listId}
            autoComplete="address-level2"
            maxLength={MAX_CITY_CHARS}
            value={value}
            onChange={onChange}
          />
          <datalist id={listId}>
            {INDIA_PLACES.map((place) => (
              <option key={place.name} value={place.name} />
            ))}
          </datalist>
        </>
      )}
    </Field>
  );
}
