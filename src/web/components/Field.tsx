/**
 * One labelled form field: label, the control, an optional hint and an optional error.
 *
 * Responsibility: the label points at the control (htmlFor), and the error and the hint are tied
 * to it by aria-describedby, with aria-invalid set while there is an error (WCAG 1.3.1, 3.3.1).
 * Boundary: the native control is a render prop that receives these props, so an input, a
 * textarea or a select keeps its own value type and events.
 */
import type { ReactElement, ReactNode } from 'react';

/** What the control must spread onto itself. */
export interface FieldControlProps {
  readonly id: string;
  readonly className: string;
  readonly 'aria-describedby': string | undefined;
  readonly 'aria-invalid': true | undefined;
}

export interface FieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint?: string | undefined;
  /** The current error in the reader's words; undefined when the value is fine. */
  readonly error?: string | undefined;
  readonly children: (control: FieldControlProps) => ReactNode;
}

export function Field({ id, label, hint, error, children }: FieldProps): ReactElement {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // The error is read before the hint: it is what the reader must act on first.
  const describedBy = [error === undefined ? '' : errorId, hint === undefined ? '' : hintId]
    .filter((part) => part !== '')
    .join(' ');
  const control: FieldControlProps = {
    id,
    className: 'field__control',
    'aria-describedby': describedBy === '' ? undefined : describedBy,
    'aria-invalid': error === undefined ? undefined : true,
  };

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {hint === undefined ? null : (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {children(control)}
      {error === undefined ? null : (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}
