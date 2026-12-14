/**
 * The assistant's face: the header's three-dot brand mark, one dot per agent.
 *
 * Responsibility: the same shapes and agent colour classes as the header's mark (Header.tsx),
 * at the launcher's and the panel's size. Boundary: decoration only (aria-hidden); the words
 * around it carry the meaning.
 */
import type { ReactElement } from 'react';

export function TrioMark(): ReactElement {
  return (
    <svg className="trio-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <line x1="16" y1="6" x2="6" y2="25" />
      <line x1="6" y1="25" x2="26" y2="25" />
      <line x1="26" y1="25" x2="16" y2="6" />
      <circle className="brand__dot--mastermind" cx="16" cy="6" r="5" />
      <circle className="brand__dot--workhorse" cx="6" cy="25" r="5" />
      <circle className="brand__dot--advocate" cx="26" cy="25" r="5" />
    </svg>
  );
}
