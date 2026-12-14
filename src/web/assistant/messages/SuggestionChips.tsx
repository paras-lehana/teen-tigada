/**
 * Suggested questions as chips: one press sends that question.
 *
 * Responsibility: a labelled list of buttons (44 px tall, wrapping on a phone) that ask the
 * question written on them; held back (aria-disabled, still focusable) while an answer is on its
 * way. Boundary: markup only; the caller sends.
 */
import type { ReactElement } from 'react';

export interface SuggestionChipsProps {
  /** The list's accessible name ("Starter questions", "Follow-up questions"). */
  readonly label: string;
  readonly chips: readonly string[];
  readonly disabled: boolean;
  readonly onPick: (text: string) => void;
}

export function SuggestionChips({
  label,
  chips,
  disabled,
  onPick,
}: SuggestionChipsProps): ReactElement | null {
  if (chips.length === 0) return null;
  return (
    <ul role="list" className="plain-list assistant-chips" aria-label={label}>
      {chips.map((chip) => (
        <li key={chip}>
          <button
            type="button"
            className="assistant-chip"
            aria-disabled={disabled ? true : undefined}
            onClick={() => {
              if (!disabled) onPick(chip);
            }}
          >
            {chip}
          </button>
        </li>
      ))}
    </ul>
  );
}
