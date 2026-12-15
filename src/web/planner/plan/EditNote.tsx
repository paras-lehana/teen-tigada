/**
 * The note on an edited plan: what the last edit was, exactly what it changed, and Undo.
 *
 * Responsibility: name the edit ("Venue set to ₹4,000", "Plan B: heavy rain", "What if: 80 more
 * guests"), list the changed figures ("Food: ₹45,000 → ₹57,000"), say the rules checked it again
 * with no AI call, and undo it in one click; the note is a polite live region so a screen reader
 * hears the change. Boundary: display; the edits live in the planner session.
 */
import type { ReactElement } from 'react';
import type { AppliedEdit } from '../use-plan-edits.js';

/** The note stays short; the plan itself shows the rest. */
const MAX_CHANGES = 6;
/** A label that quotes a person's words may end with its own mark ("ab kya?"). */
const ENDS_ITSELF = /[.!?]$/;

export interface EditNoteProps {
  readonly edit: AppliedEdit;
  readonly onUndo: () => void;
  /** False for a second copy on the page, so a screen reader hears each edit once. */
  readonly announce?: boolean;
}

export function EditNote({ edit, onUndo, announce = true }: EditNoteProps): ReactElement {
  const shown = edit.changes.slice(0, MAX_CHANGES);
  const more = edit.changes.length - shown.length;
  return (
    <div className="edit-note" role={announce ? 'status' : undefined}>
      <p className="edit-note__title">
        <strong>
          Edited: {edit.label}
          {ENDS_ITSELF.test(edit.label) ? '' : '.'}
        </strong>{' '}
        The rules checked the plan again, with no AI call.
      </p>
      {shown.length === 0 ? (
        <p className="edit-note__none">No figure changed.</p>
      ) : (
        <ul className="edit-note__changes" role="list">
          {shown.map((change) => (
            <li key={change}>{change}</li>
          ))}
          {more > 0 ? <li>…and {more} more</li> : null}
        </ul>
      )}
      <button type="button" className="button button--secondary edit-note__undo" onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}
