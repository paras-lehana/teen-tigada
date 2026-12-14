/**
 * One budget line's amount as a field: type a new figure, press Enter (or leave the field).
 *
 * Responsibility: a labelled text field that accepts "4,000", "₹4000", "4000rs", "50k" or "2
 * lakh", sends a changed figure to `onSet`, and shows why it was refused right under it
 * (aria-invalid + described by the message, announced); a locked line's field is read-only and
 * says so. When the plan changes, the field shows the new amount. Boundary: one field; the
 * arithmetic and the review are core's, the row lays the field out.
 */
import { type FocusEvent, type KeyboardEvent, type ReactElement, useId, useState } from 'react';
import { formatInr } from '../../../core/format.js';
import { amountAfterLine } from '../../../core/tools/what-if/what-if-line.js';

export interface AmountFieldProps {
  /** The line's name, for the field's label ("Venue"). */
  readonly name: string;
  readonly amount: number;
  readonly locked: boolean;
  /** Returns why the amount was refused, or undefined when it was applied. */
  readonly onSet: (amount: number) => string | undefined;
}

const NOT_AN_AMOUNT = 'Type the amount in rupees, like 4000, 50k or 2 lakh.';

function amountOf(text: string): number | undefined {
  return amountAfterLine(text.toLowerCase(), 0);
}

export function AmountField({ name, amount, locked, onSet }: AmountFieldProps): ReactElement {
  const inputId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState(formatInr(amount));
  const [shown, setShown] = useState(amount);
  const [error, setError] = useState<string | undefined>(undefined);
  // The plan changed under the field (an edit elsewhere, or Undo): show the new amount.
  if (shown !== amount) {
    setShown(amount);
    setDraft(formatInr(amount));
    setError(undefined);
  }

  function commit(): void {
    if (locked) return;
    const typed = amountOf(draft);
    if (typed === undefined) {
      setError(NOT_AN_AMOUNT);
      return;
    }
    if (typed === amount) {
      setDraft(formatInr(amount));
      setError(undefined);
      return;
    }
    setError(onSet(typed));
  }

  return (
    <span className="amount-field">
      <label className="visually-hidden" htmlFor={inputId}>
        {`${name} amount in rupees`}
      </label>
      <input
        id={inputId}
        className="field__control amount-field__input"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={draft}
        readOnly={locked}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : errorId}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
          if (event.key === 'Enter') commit();
        }}
        onBlur={(_event: FocusEvent<HTMLInputElement>) => {
          commit();
        }}
      />
      {error === undefined ? null : (
        <span id={errorId} className="field__error amount-field__error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
