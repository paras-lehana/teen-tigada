/**
 * The notes beside a what-if: the season's checks and what the plan cannot hold.
 *
 * Responsibility: under a "Check this" heading, the lines core's what-if report adds to a change
 * or to a message that changed nothing: "Check: …" for the weather on the date (a cold-only menu
 * on a January night, gear left in the open), "Not changed: the menu …" for what the plan has no
 * place for, and where the weather figures come from. Nothing shows when there are no notes.
 * Boundary: display only; the words are core's.
 */
import type { ReactElement } from 'react';

export interface WhatIfNotesProps {
  readonly notes: readonly string[];
  /** 3 beside the field, 4 inside the result, so the headings stay in order. */
  readonly level: 3 | 4;
}

export function WhatIfNotes({ notes, level }: WhatIfNotesProps): ReactElement | null {
  if (notes.length === 0) return null;
  const heading = 'Check this';
  return (
    <div className="stack">
      {level === 3 ? <h3>{heading}</h3> : <h4>{heading}</h4>}
      <ul className="tool-lines">
        {notes.map((line, index) => (
          <li key={`${String(index)}:${line}`}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
