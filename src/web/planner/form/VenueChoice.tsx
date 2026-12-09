/**
 * The indoor / outdoor choice as a radio group.
 *
 * Responsibility: two large, labelled targets in a fieldset named "Venue", the first already
 * selected (the form's default). Boundary: the value lives in the form; this only shows it and
 * reports a change.
 */
import type { ReactElement } from 'react';
import { VENUE_KINDS } from '../../../core/schemas/index.js';
import { VENUE_LABELS } from '../labels.js';

export interface VenueChoiceProps {
  /** Shared by both radios, so the browser treats them as one group. */
  readonly name: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

export function VenueChoice({ name, value, onChange }: VenueChoiceProps): ReactElement {
  return (
    <fieldset className="choice-group">
      <legend>Venue</legend>
      <div className="choice-group__options">
        {VENUE_KINDS.map((kind) => (
          <label key={kind} className="choice">
            <input
              type="radio"
              name={name}
              value={kind}
              checked={value === kind}
              onChange={() => {
                onChange(kind);
              }}
            />
            <span>{VENUE_LABELS[kind]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
